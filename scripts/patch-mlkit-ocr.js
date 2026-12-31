const fs = require('node:fs');
const path = require('node:path');

const mlkitDir = path.join(__dirname, '..', 'node_modules', 'react-native-mlkit-ocr', 'android');
if (!fs.existsSync(mlkitDir)) {
  process.exit(0);
}

const buildGradlePath = path.join(mlkitDir, 'build.gradle');
const manifestPath = path.join(mlkitDir, 'src', 'main', 'AndroidManifest.xml');
const consumerRulesPath = path.join(mlkitDir, 'consumer-rules.pro');

const modernBuildGradle = `apply plugin: 'com.android.library'
apply plugin: 'kotlin-android'

def safeExtGet(prop, fallback) {
  rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
  namespace "com.reactnativemlkitocr"
  compileSdk safeExtGet('compileSdkVersion', 35)

  defaultConfig {
    minSdk safeExtGet('minSdkVersion', 24)
    targetSdk safeExtGet('targetSdkVersion', 35)
    versionCode 1
    versionName "1.0"
    consumerProguardFiles 'consumer-rules.pro'
  }

  buildTypes {
    release {
      minifyEnabled false
    }
  }

  lint {
    disable 'GradleCompatible'
  }

  compileOptions {
    sourceCompatibility JavaVersion.VERSION_17
    targetCompatibility JavaVersion.VERSION_17
  }

  kotlinOptions {
    jvmTarget = '17'
  }
}

repositories {
  mavenCentral()
  google()
}

dependencies {
  implementation 'com.facebook.react:react-android'
  implementation "org.jetbrains.kotlin:kotlin-stdlib:\${safeExtGet('kotlinVersion', '2.0.21')}"
  // Bundled offline ML Kit text recognition model (works immediately on first launch, no Play Services lazy download)
  implementation 'com.google.mlkit:text-recognition:16.0.1'
}
`;

const modernManifest = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application>
    <meta-data
        android:name="com.google.mlkit.vision.DEPENDENCIES"
        android:value="ocr" />
  </application>
</manifest>
`;

const consumerRules = `-keep class com.reactnativemlkitocr.** { *; }
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
-dontwarn com.google.mlkit.**
`;

fs.writeFileSync(buildGradlePath, modernBuildGradle, 'utf8');
fs.writeFileSync(manifestPath, modernManifest, 'utf8');
fs.writeFileSync(consumerRulesPath, consumerRules, 'utf8');
console.log('[patch-mlkit-ocr] Updated react-native-mlkit-ocr (bundled offline model + AGP 8+ + R8 rules)');
