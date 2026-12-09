# TechApp Flutter mobile (v9 development)

This directory is an isolated mobile experiment. Production remains on the existing web/APK release path; v8 stabilization stays on `stability/v8`. No production deploy, schema changes, Drive writes or release signing are authorized by this scaffold.

## Milestones
1. Inventory existing authentication, account/site isolation, API routes, document generation, caching and notification contracts. Determine which browser-only logic must move to authenticated server APIs; do not duplicate authoritative business rules in Dart.
2. Build Flutter navigation and responsive screens with fake repositories; validate Android layout, back behavior, accessibility and iOS compatibility.
3. Integrate Google sign-in and isolated test accounts with a staging backend; verify token validation, authorization, account switching, cache isolation and offline behavior. Never embed service role keys or server credentials in mobile builds.
4. Migrate Daily, Technical, PMS, Weekly, Issues, Warranty, Checklist and Analytics; retain report status/mode semantics, notification unread state and weekly workbook consistency. Keep Word/PDF/Excel export logic shared where feasible.
5. Test migration parity, error recovery, retries, duplicate prevention, account isolation, document exports and performance. Do not modify production data during testing.
6. Implement and verify the Smart App Updater (see mandatory release gate below).
7. Release only after independent v8 stability and v9 parity gates, backup and rollback plan, and explicit production rollout approval.

## Branch policy
Develop in `flutter/mobile`, with all new mobile files under `mobile_flutter/`. Review and selectively integrate upstream v8 changes without changing production branch or deployment configuration. Do not merge this branch into main until approved.

## Initial prototype
A local mock-only Flutter shell is the first implementation target. It must not authenticate, access cloud data or imply feature parity until the integrations are implemented and tested.

## Smart App Updater — required for first production v9 release
User-approved addition to the migration scope. Implement and verify before the first production Android release; do not defer to a later release. Prototype remains disconnected from live data or update endpoints.

- Automatically check for approved updates on launch and foreground resume (rate-limited); provide a manual Check for updates action, current version/build and release notes. Enable automatic checking by default, with an optional Wi-Fi-only background download preference where supported. Never interrupt editing or discard unsaved drafts; defer install and offer Remind me later. Handle offline, no update, downloading, retry, cancelled install and up-to-date states.
- Use a trusted HTTPS release metadata endpoint for approved stable releases only, with platform, channel, monotonically increasing build number, display version, changelog, minimum supported version and trusted artifact identity. Compare numeric build numbers rather than lexicographic version strings; fail closed on invalid metadata or unexpected URLs. Test fixtures only until an authorized staging endpoint exists. Do not use debug CI artifacts or expose tokens to clients.
- Android direct APK distribution: verify downloaded SHA-256 against authenticated release metadata, package ID and expected signing certificate, and hand off to the Android package installer for user confirmation and any required install-source permission. Preserve data with the same app ID/signing key and compatible schema migrations. Never bypass OS protections, silently install, downgrade, or promise recovery by reinstalling an older build. Keep the current v8 app and prototype identities isolated until release identity/signing and migration are explicitly approved. For Play distribution use Play's supported in-app update flow instead of self-updating APKs.
- iOS: use App Store/TestFlight distribution and an appropriate update link; no APK or self-install flow. Background execution and installation behavior depend on platform policy.
- Keep signing secrets and release publication in approved release CI; no signing or publishing without user approval. Release metadata must only advance after verified approved release artifacts exist. Use staged rollout/forward fixes and backup/recovery procedures; never modify production data during updater testing.
- Release gate: unit tests for version comparisons, malformed metadata, channel isolation, trusted URLs; widget tests for update availability, no update, defer, download and error states; staging integration tests for interrupted/corrupt downloads, signer/package mismatch and offline behavior; physical Android upgrade test with preserved account isolation, local drafts and reports; verify iOS update routing before iOS release. Distinguish implemented code from executed tests and built artifacts in progress reports.

### Migration decision log
- User requested automatic Smart App Updater as part of v9 migration. Accepted as a mandatory release gate; this entry defines requirements only, not a completed implementation. Current verified prototype build: GitHub Actions run 48333010150. Next implementation: mock update policy and UI, then authorized staging distribution and device upgrade tests. No production publishing or live endpoint changes authorized.
