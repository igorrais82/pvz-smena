import java.util.Properties

plugins {
    id("com.android.application")
}

android {
    namespace = "ru.igorrais82.pvz"
    compileSdk = 35

    defaultConfig {
        applicationId = "ru.igorrais82.pvz"
        minSdk = 26
        targetSdk = 35
        versionCode = 20200
        versionName = "2.2.0"
    }

    /* Два флавора:
       offline — сборка без SDK, без сети (браузерная игра в WebView, заглушки моста);
       rustore — Pay SDK + VK Ads. Требует интернета при сборке.
       Собирать для магазина: assembleRustoreRelease (см. tools/build-android.js). */
    flavorDimensions += "sdk"
    productFlavors {
        create("offline") {
            dimension = "sdk"
            isDefault = true
        }
        create("rustore") {
            dimension = "sdk"
        }
    }

    val keystoreProps = rootProject.file("keystore.properties")
    signingConfigs {
        if (keystoreProps.exists()) {
            create("release") {
                val props = Properties()
                keystoreProps.inputStream().use { props.load(it) }
                storeFile = rootProject.file(props.getProperty("storeFile"))
                storePassword = props.getProperty("storePassword")
                keyAlias = props.getProperty("keyAlias")
                keyPassword = props.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            if (keystoreProps.exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources.excludes += setOf("META-INF/*", "META-INF/**")
    }

    buildFeatures {
        buildConfig = false
    }
}

dependencies {
    // SDK подключаются только в флаворе rustore, чтобы offline-сборка
    // по-прежнему работала без интернета.
    "rustoreImplementation"(platform("ru.rustore.sdk:bom:2026.10.01"))
    "rustoreImplementation"("ru.rustore.sdk:pay")
    "rustoreImplementation"("com.my.target:mytarget-sdk:5.52.5")
}
