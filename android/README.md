# TechApp Android app
TechApp launches its Render website in Chrome using a Trusted Web Activity. The verified website association (Digital Asset Links) is published with the signed APK. Chrome may display browser controls for external origins, Google authorization or when verification is unavailable; normal-browser fallback is intentional. There is no embedded WebView or second database.

Install the latest published APK from the website after the build and Render deployment succeed. Existing trial builds are independently signed; uninstall the previous launcher if Android rejects the update. Your Google account documents and database are unaffected. For future in-place updates, configure a persistent private signing keystore before building. Do not commit signing secrets.

Requires Android 7.0 or later. Local build: JDK 17, Gradle 8.9, Android SDK 35, build-tools 35.0.0; run bash android/build.sh. The signed APK and matching assetlinks.json are in android/build/out. The website can also be installed directly from Chrome as a standalone web app.

## Optional launcher app lock (2.50)
On the native TechApp startup screen, choose Enable fingerprint / app lock and verify with Android. If enabled, opening the launcher automatically requests biometric or device screen-lock authentication. Cancel the prompt to access the native screen and choose Disable app lock; disabling also requires verification. If authentication is unavailable, the launcher stays locked. Android Settings controls enrollment; TechApp stores only a local enabled flag. The lock does not protect direct website access, an already-open Chrome/TWA session, or other devices. Google login remains unchanged. The APK must be rebuilt and installed to use this feature.
