package ru.igorrais82.pvz;

import android.app.Activity;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.my.target.ads.Reward;
import com.my.target.ads.RewardedAd;
import com.my.target.common.MyTargetPrivacy;

/**
 * Rewarded-реклама VK Ads (ex. myTarget) 5.x (флавор rustore).
 *
 * Игра просит ролик через PVZ.ads.showRewarded(), нативный слой показывает его
 * и возвращает статус: completed (досмотрен, награда), skipped (закрыт),
 * error (нет фила/ошибка SDK).
 *
 * Документация: https://ads.vk.ru/help/articles/partner_android_rewarded
 * Слот (Ad Unit ID) задаётся строкой VK_REWARDED_SLOT_ID в
 * android/app/src/rustore/res/values/rustore.xml.
 * Пометка «СВЕРКА С SDK» — место, которое проверяется при сборке.
 */
public final class AdSdk {

    private static final String TAG = "PVZAds";
    private static final long SHOW_TIMEOUT_MS = 45000;

    /** Колбэк показа: status = completed | skipped | error. */
    public interface Callback {
        void done(String status, String error);
    }

    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static Activity activity;
    private static String slotId;
    private static RewardedAd ad;
    private static boolean loaded = false;
    private static boolean loading = false;
    private static boolean available = false;

    /* Текущий запрос из игры: ответ отдаём один раз */
    private static Callback pending;
    private static boolean rewarded = false;
    private static Runnable timeout;

    private AdSdk() {
    }

    public static void init(Activity act) {
        activity = act;
        if (slotId != null) return;
        try {
            String id = act.getString(R.string.VK_REWARDED_SLOT_ID).trim();
            if (id.isEmpty() || !id.matches("\\d+") || "000000".equals(id)) {
                Log.w(TAG, "VK_REWARDED_SLOT_ID не заполнен — реклама выключена");
                available = false;
                return;
            }
            slotId = id.trim();
            available = true;
            preload(act);
            Log.i(TAG, "VK Ads готов, слот " + slotId);
        } catch (Throwable t) {
            Log.e(TAG, "AdSdk.init: " + t.getMessage());
            available = false;
        }
    }

    public static boolean isAvailable() {
        return available;
    }

    /** Согласие на персонализированную рекламу (152-ФЗ + правила рекламных сетей). */
    public static void setConsent(boolean personalized) {
        try {
            // СВЕРКА С SDK: статические методы MyTargetPrivacy.
            MyTargetPrivacy.setUserConsent(personalized);
            MyTargetPrivacy.setCcpaConsent(personalized);
            MyTargetPrivacy.setUserAgeRestricted(false);
        } catch (Throwable t) {
            Log.w(TAG, "setConsent: " + t.getMessage());
        }
    }

    /** Показ ролика. cb вызывается ровно один раз. */
    public static void show(String tag, Callback cb) {
        if (!available || activity == null) {
            if (cb != null) cb.done("error", "Реклама не подключена");
            return;
        }
        if (pending != null) {
            if (cb != null) cb.done("error", "Реклама уже загружается");
            return;
        }
        pending = cb;
        rewarded = false;

        MAIN.post(() -> {
            if (loaded && ad != null) {
                ad.show();
            } else {
                loadThenShow();
            }
        });

        timeout = () -> {
            if (pending == null) return;
            Callback c = pending;
            pending = null;
            c.done("error", "Реклама не ответила за 45 секунд");
            // ролик мог «зависнуть» — перезагружаем на следующий раз
            loaded = false;
            ad = null;
            if (activity != null) preload(activity);
        };
        MAIN.postDelayed(timeout, SHOW_TIMEOUT_MS);
    }

    private static void loadThenShow() {
        if (loading) return;
        Activity act = activity;
        if (act == null) {
            finish("error", "Нет активности");
            return;
        }
        // СВЕРКА С SDK: конструктор RewardedAd(String slotId, Context).
        RewardedAd next = new RewardedAd(slotId, act.getApplicationContext());
        next.setListener(new RewardedAd.RewardedAdListener() {
            @Override
            public void onLoad(RewardedAd rewardedAd) {
                loaded = true;
                loading = false;
                ad = rewardedAd;
                if (pending != null) rewardedAd.show();
            }

            @Override
            public void onLoadFailed(String reason) {
                loading = false;
                loaded = false;
                Log.w(TAG, "onLoadFailed: " + reason);
                finish("error", reason);
            }

            @Override
            public void onNoAd(String reason) {
                loading = false;
                loaded = false;
                Log.w(TAG, "onNoAd: " + reason);
                finish("error", "Нет рекламы: " + reason);
            }

            @Override
            public void onDisplay(RewardedAd rewardedAd) {
                Log.i(TAG, "ролик открыт");
            }

            @Override
            public void onReward(RewardedAd rewardedAd, Reward reward) {
                rewarded = true;
                Log.i(TAG, "награда подтверждена SDK");
            }

            @Override
            public void onVideoCompleted(RewardedAd rewardedAd) {
                rewarded = true;
            }

            @Override
            public void onDismiss(RewardedAd rewardedAd) {
                loaded = false;
                ad = null;
                finish(rewarded ? "completed" : "skipped", "");
                if (activity != null) preload(activity);
            }

            @Override
            public void onClick(RewardedAd rewardedAd) {
                // переход по клику — нормальный сценарий, ничего не делаем
            }
        });
        loading = true;
        next.load();
    }

    private static void preload(Activity act) {
        if (!available || loaded || loading || act == null) return;
        try {
            RewardedAd next = new RewardedAd(slotId, act.getApplicationContext());
            next.setListener(new RewardedAd.RewardedAdListener() {
                @Override
                public void onLoad(RewardedAd rewardedAd) {
                    loaded = true;
                    loading = false;
                    ad = rewardedAd;
                }

                @Override
                public void onLoadFailed(String reason) {
                    loading = false;
                    loaded = false;
                }

                @Override
                public void onNoAd(String reason) {
                    loading = false;
                    loaded = false;
                }

                @Override
                public void onDisplay(RewardedAd rewardedAd) {
                }

                @Override
                public void onReward(RewardedAd rewardedAd, Reward reward) {
                }

                @Override
                public void onVideoCompleted(RewardedAd rewardedAd) {
                }

                @Override
                public void onDismiss(RewardedAd rewardedAd) {
                }

                @Override
                public void onClick(RewardedAd rewardedAd) {
                }
            });
            loading = true;
            next.load();
        } catch (Throwable t) {
            loading = false;
            Log.w(TAG, "preload: " + t.getMessage());
        }
    }

    private static void finish(String status, String error) {
        if (timeout != null) {
            MAIN.removeCallbacks(timeout);
            timeout = null;
        }
        Callback c = pending;
        pending = null;
        if (c != null) c.done(status, error == null ? "" : error);
    }
}
