# Android / RuStore

Игра — статический сайт (`dist/game/index.html`), для Android она заворачивается в WebView-контейнер. Проект лежит в этой папке и собирается Gradle:

```bash
npm run build:android
# ≡ node tools/build-android.js
```

## Два флавора сборки

| Флавор | Что внутри | Когда нужен | Сеть |
|---|---|---|---|
| `offline` (по умолчанию) | заглушки платежей и рекламы | локальные сборки, тесты, Windows/PWA | не нужна |
| `rustore` | RuStore Pay SDK 11.2.0 + VK Ads (myTarget) 5.x | сборка для магазина | нужна при сборке |

```bash
node tools/build-android.js                 # offline
set PVZ_SDK=1 && node tools/build-android.js  # rustore (PowerShell: $env:PVZ_SDK='1')
```

Флавор выбирается в `app/build.gradle.kts`, исходники лежат раздельно:

```
app/src/offline/java/ru/igorrais82/pvz/{PaySdk,AdSdk}.java   — заглушки
app/src/rustore/java/ru/igorrais82/pvz/{PaySdk,AdSdk}.java   — реальные SDK
app/src/rustore/AndroidManifest.xml                          — meta-data платежей и deeplink
app/src/rustore/res/values/rustore.xml                       — три ID из консолей
```

Скрипт копирует свежую сборку игры в `app/src/main/assets/game`, создаёт `local.properties`, при первом запуске генерирует ключ подписи в `android/keystore/` (в git не попадает) и собирает подписанный release-APK:

```
android/app/build/outputs/apk/<флавор>/release/app-<флавор>-release.apk
dist/PVZ-Smena.apk
dist/PVZ-Smena-<версия>.apk
```

Требования: JDK 17+, Android SDK (platform 35, build-tools 35), Gradle 8.9+. SDK ищется в `ANDROID_HOME`, `ANDROID_SDK_ROOT` или `%LOCALAPPDATA%\Android\Sdk`.

## Что важно в контейнере

- `WebView` открывает `file:///android_asset/game/index.html` — интернет не нужен.
- Ориентация — **landscape**, fullscreen без статус-бара (immersive).
- Включены `javaScriptEnabled`, `domStorageEnabled` (сохранение прогресса в `localStorage`), `mediaPlaybackRequiresUserGesture = false` (музыка синтезируется и стартует по тапу).
- Системная кнопка «Назад» пробрасывается в игру: `window.PVZ.game.onAndroidBack()` возвращает `resume` / `paused` / `exit`; на `exit` Activity закрывается.
- Игра не ходит в сеть сама: сеть нужна только Pay SDK и рекламному SDK (флавор `rustore`). В `offline` из разрешений только вибрация.
- Мост в игру: `window.PVZNative` (`PvzBridge.java`) — реклама, платежи, восстановление покупок, согласие на персонализацию рекламы, вибрация.
- Минимальная версия — **Android 8.0 (minSdk 26)**, как требует RuStore.

Отладочные точки входа (кнопка «Песочница», `?dev=…`, демо-оплата) в релизных сборках выключены автоматически: `tools/build.js` ставит `window.PVZ_RELEASE = true`. Инструкция по платежам, рекламе и публикации — в [../RELEASE-RUSTORE.md](../RELEASE-RUSTORE.md).

## Перед публикацией

```bash
node tools/check-rustore.js --sdk   # после заполнения ID из консолей
```

Скрипт проверяет иконку, скриншоты, тексты карточки, релизный флаг и то, что
плейсхолдеры в `rustore.xml` заменены на настоящие ID. Модерацию он не заменяет.

## Подпись и обновления

Ключ `android/keystore/pvz-release.jks` и пароль `android/keystore.properties` создаются один раз и **не коммитятся**. Сохраните их: обновление APK должно быть подписано тем же ключом, иначе Android не установит новую версию поверх старой.

Для сборки в CI положите содержимое keystore и пароль в секреты репозитория и передайте их Gradle через `ORG_GRADLE_PROJECT_*` или файл `keystore.properties` перед запуском.
