// SQ5 for Android: the same Python engine and web surface as the desktop app, run inside the
// phone with Chaquopy and shown in a WebView. No PC is needed: the phone talks to the desk directly.
plugins {
    id("com.android.application")
    id("com.chaquo.python")
}

// One version for every build: read it from the Python package.
val appVersion: String = Regex("""__version__\s*=\s*.(\d+)\.(\d+)\.(\d+)""")
    .find(file("../../sqsurface/__init__.py").readText())!!.groupValues.drop(1).joinToString(".")
val (vMajor, vMinor, vPatch) = appVersion.split(".").map { it.toInt() }

// Optional release signing, from the environment (see README). Without it the debug key is used.
val keystorePath: String? = System.getenv("SQ5_KEYSTORE_FILE")?.takeIf { it.isNotBlank() }

android {
    namespace = "app.sq5.surface"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.sq5.surface"
        minSdk = 24 // Chaquopy minimum
        targetSdk = 34
        versionCode = vMajor * 10000 + vMinor * 100 + vPatch
        versionName = appVersion
        ndk {
            // Python 3.12+ on Android is 64-bit only.
            abiFilters += listOf("arm64-v8a", "x86_64")
        }
    }

    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("SQ5_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("SQ5_KEY_ALIAS")
                keyPassword = System.getenv("SQ5_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (keystorePath != null) "release" else "debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// The Python package lives at the repository root. Copy it next to the build so only that package
// (not the whole repository) is packed into the app.
val syncPython = tasks.register<Sync>("syncPython") {
    from("../../sqsurface") {
        exclude("**/__pycache__/**")
    }
    into(layout.buildDirectory.dir("pysrc/sqsurface"))
}
tasks.configureEach {
    if (name == "preBuild" || (name != "syncPython" && name.contains("Python"))) dependsOn(syncPython)
}

chaquopy {
    defaultConfig {
        version = "3.13"
        pip {
            // Newest aiohttp with an Android build for Python 3.13 in Chaquopy's package index.
            install("aiohttp==3.10.10")
        }
        // The web server serves sqsurface/web from disk, so the package must exist as real files.
        extractPackages("sqsurface")
    }
    sourceSets {
        getByName("main") {
            srcDir("build/pysrc")
        }
    }
}
