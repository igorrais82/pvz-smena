pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        // RuStore Pay SDK живёт только в этом репозитории.
        // Пока сборка идёт без SDK (флавор offline), сеть не нужна.
        maven {
            url = uri("https://nexus-external.rustore.ru/repository/maven-rustore-exposed")
            content {
                includeGroup("ru.rustore.sdk")
            }
        }
    }
}

rootProject.name = "PVZ-Smena"
include(":app")
