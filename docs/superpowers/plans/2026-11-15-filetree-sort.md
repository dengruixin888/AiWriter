# File tree numeric sorting fix

- Report: chapter files appeared in lexical order, for example chapter 100 through 109 before chapter 10.
- Cause: the native directory tree compares names as strings; the file-tree view's `J3` helper only copied or reversed that incoming sequence.
- Fix: use a cached Chinese `Intl.Collator` with `numeric: true` for local-library and custom-folder files. Apply descending order after sorting. Preserve the existing curated ordering of system groups and retain file identities and the original store array.
- Integration: `client/scripts/patch-filetree-sort.mjs` patches the recovered bundle in both source and staged assets. Web staging runs the patch; the release pipeline runs `test:filetree-sort`.
- Regression checks: the screenshot's 10/100 boundary, 151 chapter files, ascending/descending, volume/chapter number combinations, zero padding, numbered notes, empty lists and curated system files. Repeated patching preserves the bundle hash.
- Validation: TypeScript, file-tree regressions, editor workspace regressions, bridge contracts and staged frontend checks passed. Browser validation checked all 151 displayed names in both directions, including the 99/100 boundary.
- Screenshots: `output/playwright/filetree-numeric-ascending.png`, `output/playwright/filetree-numeric-descending.png`.
- Windows release build succeeded. Updated standalone binaries: `client/AiWriter.exe`, `client/release/AiWriter-file-sort.exe`; installer: `client/release/AiWriter_2.2.0_x64-setup.exe`. SHA-256 sidecars verified. The active `client/release/AiWriter.exe` was retained.
