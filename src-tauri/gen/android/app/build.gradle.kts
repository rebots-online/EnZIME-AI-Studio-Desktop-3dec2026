import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

/**
 * App configuration from the repository's .env files, read the same way as every
 * other build step (scripts/app_env.py): process environment, then `.env`, then
 * the edition file `.env.<APP_EDITION>`, then the committed defaults in `.env.example`. No generate step.
 */
val appEnv: Map<String, String> = run {
    val root = rootProject.projectDir.resolve("../../..").canonicalFile
    fun parse(name: String): Map<String, String> {
        val file = root.resolve(name)
        if (!file.isFile) return emptyMap()
        return file.readLines().mapNotNull { raw ->
            val line = raw.trim()
            if (line.isEmpty() || line.startsWith("#") || !line.contains("=")) return@mapNotNull null
            val key = line.substringBefore("=").trim()
            var value = line.substringAfter("=").trim()
            if (value.length >= 2 && value.first() == value.last() && (value.first() == '"' || value.first() == '\'')) {
                value = value.substring(1, value.length - 1)
            }
            key to value
        }.filter { it.second.isNotEmpty() }.toMap()
    }
    val defaults = parse(".env.example")
    val local = parse(".env")
    val edition = System.getenv("APP_EDITION").orEmpty()
        .ifEmpty { local["APP_EDITION"] ?: defaults["APP_EDITION"] ?: "" }
    require(edition.isEmpty() || (Regex("[a-z0-9-]+").matches(edition) && root.resolve(".env.$edition").isFile)) {
        "APP_EDITION=$edition: there is no .env.$edition"
    }
    val merged = defaults + (if (edition.isEmpty()) emptyMap() else parse(".env.$edition")) + local
    merged + System.getenv().filterKeys { it in merged.keys }.filterValues { it.isNotEmpty() }
}
fun appEnv(key: String): String = requireNotNull(appEnv[key]) { "$key must be set in .env or .env.example" }

val tauriProperties = Properties().apply {
    val propFile = file("tauri.properties")
    if (propFile.exists()) {
        propFile.inputStream().use { load(it) }
    }
}

android {
    compileSdk = 36
    // Code package of the Kotlin sources and Tauri's generated activity; the
    // installable application id below comes from .env.
    namespace = "mba.robin.enzime"
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "false"
        // Android ids allow letters, digits and underscores, so hyphens become underscores.
        applicationId = appEnv("VITE_APP_NAMESPACE").replace('-', '_')
        resValue("string", "app_name", appEnv("VITE_APP_SHORT_NAME"))
        resValue("string", "main_activity_title", appEnv("VITE_APP_NAME"))
        resValue("color", "ic_launcher_background", appEnv("VITE_APP_THEME_COLOR"))
        minSdk = 24
        targetSdk = 36
        versionCode = tauriProperties.getProperty("tauri.android.versionCode", "1").toInt()
        versionName = tauriProperties.getProperty("tauri.android.versionName", "1.0")
    }
    signingConfigs {
        if (System.getenv("LITE_SIGN_RELEASE") == "1") {
            create("production") {
                storeFile = file(requireNotNull(System.getenv("ANDROID_KEYSTORE_PATH")))
                storePassword = requireNotNull(System.getenv("ANDROID_KEYSTORE_PASSWORD"))
                keyAlias = requireNotNull(System.getenv("ANDROID_KEY_ALIAS"))
                keyPassword = requireNotNull(System.getenv("ANDROID_KEY_PASSWORD"))
            }
        }
    }
    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
        }
        getByName("release") {
            if (System.getenv("LITE_SIGN_RELEASE") == "1") {
                signingConfig = signingConfigs.getByName("production")
            }
            ndk.debugSymbolLevel = "FULL"
            isMinifyEnabled = true
            proguardFiles(
                *fileTree(".") { include("**/*.pro") }
                    .plus(getDefaultProguardFile("proguard-android-optimize.txt"))
                    .toList().toTypedArray()
            )
        }
    }
    kotlinOptions {
        jvmTarget = "1.8"
    }
    buildFeatures {
        buildConfig = true
    }
}

rust {
    rootDirRel = "../../../"
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.lifecycle:lifecycle-process:2.10.0")
    // Google Play purchases and the dashboard-designed paywall (RevenueCatPlugin.kt).
    implementation("com.revenuecat.purchases:purchases:10.30.7")
    implementation("com.revenuecat.purchases:purchases-ui:10.30.7")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.4")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
}

apply(from = "tauri.build.gradle.kts")