#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
test -n "$SDK"
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
mkdir -p build/classes build/dex build/out
"$BT/aapt2" compile --dir res -o build/resources.zip
"$BT/aapt2" link -I "$PLATFORM" --manifest AndroidManifest.xml -o build/unsigned.apk build/resources.zip
javac -source 8 -target 8 -classpath "$PLATFORM" -d build/classes src/com/techapp/launcher/MainActivity.java
"$BT/d8" --min-api 24 --lib "$PLATFORM" --output build/dex build/classes/com/techapp/launcher/MainActivity.class
(cd build/dex && zip -j ../unsigned.apk classes.dex)
"$BT/zipalign" -p -f 4 build/unsigned.apk build/aligned.apk
# Personal trial signing key generated per build, never committed to the repository.
if [ ! -f build/techapp-debug.jks ]; then
  keytool -genkeypair -keystore build/techapp-debug.jks -storepass android -keypass android -alias techapp -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TechApp Personal Build" -noprompt
fi
"$BT/apksigner" sign --ks build/techapp-debug.jks --ks-key-alias techapp --ks-pass pass:android --key-pass pass:android --out build/out/TechApp.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/out/TechApp.apk
