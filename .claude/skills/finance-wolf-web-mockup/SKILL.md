---
name: finance-wolf-web-mockup
description: Bring a Finance Wolf Vue screen to parity with docs/mockups while keeping behavior and i18n. Use for FW-029B, FW-029C and other mockup work.
---

# Match a mockup

1. Read the mockup, `docs/mockups/styles.css`, the Vue screen, its tests and `PulseScreen.vue`.
2. List the differences as: visual, behavior, or missing API. Propose only the approved scope.
3. Protect current behavior with tests before changing markup.
4. Reuse the app shell, `AppIcon.vue` and existing styles. Keep stable `data-testid` values.
5. Add every string to both `es.json` and `en.json`; Spanish is the default.
6. Cover loading, empty, error, success and retry states, keyboard use and labels.
7. Check text contrast, touch targets and long Spanish labels.
8. Compare at 412 px and on desktop, in both languages. Then build and run e2e.

## Never

- Copy sample names, amounts or references from mockups into the app.
- Fake a control whose API does not exist; list it as a follow-up card.
- Duplicate domain calculations in Vue or add a UI library without approval.
