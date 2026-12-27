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
import ru.rustore.sdk.pay.model.ProductPurchase;
import ru.rustore.sdk.pay.model.ProductPurchaseParams;
import ru.rustore.sdk.pay.model.ProductPurchaseResult;
import ru.rustore.sdk.pay.model.Purchase;
import ru.rustore.sdk.pay.model.PurchaseAvailabilityResult;
import ru.rustore.sdk.pay.model.PurchaseId;
import ru.rustore.sdk.pay.model.RuStorePaymentException;
import ru.rustore.sdk.pay.model.SdkTheme;
import ru.rustore.sdk.pay.model.SubscriptionPurchase;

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
            RuStorePayClient client = RuStorePayClient.Companion.getInstance();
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
            // 11.2.0: getPurchaseAvailability() → Task<PurchaseAvailabilityResult>
            RuStorePayClient.Companion.getInstance().getPurchaseInteractor().getPurchaseAvailability()
                    .addOnSuccessListener(result -> {
                        if (result instanceof PurchaseAvailabilityResult.Available) {
                            available = true;
                        } else {
                            available = false;
                            String message = result instanceof PurchaseAvailabilityResult.Unavailable
                                    ? String.valueOf(((PurchaseAvailabilityResult.Unavailable) result).getCause())
                                    : String.valueOf(result);
                            Log.w(TAG, "платежи недоступны: " + message);
                        }
                    })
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
            // 11.2.0: ProductPurchaseParams(productId, quantity, orderId,
            // developerPayload, appUserId, appUserEmail); обязателен только productId.
            ProductPurchaseParams params = new ProductPurchaseParams(
                    new ProductId(sku), null, null, null, null, null);
            RuStorePayClient.Companion.getInstance().getPurchaseInteractor()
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
            // 11.2.0: getPurchases(productType, purchaseStatus, acknowledgementState),
            // все три аргумента необязательные — null значит «без фильтра».
            RuStorePayClient.Companion.getInstance().getPurchaseInteractor().getPurchases(null, null, null)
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
            // 11.2.0: proceedIntent(intent, SdkTheme) — обязательный вызов,
            // иначе платёжный экран не восстановится после СБП.
            RuStorePayClient.Companion.getInstance().getIntentInteractor().proceedIntent(intent, SdkTheme.LIGHT);
        } catch (Throwable t) {
            Log.w(TAG, "proceedIntent: " + t.getMessage());
        }
    }

    /* ---------------- JSON для игры ---------------- */

    private static void done(Callback cb, String json) {
        if (cb != null) cb.done(json);
    }

    /** 11.2.0: успешная покупка приходит как ProductPurchaseResult (data-класс). */
    private static String purchaseJson(Object result) {
        try {
            if (result instanceof ProductPurchaseResult) {
                ProductPurchaseResult ok = (ProductPurchaseResult) result;
                JSONObject out = new JSONObject();
                out.put("status", "success");
                PurchaseId pid = ok.getPurchaseId();
                ProductId product = ok.getProductId();
                out.put("purchaseId", pid == null ? "" : pid.getValue());
                out.put("productId", product == null ? "" : product.getValue());
                out.put("sandbox", ok.getSandbox());
                return out.toString();
            }
        } catch (Throwable t) {
            Log.e(TAG, "purchaseJson: " + t.getMessage());
        }
        return "{\"status\":\"error\",\"error\":\"Неизвестный ответ платёжного SDK\"}";
    }

    private static String errorJson(Throwable error) {
        // Отмена покупки пользователем приходит отдельным исключением.
        if (error instanceof RuStorePaymentException.ProductPurchaseCancelled) {
            JSONObject cancelled = new JSONObject();
            try {
                cancelled.put("status", "cancelled");
                PurchaseId pid = ((RuStorePaymentException.ProductPurchaseCancelled) error).getPurchaseId();
                cancelled.put("purchaseId", pid == null ? "" : pid.getValue());
            } catch (Throwable ignored) {
                return "{\"status\":\"cancelled\"}";
            }
            return cancelled.toString();
        }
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
                    PurchaseId pid = p.getPurchaseId();
                    item.put("purchaseId", pid == null ? "" : pid.getValue());
                    item.put("status", String.valueOf(p.getStatus()));
                    item.put("type", String.valueOf(p.getPurchaseType()));
                    if (p instanceof ProductPurchase) {
                        ProductPurchase pp = (ProductPurchase) p;
                        ProductId prod = pp.getProductId();
                        item.put("productId", prod == null ? "" : prod.getValue());
                        item.put("productType", String.valueOf(pp.getProductType()));
                    } else if (p instanceof SubscriptionPurchase) {
                        SubscriptionPurchase sp = (SubscriptionPurchase) p;
                        ProductId prod = sp.getProductId();
                        item.put("productId", prod == null ? "" : prod.getValue());
                        item.put("productType", "SUBSCRIPTION");
                    }
                    arr.put(item);
                } catch (Throwable t) {
                    Log.w(TAG, "purchase item: " + t.getMessage());
                }
            }
        }
        return arr.toString();
    }
}
