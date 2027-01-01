# How to Manage Packages and Tools with the Ecosystem Sidebar

Install, remove, and sync KiranaLang CLI tools, embedded MCU SDKs, and project libraries from the Kirana Ecosystem Activity Bar view powered by `kpkg`.

---

## Open the Kirana Ecosystem View

Click the **KiranaLang** icon in the VS Code Activity Bar to open the **Kirana Ecosystem** tree view (`kirana.ecosystemView`). It organizes your workspace into three sections:

1. **Tools & CLI** — global developer tools (`kiranapkg`, `kiranalint`, `kiranadoc`, `kiranareport`).
2. **Embedded SDK & Boards** — `kirana-embedded` installation status plus every board map discovered from `.kirana/deps/kirana-embedded/boards/` and global SDK installs.
3. **Project Libraries** — `dependencies` and `devDependencies` declared in `kirana.json`, official catalog libraries (`kiranaui`, `kiranadb`, `kiranaimg`, `kiranaonnx`, `kiranavec`, `kirana-embedded`), and a custom package installer.

The view toolbar at the top of the panel provides three quick icons:
- **Add Package** (`kirana.addPackage`)
- **Sync Project Dependencies** (`kirana.syncPackages`)
- **Refresh Ecosystem** (`kirana.refreshEcosystem`)

Whenever `kirana.json` is created, edited, or deleted in the workspace, the extension's file watcher refreshes the sidebar automatically.

---

## Install Global CLI Tools (`kpkg`, `kiranalint`, `kiranadoc`, `kiranareport`)

1. Expand **Tools & CLI** in the Kirana Ecosystem sidebar.
2. Hover over an uninstalled tool (marked with a cloud-download icon) and click its inline **Add Package** icon.
   - Selecting `kiranapkg` downloads the latest release from `rvanveshana/kiranapkg`, verifies `SHA256SUMS.txt` when published, extracts via an isolated staging directory, and installs `kpkg` into `<KPKG_HOME>/bin`.
   - Selecting `kiranalint`, `kiranadoc`, or `kiranareport` runs `kpkg add <tool> -g --json` (bootstrapping `kpkg` automatically if it is not installed yet).
3. To remove a global tool later, hover over the installed entry and click the inline **Remove Package** icon (`kpkg remove <tool> -g --json`).

> **Automatic discovery without touching `PATH`:** `resolveManagedToolBinary()` in `src/kpkgBridge.js` checks next to the active `kirana` CLI first, then `<KPKG_HOME>/bin`, then system `PATH`. Globally installed `kiranalint`, `kiranadoc`, and `kiranareport` work immediately in VS Code without editing shell profiles.

Where `<KPKG_HOME>` resolves:
- `KPKG_HOME` environment variable if set.
- Windows default: `%LOCALAPPDATA%\kirana` (global binaries in `%LOCALAPPDATA%\kirana\bin`).
- Linux / macOS default: `${XDG_DATA_HOME:-~/.local}/kirana` (global binaries in `.../kirana/bin`).

---

## Add, Remove, and Sync Project Dependencies

Modifying project-scoped dependencies requires a **Trusted Workspace**.

### Install an Official Library

1. Expand **Project Libraries** in the Ecosystem sidebar.
2. Hover over any catalog library (`kiranaui`, `kiranadb`, `kiranaimg`, `kiranaonnx`, `kiranavec`, or `kirana-embedded`) and click the inline **Add Package** icon.
3. VS Code runs `kpkg add <name> --json` in the project root, updates `kirana.json`, installs into `.kirana/deps/`, and refreshes the tree.

### Install from Custom Sources (Registry, GitHub, Git, HTTPS, Local Path)

Click **Add Package (Registry / Git / URL / Path)…** in **Project Libraries** (or run **`KiranaLang: Add Package (kpkg)`** from the Command Palette):

1. Enter any package specifier supported by `kpkg`:
   - Official or custom registry: `kiranavec` or `kiranavec@^0.1.1`
   - GitHub repository tag/branch: `github:owner/repo@v1.0.0`
   - Generic Git URL: `git+https://gitlab.com/org/lib.git#main`
   - Direct HTTPS archive: `https://releases.example.com/pkg.tar.gz`
   - Local folder: `path:../shared-lib`
2. Choose the installation scope:
   - **Project (`.kirana/deps`)** — `kpkg add <spec>`
   - **Project Dev (`-D`, `.kirana/dev_deps`)** — `kpkg add <spec> -D`
   - **Global (`-g`, shared across projects)** — `kpkg add <spec> -g`

### Sync After Pulling `kirana.json` Changes

When teammates add dependencies to `kirana.json`, click the toolbar **Sync** icon or run **`KiranaLang: Sync Project Dependencies (kpkg sync)`**. VS Code runs `kpkg sync --json` and reports how many packages were installed.

---

## Open Discovered Embedded Boards and Run Ecosystem Tools

- **Embedded boards:** After installing `kirana-embedded` (globally or as a project dependency), expand **Embedded SDK & Boards** and click any board entry to open its `board.map.json` directly in the **Visual Pin-Mux Board Map Editor**. Those same boards also appear automatically in **`KiranaLang: Select Embedded Board Map`**.
- **KiranaDoc:** Run **`KiranaLang: Build Docs (KiranaDoc)`** to execute `kiranadoc --config kiranadoc.json --out site` in a dedicated task terminal. If `kiranadoc` is missing, VS Code offers one-click installation via `kpkg`.
- **KiranaReport:** Run **`KiranaLang: Generate Test Report (KiranaReport)`** to execute `kiranareport .kirana/artifacts/results.json` (with the same one-click install prompt if missing).

---

## Troubleshooting

- **"Trust this workspace to modify project packages":** Project `add`, `remove`, and `sync` are blocked in Restricted Mode. Run **Workspaces: Manage Workspace Trust** to trust the folder, or install tools globally (`-g`) instead.
- **Typo or unknown package error:** `kpkgBridge.js` parses `kpkg --json` diagnostic envelopes and surfaces both the error code (such as `E_UNKNOWN_PACKAGE`) and `kpkg`'s `Hint:` suggestion directly in the VS Code error notification.
- **Custom package registries:** Add `"registries": ["https://..."]` to `kirana.json` (validated offline by `schemas/kirana.schema.json`).

---

## Related Guides

- [Tutorial 2: Visual Pin-Mux Walkthrough](../tutorials/02-visual-pinmux-walkthrough.md)
- [Use Live KiranaLint](../how-to/use-live-kiranalint.md)
- [Commands Reference](../reference/commands.md)
