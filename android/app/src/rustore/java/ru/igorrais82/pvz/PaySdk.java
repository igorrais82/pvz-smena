package ru.igorrais82.pvz;

import android.content.Context;
import android.content.Intent;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

import ru.rustore.sdk.pay.RuStorePayClient;
import ru.rustore.sdk.pay.model.PreferredPurchaseType;
import ru.rustore.sdk.pay.model.ProductId;
import ru.rustore.sdk.pay.model.ProductPurchaseParams;
import ru.rustore.sdk.pay.model.ProductPurchaseResult;
import ru.rustore.sdk.pay.model.Purchase;
import ru.rustore.sdk.pay.model.SdkTheme;

/**
 * Платежи через RuStore Pay SDK 11.2.0 (флавор rustore).
 *
 * Игра общается с этим классом только через MainActivity/PvzBridge, поэтому
 * при обновлении SDK достаточно поправить этот файл.
 *
 * Что происходит:
 *   init()      — SDK инициализируется сам по <meta-data> из манифеста;
 *   purchase()  — открывает платёжную форму RuStore, деньги и чек на стороне магазина;
 *   restore()   — отдаёт список уже купленного (нужен после переустановки игры);
 *   proceedIntent() — возврат из банковского приложения (СБП/SberPay) по deeplink.
 *
 * Документация: https://www.rustore.ru/help/sdk/pay/kotlin-java/11-2-0
 * Если после обновления SDK сигнатуры методов изменились, правки локальны:
 * помечены комментарием «СВЕРКА С SDK».
 */
public final class PaySdk {

    private static final String TAG = "PVZPay";

    /** Колбэк нативного слоя: строка JSON для PVZ.pay.onNativePurchase / onNativePurchases. */
    public interface Callback {
        void done(String json);
    }

    private static boolean available = false;

    private PaySdk() {
    }

    public static void init(Context ctx) {
        // Инициализация Pay SDK происходит автоматически при первом обращении
        // к RuStorePayClient. Здесь только проверяем, что консольный ID задан:
        // с плейсхолдером платежи заведомо не заработают.
        try {
            String appId = ctx.getString(R.string.CONSOLE_APPLICATION_ID).trim();
            if (appId.isEmpty() || !appId.matches("\\d+") || "000000".equals(appId)) {
                Log.w(TAG, "CONSOLE_APPLICATION_ID не заполнен — платежи выключены");
                available = false;
                return;
            }
            RuStorePayClient client = RuStorePayClient.getInstance();
            available = client != null;
            refreshAvailability();
        } catch (Throwable t) {
            Log.e(TAG, "Pay SDK не инициализировался: " + t.getMessage());
            available = false;
        }
    }

    public static boolean isAvailable() {
        return available;
    }

    /** Проверка доступности платежей на устройстве (не блокирует UI). */
    public static void refreshAvailability() {
        try {
            // СВЕРКА С SDK: getPurchaseAvailability() → Task<PurchaseAvailabilityResult>
            RuStorePayClient.getInstance().getPurchaseInteractor().getPurchaseAvailability()
                    .addOnSuccessListener(result -> available = true)
                    .addOnFailureListener(error -> {
                        available = false;
                        Log.w(TAG, "платежи недоступны: " + error.getMessage());
                    });
        } catch (Throwable t) {
            Log.w(TAG, "getPurchaseAvailability: " + t.getMessage());
        }
    }

    /** Покупка товара. Результат — JSON {status, purchaseId, error}. */
    public static void purchase(String sku, final Callback cb) {
        if (sku == null || sku.trim().isEmpty()) {
            done(cb, "{\"status\":\"error\",\"error\":\"Пустой идентификатор товара\"}");
            return;
        }
        try {
            // СВЕРКА С SDK: конструктор ProductPurchaseParams(productId, quantity, developerPayload).
            // В Java нет именованных аргументов, поэтому передаём null в необязательных полях.
            ProductPurchaseParams params = new ProductPurchaseParams(new ProductId(sku), null, null);
            RuStorePayClient.getInstance().getPurchaseInteractor()
                    .purchase(params, PreferredPurchaseType.ONE_STEP, SdkTheme.LIGHT, null)
                    .addOnSuccessListener(result -> done(cb, purchaseJson(result)))
                    .addOnFailureListener(error -> done(cb, errorJson(error)));
        } catch (Throwable t) {
            Log.e(TAG, "purchase: " + t.getMessage());
            done(cb, errorJson(t));
        }
    }

    /** Уже купленные товары — для восстановления покупок после переустановки. */
    public static void restore(final Callback cb) {
        try {
            // СВЕРКА С SDK: getPurchases(productType, purchaseStatus, acknowledgementState),
            // все три аргумента необязательные — null значит «без фильтра».
            RuStorePayClient.getInstance().getPurchaseInteractor().getPurchases(null, null, null)
                    .addOnSuccessListener(purchases -> done(cb, purchasesJson(purchases)))
                    .addOnFailureListener(error -> {
                        Log.w(TAG, "getPurchases: " + error.getMessage());
                        done(cb, "[]");
                    });
        } catch (Throwable t) {
            Log.w(TAG, "getPurchases: " + t.getMessage());
            done(cb, "[]");
        }
    }

    /** Возврат из банковского приложения по deeplink. */
    public static void proceedIntent(Intent intent) {
        if (intent == null) return;
        try {
            // СВЕРКА С SDK: proceedIntent(intent, SdkTheme) — обязательный вызов,
            // иначе платёжный экран не восстановится после СБП.
            RuStorePayClient.getInstance().getIntentInteractor().proceedIntent(intent, SdkTheme.LIGHT);
        } catch (Throwable t) {
            Log.w(TAG, "proceedIntent: " + t.getMessage());
        }
    }

    /* ---------------- JSON для игры ---------------- */

    private static void done(Callback cb, String json) {
        if (cb != null) cb.done(json);
    }

    /** СВЕРКА С SDK: результаты покупки — запечатанная иерархия ProductPurchaseResult. */
    private static String purchaseJson(Object result) {
        try {
            if (result instanceof ProductPurchaseResult.Success) {
                ProductPurchaseResult.Success ok = (ProductPurchaseResult.Success) result;
                JSONObject out = new JSONObject();
                out.put("status", "success");
                out.put("purchaseId", String.valueOf(ok.getPurchaseId()));
                return out.toString();
            }
            if (result instanceof ProductPurchaseResult.Cancelled) {
                return "{\"status\":\"cancelled\"}";
            }
            if (result instanceof ProductPurchaseResult.Failure) {
                ProductPurchaseResult.Failure fail = (ProductPurchaseResult.Failure) result;
                return errorJson(fail.getException());
            }
        } catch (Throwable t) {
            Log.e(TAG, "purchaseJson: " + t.getMessage());
        }
        return "{\"status\":\"error\",\"error\":\"Неизвестный ответ платёжного SDK\"}";
    }

    private static String errorJson(Throwable error) {
        JSONObject out = new JSONObject();
        try {
            out.put("status", "error");
            out.put("error", error == null || error.getMessage() == null
                    ? "Оплата не прошла" : error.getMessage());
        } catch (Throwable ignored) {
            return "{\"status\":\"error\",\"error\":\"Оплата не прошла\"}";
        }
        return out.toString();
    }

    private static String purchasesJson(List<Purchase> purchases) {
        JSONArray arr = new JSONArray();
        if (purchases != null) {
            for (Purchase p : purchases) {
                try {
                    JSONObject item = new JSONObject();
                    item.put("productId", String.valueOf(p.getProductId()));
                    item.put("purchaseId", String.valueOf(p.getPurchaseId()));
                    item.put("status", String.valueOf(p.getPurchaseStatus()));
                    item.put("type", String.valueOf(p.getProductType()));
                    arr.put(item);
                } catch (Throwable t) {
                    Log.w(TAG, "purchase item: " + t.getMessage());
                }
            }
        }
        return arr.toString();
    }
}
