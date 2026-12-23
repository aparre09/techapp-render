# TechApp Flutter mobile (v9 development)

This directory is an isolated mobile experiment. Production remains on the existing web/APK release path; v8 stabilization stays on `stability/v8`. No production deploy, schema changes, Drive writes or release signing are authorized by this scaffold.

## Milestones
1. Inventory existing authentication, account/site isolation, API routes, document generation, caching and notification contracts. Determine which browser-only logic must move to authenticated server APIs; do not duplicate authoritative business rules in Dart.
2. Build Flutter navigation and responsive screens with fake repositories; validate Android layout, back behavior, accessibility and iOS compatibility.
3. Integrate Google sign-in and isolated test accounts with a staging backend; verify token validation, authorization, account switching, cache isolation and offline behavior. Never embed service role keys or server credentials in mobile builds.
4. Migrate Daily, Technical, PMS, Weekly, Issues, Warranty, Checklist and Analytics; retain report status/mode semantics, notification unread state and weekly workbook consistency. Keep Word/PDF/Excel export logic shared where feasible.
5. Test migration parity, error recovery, retries, duplicate prevention, account isolation, document exports and performance. Do not modify production data during testing.
6. Implement and verify the Smart App Updater and all 15 required zero-additional-cost reliability integrations (see acceptance gates below).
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

## Required reliability integrations — zero additional cost
User approved all 15 recommendations for the first testable Flutter release, conditional on no additional charges. These complement, not replace, the Smart App Updater and existing feature parity. Implement incrementally in isolated mock/staging environments, with no production data or deployment changes. Each item must be demonstrable in a test APK and pass its acceptance checks before marking complete. Record evidence (commit, CI, test results, artifact, device test when applicable). All are pending implementation at approval.

### Cost and privacy guardrails
- Zero incremental cost is a hard constraint. Reuse existing authorized infrastructure within current entitlements; prefer open-source libraries with compatible licenses, local processing, and genuinely no-cost service tiers. Check current quotas, terms, licenses and billing settings before enabling external integrations; free-to-start, trial credits, billing-enabled tiers, or metered overage are not approval to spend. Do not enable billing, payment methods, paid plans, commercial SDKs, paid store enrollment, paid runners, or provision any chargeable resources. Do not increase existing paid commitments or knowingly incur overage. Treat storage, bandwidth, build minutes, server requests, telemetry and AI usage as limited resources. If cost cannot be bounded or verified, use a local/mock implementation or a clearly documented free alternative and mark the live integration blocked; ask the user before any cost-bearing exception. Do not represent a mock as fully working.
- Design offline-safe fallbacks, bounded queues/cache/logs, request backoff and quota-aware sync. External crash/performance telemetry must be opt-in or otherwise explicitly approved, minimize and redact sensitive data, avoid report content, access tokens, identifiers and document URLs, and support disabling. No new vendor setup or external account access without appropriate authorization; avoid transmitting test/production records to telemetry providers.
- Prefer Android-first free test APK distribution, no release signing/publication without approval. iOS store fees or any non-free distribution step require separate approval. Existing operating costs are not waived by this plan.

### Implementation and acceptance checklist
| ID | Integration | Acceptance test / observable behavior |
| --- | --- | --- |
| R01 | Offline-first system | In airplane mode create/edit a local report draft; restart and recover it; reconnect and sync once, surface conflicts without data loss. |
| R02 | Optimistic UI | Save/delete shows immediate pending feedback; failed server action rolls back or remains explicitly pending with retry; no false success or duplicate record. |
| R03 | Smart background sync | Queue operations across disconnect/reconnect, retry with bounded backoff and idempotency; reconcile web/mobile via authoritative APIs; demonstrate OS-permitted background work and foreground fallback. |
| R04 | Intelligent cache | Cached pages load offline, refresh stale data when connected, enforce TTL/size limits and invalidate on changes; no cross-account/site exposure. |
| R05 | Native push notifications | With authorized free provider or supported free alternative, test permission, foreground/background delivery, deep links, unread counts, expiry/pending events, token rotation and sign-out cleanup; distinguish local/mock notifications from real push. |
| R06 | Automatic crash reporting | Capture an intentional test exception, redact secrets and report data, demonstrate recoverable diagnostic record and consent/disable behavior; no billable telemetry. |
| R07 | Performance monitoring | Measure startup, screen latency, frames and sync timing under controlled workloads; show useful diagnostics without sending private report content or paying for collection. |
| R08 | Optional biometric unlock | Test enrolled biometric, denied/cancelled/unavailable states, fallback and account switching; never bypass Google authentication or server authorization. |
| R09 | Automatic draft recovery | Force close/restart during report editing; restore all eligible fields and attachment references for the correct account/site; clear only after confirmed save or explicit discard. |
| R10 | Smart upload queue | Queue multiple attachments/reports, interrupt network/app, retry without duplicates; show pending/failed/success and support cancellation with safe cleanup. |
| R11 | Native image processing | Rotate, crop, resize and compress locally; preserve required quality, orientation and original where needed; verify report image export. |
| R12 | Unified document viewer | Open representative Word, PDF and Excel reports using compatible free rendering paths; verify layout, zoom, rotation, back navigation, export and offline/error behavior; use server-generated preview if necessary. |
| R13 | Secure account isolation | Two authorized test accounts cannot see each other's reports, documents, cached data, drafts, queue or notifications; enforce server authorization, safe token storage and session invalidation. |
| R14 | Remote feature configuration | Approved free config mechanism toggles only prebuilt features; validate schema, defaults, offline fallback and authorized changes; no arbitrary remote code, secrets or permission bypass. |
| R15 | Audit trail and recovery | Record actor/context and operation outcome for test creates/edits/deletes, redact sensitive data, enforce access, bounded retention and demonstrate safe recovery consistent with existing Recycle Bin. |

### Delivery and test handoff
Prioritize R13, R09, R01, R03, R10 and R02 as foundation before migrating write-heavy features; add diagnostic hooks early (R06/R07), then integrate the remaining items with the relevant features. Use existing approved visual workflows unless the user approves major changes. Build a testable Android APK with a concise checklist for all 15 integrations and Smart App Updater, covering mock vs authorized staging vs physical-device results. Include a simple free diagnostics entry point if useful to test these systems; do not add a separate paid service. Report release blockers and incomplete items explicitly rather than claiming parity. No production release until acceptance, user device testing and explicit release approval.

### Migration decision log — reliability scope
- User approved all 15 integrations on condition of no additional payment and wants to test them when Flutter is complete. Adopted as test-release acceptance gates, alongside the existing mandatory updater. No code implementation, vendor activation, billing changes or successful feature tests are implied by this documentation change.

### Development log — 2026-12-10
- Verified run 48349555374: analyzer clean, 2 widget tests passed, debug APK built and artifact 16308502239 uploaded (66,724,265 bytes). No physical-device verification.
- Reviewed stability/v8 techapp-verify and techapp-library contracts: Google access token audience, expiry and drive.file scope are validated server-side; owner derived from Drive permissionId hash, not email or client-supplied account. Library open binds Drive root/base and issues short-lived signed session; read uses revision and commit uses compare-and-swap with idempotent next revision. Existing open can initialize database records, so never call production for tests. Native OAuth audience compatibility and isolated staging must be verified before real sign-in; no secrets or production endpoint configured.
- Added mock-only account/site scoped in-memory store with generation leases to reject stale async writes after switching or sign-out; tests cover isolation, stale writes, clearing and invalid scopes. This is a foundation, not real authentication, durable storage or server authorization. New CI pending. Next: wire mock session lifecycle into shell and audit report/site contracts. Firebase optional; no billing or vendor activation.

- Run 48361505049 verified the scoped store with six passing tests and debug APK artifact 16314480383. The shell now lets testers select a demo account, switch accounts and sites, and sign out. A sample report draft exercises in-memory isolation and sign-out cleanup. Widget coverage exercises these transitions through the UI. Real Google sign-in, persistent drafts, and staging isolation are still pending.

### Development log — 2026-12-11
- Bright Modern first increment: cloud-white background, royal-blue branding, five navigation destinations and central blue Create icon. Create shares the existing scoped mock draft; no live report writes. Added widget coverage; CI verification pending. Next: dashboard cards, overview slideshow, compact site selector, mock notifications and responsive floating navigation; optional dark mode. Attendance parity is also in the backlog, including editable past dates, rest days and exact DTR Excel template/cutoff naming.

- Bright Modern second increment: white Home report cards with pastel blue, purple, green and amber icons. Cards open the existing scoped Reports tab; no live report routing or data writes. Added widget coverage for the Daily card color and navigation. CI pending. Next: overview slideshow and compact site selector.

- CI run 48754299691: analyzer clean, seven tests passed, two failed because Home heading and navigation both use Reports. Scoped the three Reports taps to NavigationBar, retaining all isolation assertions. APK build was skipped; corrected CI pending.

- 2026-12-12: Added manual three-slide Home Overview (Issue, Warranty, Checklist), explicitly mock-only with no live counts. Slide selection resets when account/site changes. Added widget regression for cycling and site reset. CI pending; next compact site selector.

- 2026-12-12: Compact outlined site selector with location icon and expanded text, retaining existing account/site switching and draft isolation. Added widget coverage for selection and compact decoration. CI pending.

- 2026-12-12: Compact selector CI 48952472433 passed analyzer and widget tests; Android build failed on Maven Central HTTP 429 resolving Kotlin 2.0.21. No APK artifact. Added explicit mock connection indicator (never claims online) and widget coverage across site switch and sign-out. No network probing or production access. New CI pending.

- 2026-12-12: Connection indicator CI 48958235670: analyzer clean, 12 tests passed, debug APK built; artifact 16609809186. Added mock profile and notification bell dialogs, preserving sign-out and account/site selection; regression covers switching accounts, closing dialogs and sign-out. No live notifications or authentication. New CI pending.

- 2026-12-14: Owner-approved final UI supersedes Bright Modern. First isolated increment: Home header uses Flutter SDK FlutterLogo (Flutter project branding) and bold TechApp title; existing mock bell/profile/sign-out retained. Added header widget regression and updated Home title assertions. Welcome banner, white theme, grid and navigation remain next increments. CI pending; no release.

- 2026-12-15: Header CI 49185478855 passed analysis, widget tests and debug APK build; artifact 16705987975. Added white scaffold/app bar and pale cyan Home welcome banner using the active demo account and decorative Flutter SDK logo. Added account-switch/sign-out widget coverage. Existing navigation and mock scope retained; new CI pending.

- 2026-12-15: Welcome banner CI 49410262972: analyzer clean, 14 tests passed and one failed because the lazy Home list had not built the Daily Report card. Scroll the existing regression to the card before checking its color and navigation. No production changes; corrected CI pending.

- 2026-12-16: Prior correction CI 49564742875 passed analysis, widget tests and debug APK build; artifact 16891713467 (66,737,800 bytes). Replaced Home pastel cards with flat two-row report grid, pale cyan icon tiles and thin dividers. Weekly Report is the Home label only; existing Weekly Monitoring route and shared scoped mock draft remain unchanged. Added geometry, color and navigation widget assertions. Navigation/Workspace relocation remains next; CI pending, no release.

- 2026-12-23: Implemented owner-approved bottom tabs Home, Workspace, Create, Sites, Attendance; rounded blue Create icon. Home report grid opens a secondary Reports screen (with back navigation); Reports/Create share the existing scoped mock draft. Workspace now hosts overview, Issue, Warranty, Checklist, Recycle Bin and Analytics overview. Sites owns mock site selection; Attendance is explicitly disconnected pending DTR migration. Updated existing geometry, routing, scope/sign-out and overview tests for the new navigation. Previous grid CI 49664483858 passed; this increment's CI pending. No live endpoints or production changes.

- 2026-12-23: Navigation CI 51246833862 passed analysis and all 15 tests; debug APK artifact 17626059091 (66,740,557 bytes), archive SHA-256 verified and APK extracted/ZIP integrity checked; no physical testing. Added sample notification bell red dot with clear-on-open behavior isolated by demo account/site and cleared on sign-out. Reviewed v8 `src/app/core/report-library.js` folder notice scope, matching and pending resolution rules: this bell uses synthetic fixtures only and does not clear v8 report/folder notices or implement live notification delivery. Added widget regression for account and site isolation and sign-out. New CI pending. Next: responsive layout and authenticated staging contracts; no production release.
