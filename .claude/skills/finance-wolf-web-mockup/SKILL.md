---
name: finance-wolf-web-mockup
description: Bring a Finance Wolf Vue screen to parity with docs/mockups while keeping behavior and i18n. Use for any card that changes a screen or its mockup.
---

# Match a mockup

1. Read the mockup, `docs/mockups/styles.css`, the Vue screen, its tests and `features/pulse/PulseScreen.vue`.
2. List the differences as: visual, behavior, or missing API. Propose only the approved scope.
   If the design itself changes, edit the mockup first and get the user's approval.
3. Protect current behavior with tests before changing markup.
4. Reuse the app shell, `AppIcon.vue` and existing styles. Keep stable `data-testid` values.
5. Add every string to `es.json`; the UI is Spanish only.
6. Cover loading, empty, error, success and retry states, keyboard use and labels.
7. Check text contrast, touch targets and long Spanish labels.
8. Compare at 412 px and on desktop with `npm run shot` (several screens in one picture; do not write a new
   screenshot script). Then run e2e with the scope in "Local e2e" in `CLAUDE.md`.

## Never

- Copy sample names, amounts or references from mockups into the app.
- Fake a control whose API does not exist; list it in `docs/ideas.md`.
- Duplicate domain calculations in Vue or add a UI library without approval.
