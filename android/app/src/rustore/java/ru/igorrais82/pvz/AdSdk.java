package ru.igorrais82.pvz;

import android.app.Activity;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.my.target.ads.Reward;
import com.my.target.ads.RewardedAd;
import com.my.target.common.MyTargetPrivacy;
import com.my.target.common.models.IAdLoadingError;

/**
 * Rewarded-реклама VK Ads (ex. myTarget) 5.x (флавор rustore).
 *
 * Игра просит ролик через PVZ.ads.showRewarded(), нативный слой показывает его
 * и возвращает статус: completed (досмотрен, награда), skipped (закрыт),
 * error (нет фила/ошибка SDK).
 *
 * API сверен с mytarget-sdk 5.52.5:
 *   new RewardedAd(int slotId, Context), MyTargetPrivacy.setCcpaUserConsent(...),
 *   RewardedAdListener: onLoad, onNoAd(error, ad), onClick, onFailedToShow,
 *   onDismiss, onReward(reward, ad), onDisplay.
 *
 * Слот (Ad Unit ID) задаётся числом в строке VK_REWARDED_SLOT_ID в
 * android/app/src/rustore/res/values/rustore.xml.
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
    private static int slotIdInt;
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
            final int parsed;
            try {
                parsed = Integer.parseInt(id);
            } catch (NumberFormatException nfe) {
                Log.w(TAG, "VK_REWARDED_SLOT_ID должен быть числом: " + id);
                available = false;
                return;
            }
            slotIdInt = parsed;
            slotId = id;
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
            MyTargetPrivacy.setUserConsent(personalized);
            MyTargetPrivacy.setIabUserConsent(personalized);
            MyTargetPrivacy.setCcpaUserConsent(personalized);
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
        try {
            RewardedAd next = new RewardedAd(slotIdInt, act.getApplicationContext());
            next.setListener(newListener());
            loading = true;
            next.load();
        } catch (Throwable t) {
            loading = false;
            Log.w(TAG, "loadThenShow: " + t.getMessage());
            finish("error", "Не удалось запустить рекламу");
        }
    }

    private static void preload(Activity act) {
        if (!available || loaded || loading || act == null) return;
        try {
            RewardedAd next = new RewardedAd(slotIdInt, act.getApplicationContext());
            next.setListener(newListener());
            loading = true;
            next.load();
        } catch (Throwable t) {
            loading = false;
            Log.w(TAG, "preload: " + t.getMessage());
        }
    }

    private static RewardedAd.RewardedAdListener newListener() {
        return new RewardedAd.RewardedAdListener() {
            @Override
            public void onLoad(RewardedAd rewardedAd) {
                loaded = true;
                loading = false;
                ad = rewardedAd;
                // если ролик запрашивали из игры — показываем сразу после загрузки
                if (pending != null) rewardedAd.show();
            }

            @Override
            public void onNoAd(IAdLoadingError error, RewardedAd rewardedAd) {
                loading = false;
                loaded = false;
                String reason = error == null ? "нет фила" : String.valueOf(error.getMessage());
                Log.w(TAG, "onNoAd: " + reason);
                finish("error", "Нет рекламы: " + reason);
            }

            @Override
            public void onClick(RewardedAd rewardedAd) {
                // переход по клику — нормальный сценарий, ничего не делаем
            }

            @Override
            public void onFailedToShow(RewardedAd rewardedAd) {
                loaded = false;
                ad = null;
                Log.w(TAG, "onFailedToShow");
                finish("error", "Не удалось показать ролик");
                if (activity != null) preload(activity);
            }

            @Override
            public void onDismiss(RewardedAd rewardedAd) {
                loaded = false;
                ad = null;
                finish(rewarded ? "completed" : "skipped", "");
                if (activity != null) preload(activity);
            }

            @Override
            public void onReward(Reward reward, RewardedAd rewardedAd) {
                rewarded = true;
                Log.i(TAG, "награда подтверждена SDK");
            }

            @Override
            public void onDisplay(RewardedAd rewardedAd) {
                Log.i(TAG, "ролик открыт");
            }
        };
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
