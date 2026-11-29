package ru.igorrais82.pvz;

import android.app.Activity;

/**
 * Заглушка рекламы для сборки offline (флавор offline).
 *
 * В магазин уходит сборка флавора rustore, где этот же класс показывает
 * rewarded-ролик VK Ads (android/app/src/rustore/java/ru/igorrais82/pvz/AdSdk.java).
 */
public final class AdSdk {

    /** Колбэк показа ролика: status = completed | skipped | error. */
    public interface Callback {
        void done(String status, String error);
    }

    private AdSdk() {
    }

    public static void init(Activity activity) {
        // SDK не подключён
    }

    public static boolean isAvailable() {
        return false;
    }

    public static void setConsent(boolean personalized) {
        // согласие некуда передавать
    }

    public static void show(String tag, Callback cb) {
        if (cb != null) cb.done("error", "Рекламный SDK не подключён");
    }
}
