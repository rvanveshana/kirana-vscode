# How to Use Live KiranaLint Diagnostics

Enable live KEP-001 style checks and KEP-002 `##` KDoc validation on open, save, or across the whole workspace with `kiranalint`.

---

## Prerequisites

Install [`kiranalint`](https://rvanveshana.github.io/kiranalint/latest/) using either:

- The **Kirana Ecosystem** sidebar (**Tools & CLI → `kiranalint` → Add Package**), which installs it into `<KPKG_HOME>/bin` with zero `PATH` edits required, or
- A manual binary placed on your system `PATH`, or pointed to explicitly via `kirana.lint.executablePath`.

---

## Configure KiranaLint Settings

Open VS Code **Settings** (`Ctrl+,`) and search for `kirana.lint`, or add the settings directly to `.vscode/settings.json` (trusted workspace) or User Settings:

```json
{
  "kirana.lint.enabled": true,
  "kirana.lint.executablePath": "",
  "kirana.lint.requireKdoc": true
}
```

How each setting behaves:

- **`kirana.lint.enabled`** *(default `true`)* — runs `kiranalint <target> --json` whenever you open or save a `file`-scheme `.krn` document. Setting it to `false` immediately cancels any running `kiranalint` processes and clears the `kiranalint` diagnostic collection.
- **`kirana.lint.executablePath`** *(default `""`, restricted in untrusted workspaces)* — explicit path to `kiranalint`. When left empty, `resolveLinterBin()` checks `<KPKG_HOME>/bin` and sibling directories via `resolveManagedToolBinary('kiranalint')`, then falls back to `kiranalint` (`kiranalint.exe` on Windows) on `PATH`.
- **`kirana.lint.requireKdoc`** *(default `false`)* — appends `--kdoc` to `kiranalint` invocations so public classes and functions missing `##` KEP-002 KDoc docstrings produce `D001` warnings (and parameter-mismatch `D002` checks).

---

## Project-Level Rules with `kiranalint.json`

Because the extension spawns `kiranalint` with `cwd` set to the file's directory (for single-file lints) or the workspace folder root (for workspace lints), `kiranalint` picks up your repository's `kiranalint.json` automatically:

```json
{
  "maxFileLines": 1500,
  "maxLineLength": 120,
  "requireKdoc": true
}
```

Every diagnostic returned by `kiranalint --json` appears in VS Code's **Problems** panel (`Ctrl+Shift+M`) with:
- Source set to `kiranalint`
- Rule code (for example `D001`, `D002`, or `KEP` fallback)
- Message plus optional `(hint)` suffix when `kiranalint` supplies a fix hint
- Clamped line/column ranges (`computeDiagnosticRange()`) so highlights never spill past the end of short or empty lines

---

## Run Manual File and Workspace Lints

In addition to automatic lints on open and save, you can trigger checks on demand from the Command Palette (`Ctrl+Shift+P`):

- **`KiranaLang: Lint Current File (KiranaLint)`** (`kirana.lintFile`) — lints the active `.krn` document immediately.
- **`KiranaLang: Lint Workspace (KiranaLint)`** (`kirana.lintWorkspace`) — clears previous `kiranalint` diagnostics and runs `kiranalint <folder> --json` across every open workspace folder.

---

## Performance, Cancellation, and Process Safety

`src/linter.js` is built so rapid saves and large repos stay responsive:

- **Per-target process cancellation:** Saving a file again before the previous `kiranalint` run finishes kills the superseded child process and ignores any stale output.
- **15-second timeout & 4 MiB buffer:** Hung runs are terminated after 15 seconds and logged to the **KiranaLang** Output channel instead of stalling the extension host.
- **Clean disposal on close:** Closing a `.krn` tab cancels any in-flight lint for that file and removes its diagnostics from the Problems panel.
- **Workspace Trust protection:** In Restricted Mode, workspace-scoped `kirana.lint.executablePath` overrides are ignored; only your global User setting, `<KPKG_HOME>/bin`, or system `PATH` is used.

---

## Troubleshooting

- **No warnings appear in the Problems panel:**
  1. Confirm `kirana.lint.enabled` is `true`.
  2. Open the **Output** panel → **KiranaLang** and look for `[kiranalint] 'kiranalint' not found on PATH`.
  3. Install `kiranalint` from the Ecosystem sidebar or set `kirana.lint.executablePath` in User Settings. Updating `kirana.lint.executablePath` resets the one-time missing-binary notice and re-lints the active editor immediately.
- **Timeout message in Output channel:** If a very large workspace times out at 15 seconds during `kirana.lintWorkspace`, exclude generated directories in `kiranalint.json` or lint individual files/subdirectories.

---

## Related Guides

- [Manage Packages with the Sidebar](../how-to/manage-packages-with-sidebar.md)
- [Settings Reference](../reference/settings.md)
- [Configure Toolchain and Security](../how-to/configure-toolchain-and-security.md)
