# File tree folders default to collapsed

- Folder state now tracks explicitly expanded paths. Startup, switching books and newly loaded folders therefore default to collapsed, including nested folders.
- Tree refreshes retain manual expansion within the current book. Creating a file expands its folder to show the filename input. The hidden library root keeps its files and menus accessible.
- `client/scripts/patch-filetree-default-collapse.mjs` applies the recovered-bundle change during staging. Applying it again preserves the bundle hash.
- Browser validation passed for defaults, expand/collapse, opening files, new-file inputs, nested folders, root-file menus, refreshes, new folders and resetting on book changes.
- TypeScript, numeric sort, editor workspace, bridge and staged frontend checks passed. Screenshot: `output/playwright/filetree-default-collapsed.png`.
- Windows standalone and installer builds succeeded. Delivered `client/release/AiWriter.exe` and `client/release/AiWriter_2.2.0_x64-setup.exe` with verified SHA-256 sidecars. The running `client/AiWriter.exe` was retained.
