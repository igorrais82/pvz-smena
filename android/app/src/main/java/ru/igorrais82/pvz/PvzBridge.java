package ru.igorrais82.pvz;

import android.webkit.JavascriptInterface;

/**
 * Мост «игра ↔ Android» для рекламы, платежей и вибрации.
 *
 * Игра ищет ровно этот объект: window.PVZNative.
 * JS-сторона: game/src/ads.js (PVZ.ads) и game/src/pay.js (PVZ.pay).
 *
 * Платежи и реклама реализованы в PaySdk / AdSdk, которые различаются
 * по флаворам (offline — заглушки, rustore — Pay SDK и VK Ads).
 */
public class PvzBridge {

    private final MainActivity host;

    PvzBridge(MainActivity host) {
        this.host = host;
    }

    @JavascriptInterface
    public String platform() {
        return "android";
    }

    @JavascriptInterface
    public String adsAvailable() {
        return host.isAdsAvailable() ? "true" : "false";
    }

    @JavascriptInterface
    public void showRewarded(String id, String tag) {
        host.showRewarded(id, tag);
    }

    @JavascriptInterface
    public String billingAvailable() {
        return host.isBillingAvailable() ? "true" : "false";
    }

    @JavascriptInterface
    public void purchase(String id, String json) {
        host.purchase(id, json);
    }

    /** Восстановление покупок: ответ придёт в PVZ.pay.onNativePurchases. */
    @JavascriptInterface
    public void restorePurchases() {
        host.restorePurchases();
    }

    /** Согласие на персонализированную рекламу: "true" | "false". */
    @JavascriptInterface
    public void setAdConsent(String value) {
        host.setAdConsent(value);
    }

    @JavascriptInterface
    public void vibrate(int ms) {
        host.vibrate(ms);
    }

    /** Кнопка «Выйти из игры» в меню: закрыть активность после сохранения. */
    @JavascriptInterface
    public void exitApp() {
        if (host == null) return;
        host.runOnUiThread(() -> host.finish());
    }
}
