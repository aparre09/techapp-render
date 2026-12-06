# TechApp app source (v5.74)

Edit the relevant files in `src/app/`, not the generated `public/js/core/report-app-v574.js` bundle. `manifest.json` defines their execution order. The browser loads one classic script to preserve the legacy global bindings, function hoisting, strict mode and initialization order. These are ordered source fragments, not independently executable ES modules.

From the repository root:

```sh
node scripts/build-app.cjs
node scripts/build-app.cjs --check
```

Commit both source edits and the generated bundle. No npm dependencies are required. The check verifies syntax and byte-for-byte agreement with the sources. Runtime regression testing is separate. Keep the versioned bundle URL and offline worker manifest aligned for releases.
