plugins {
    id("com.android.application")
}

// 서명 키 암호·별칭은 저장소에 두지 않고 GitHub Secrets 에서 환경 변수로 넘겨받습니다.
fun envOr(name: String, fallback: String = ""): String {
    val v = System.getenv(name)
    return if (v.isNullOrBlank()) fallback else v
}

android {
    namespace = "kr.jse.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "kr.jse.app"
        minSdk = 29
        targetSdk = 34
        versionCode = 11
        versionName = "1.10"
    }

    // 업데이트가 덮어쓰기로 설치되도록 항상 같은 서명 키를 씁니다.
    // 키는 워크플로가 GitHub Secrets(JSE_KEYSTORE_B64)에서 풀어 android/app/jse.keystore 로 둡니다.
    // 암호와 별칭도 Secrets(JSE_KEYSTORE_PASSWORD / JSE_KEY_ALIAS / JSE_KEY_PASSWORD)에서 옵니다.
    signingConfigs {
        val keystoreFile = file("jse.keystore")
        if (keystoreFile.exists()) {
            create("jse") {
                storeFile = keystoreFile
                storePassword = envOr("JSE_KEYSTORE_PASSWORD")
                keyAlias = envOr("JSE_KEY_ALIAS", "jse")
                keyPassword = envOr("JSE_KEY_PASSWORD", envOr("JSE_KEYSTORE_PASSWORD"))
            }
        }
    }
    buildTypes {
        getByName("debug") {
            signingConfigs.findByName("jse")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
