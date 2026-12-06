# TechApp cloud source (v5.75)

The ordered fragments in this directory rebuild the existing `public/cloud.js` inside its original private closure. They are source fragments, not independent ES modules. Google OAuth, Drive, database transactions, AI providers, Gmail, session handling and offline recovery logic are unchanged. No server or database migration is needed for this source-only change.

Edit these source files rather than the generated cloud bundle. From the repository root run `node scripts/build-app.cjs` to regenerate both application and cloud bundles, then `node scripts/build-app.cjs --check` to verify syntax and exact source/bundle agreement. Commit both the source and generated output. Keep the manifest order intact.
