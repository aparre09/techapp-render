#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
test -n "$SDK"
BT="$SDK/build-tools/35.0.0"
gradle --no-daemon assembleRelease
mkdir -p build/out
APK="$(find build/outputs/apk/release -maxdepth 1 -name '*-unsigned.apk' -print -quit)"
test -f "$APK"
"$BT/zipalign" -p -f 4 "$APK" build/aligned.apk
# Use a persistent private keystore when supplied. Personal CI builds otherwise use a new key.
KEYSTORE="${TECHAPP_KEYSTORE:-build/techapp-debug.jks}"
STOREPASS="${TECHAPP_STOREPASS:-android}"
KEYPASS="${TECHAPP_KEYPASS:-android}"
export STOREPASS KEYPASS
if [ ! -f "$KEYSTORE" ]; then
  test "$KEYSTORE" = "build/techapp-debug.jks"
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$STOREPASS" -keypass "$KEYPASS" -alias techapp -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TechApp Personal Build" -noprompt
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias techapp --ks-pass env:STOREPASS --key-pass env:KEYPASS --out build/out/TechApp.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/out/TechApp.apk
"$BT/apksigner" verify --print-certs build/out/TechApp.apk > build/out/cert.txt
python3 - <<'PY'
import json,re,pathlib
p=pathlib.Path('build/out')
s=(p/'cert.txt').read_text()
m=re.search(r'Signer #1 certificate SHA-256 digest: ([0-9a-fA-F:]+)',s)
assert m, 'Signing fingerprint missing'
v=m.group(1).replace(':','').upper()
assert len(v)==64
fp=':'.join(v[i:i+2] for i in range(0,len(v),2))
(p/'assetlinks.json').write_text(json.dumps([{'relation':['delegate_permission/common.handle_all_urls'],'target':{'namespace':'android_app','package_name':'com.techapp.launcher','sha256_cert_fingerprints':[fp]}}],indent=2)+'\n')
PY
