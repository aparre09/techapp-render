# TechApp Android launcher

A small native Android launcher opens the existing Render site in Chrome (or the default browser). It does not embed a WebView, collect credentials, request Android permissions, or maintain a second report database. Sign in with the same Google account as your PC.

Requires Android 7.0 (API 24) or later. The APK is signed for personal testing, not distributed through Google Play. Each CI build generates a new signing key; uninstall an older launcher before installing another independently signed build. Your reports remain in the browser/Google Drive, not in the launcher.

Download the signed APK from a successful **Build TechApp Android APK** Actions run under Artifacts. GitHub wraps the APK in a ZIP: extract TechApp.apk before installing. Install only from your own trusted build. The website updates independently of the APK.

To build locally with Android SDK Platform 35, Build Tools 35.0.0, JDK 17 and zip: run bash android/build.sh. Output: android/build/out/TechApp.apk.
