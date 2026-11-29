package ru.igorrais82.pvz;

import android.content.Context;
import android.content.Intent;

/**
 * Заглушка платежей для сборки offline (флавор offline).
 *
 * В магазин уходит сборка флавора rustore, где этот же класс реализован через
 * RuStore Pay SDK (android/app/src/rustore/java/ru/igorrais82/pvz/PaySdk.java).
 * Пока SDK нет, игра честно пишет «платежи не подключены» и не выдаёт товары.
 */
public final class PaySdk {

    /** Колбэк нативного слоя: строка JSON для PVZ.pay.onNativePurchase / onNativePurchases. */
    public interface Callback {
        void done(String json);
    }

    private PaySdk() {
    }

    public static void init(Context ctx) {
        // SDK не подключён
    }

    public static boolean isAvailable() {
        return false;
    }

    public static void refreshAvailability() {
        // нечего проверять
    }

    public static void purchase(String sku, Callback cb) {
        if (cb != null) cb.done("{\"status\":\"error\",\"error\":\"Платежи не подключены\"}");
    }

    public static void restore(Callback cb) {
        if (cb != null) cb.done("[]");
    }

    public static void proceedIntent(Intent intent) {
        // deeplink от банковского приложения появляется только с Pay SDK
    }
}
