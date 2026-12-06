# TechApp v5.75 release regression checklist

## Automated (no real account or reports)
- Run `node scripts/regression-check.cjs` from a full checkout; validates both generated bundles, baseline CSS order/content, cloud runtime parity, utility behavior and offline asset requirements.
- With Playwright installed, run `node scripts/browser-smoke.cjs`; checks signed-out desktop and Android-emulated Chromium startup, styles, script globals, offline caching and unauthenticated access protection.

## Real-account acceptance (test site, disposable files)
- Google login: open on desktop and Android APK; verify correct account, existing site and library, logout/reconnect, no cross-account data.
- Synchronization: create a disposable Daily report on phone, verify on desktop; edit and delete it, verify both devices; preserve all existing reports.
- Create Daily, Technical (Installation and Troubleshoot), PMS and Weekly Monitoring reports. Check naming, required fields, preset matching, confirmation, empty report and saved state.
- Open, edit and export DOCX/PDF/XLSX; verify signature, photos, remarks/recommendation bullets, dates, preview zoom and document content.
- Workspace: verify Warranty candidate triggers, Pending Issues, Analytics, Parking Checklist and Recycle Bin. Use disposable items only for mutations.
- Offline: prepare while signed in; disconnect, reopen and verify account-bound cached library, reconnect and verify synchronization. Do not make unverified writes to production records.
- Android APK: back navigation, layout, sharing, version refresh and offline restoration. An emulated browser is not a substitute for APK testing.

Do not promote to production until acceptance checks are satisfactory. Source backup: backup/v5.69-pre-modularization. Keep Google Drive reports backed up separately.
