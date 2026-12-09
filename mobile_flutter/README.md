# TechApp Flutter mobile (v9 development)

This directory is an isolated mobile experiment. Production remains on the existing web/APK release path; v8 stabilization stays on `stability/v8`. No production deploy, schema changes, Drive writes or release signing are authorized by this scaffold.

## Milestones
1. Inventory existing authentication, account/site isolation, API routes, document generation, caching and notification contracts. Determine which browser-only logic must move to authenticated server APIs; do not duplicate authoritative business rules in Dart.
2. Build Flutter navigation and responsive screens with fake repositories; validate Android layout, back behavior, accessibility and iOS compatibility.
3. Integrate Google sign-in and isolated test accounts with a staging backend; verify token validation, authorization, account switching, cache isolation and offline behavior. Never embed service role keys or server credentials in mobile builds.
4. Migrate Daily, Technical, PMS, Weekly, Issues, Warranty, Checklist and Analytics; retain report status/mode semantics, notification unread state and weekly workbook consistency. Keep Word/PDF/Excel export logic shared where feasible.
5. Test migration parity, error recovery, retries, duplicate prevention, account isolation, document exports and performance. Do not modify production data during testing.
6. Release only after independent v8 stability and v9 parity gates, backup and rollback plan, and explicit production rollout approval.

## Branch policy
Develop in `flutter/mobile`, with all new mobile files under `mobile_flutter/`. Review and selectively integrate upstream v8 changes without changing production branch or deployment configuration. Do not merge this branch into main until approved.

## Initial prototype
A local mock-only Flutter shell is the first implementation target. It must not authenticate, access cloud data or imply feature parity until the integrations are implemented and tested.
