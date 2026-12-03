plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.ankita.dailyprophet"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.ankita.dailyprophet"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    // The app's screens are the shared web app in ../../web (one codebase for browser + Android).
    sourceSets["main"].assets.srcDirs("src/main/assets", "../../web")

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    // Google sign-in + Drive authorization (AuthorizationClient)
    implementation("com.google.android.gms:play-services-auth:21.3.0")
}
