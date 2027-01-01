# Settings and JSON Schemas Reference

Complete reference for every `kirana.*` configuration setting, default language override, environment variable, and offline JSON schema contributed by the extension.

---

## Extension Settings (`kirana.*`)

All seven settings declared in `package.json` under `contributes.configuration.properties`:

| Setting | Type | Default | Restricted in Untrusted Workspaces | Description |
| :--- | :--- | :--- | :---: | :--- |
| `kirana.cliPath` | `string` | `"kirana"` | **Yes** | Path to the `kirana` CLI executable. |
| `kirana.lspPath` | `string` | `"kirana-lsp"` | **Yes** | Path to the `kirana-lsp` Language Server executable. |
| `kirana.enableCodeLens` | `boolean` | `true` | No | Show inline Run / Debug / Format / Test (or Run in Browser / Check on Web) CodeLens actions at line 0 of `.krn` files. |
| `kirana.wasmUrl` | `string` | `"https://rvanveshana.github.io/kiranalang/kirana-playground.wasm"` | **Yes** | WebAssembly runtime URL loaded by VS Code for the Web (`vscode.dev` / `github.dev`). |
| `kirana.lint.enabled` | `boolean` | `true` | No | Enable live KEP-001 / KEP-002 diagnostics via `kiranalint` on file open and save. |
| `kirana.lint.executablePath` | `string` | `""` | **Yes** | Optional explicit path to the `kiranalint` executable. When empty, resolves next to `kirana`, then `<KPKG_HOME>/bin`, then `kiranalint` on `PATH`. |
| `kirana.lint.requireKdoc` | `boolean` | `false` | No | Pass `--kdoc` to `kiranalint` to warn on public classes and functions missing `##` KDoc docstrings (`D001`). |

---

## Language Configuration Defaults

`package.json` enables inline debugger values automatically for KiranaLang files via `contributes.configurationDefaults`:

```json
{
  "[kirana]": {
    "debug.inlineValues": "on"
  }
}
```

You can override this in your own User or Workspace `settings.json` (for example `"debug.inlineValues": "off"`).

---

## Example Settings Configurations

### Strict KDoc & Custom Local Compiler Build (Desktop, Trusted Workspace)

```json
{
  "kirana.cliPath": "D:/PROJECTS/kirana/zig-out/bin/kirana.exe",
  "kirana.lspPath": "D:/PROJECTS/kirana/zig-out/bin/kirana-lsp.exe",
  "kirana.enableCodeLens": true,
  "kirana.lint.enabled": true,
  "kirana.lint.requireKdoc": true
}
```

### Minimal Distraction-Free Editor (Disable CodeLens, Keep Live Linting)

```json
{
  "kirana.enableCodeLens": false,
  "kirana.lint.enabled": true,
  "kirana.lint.requireKdoc": false
}
```

### Self-Hosted WebAssembly Runtime (VS Code for the Web)

```json
{
  "kirana.wasmUrl": "https://assets.example.com/kirana/kirana-playground.wasm"
}
```

---

## Environment Variables Recognized by the Extension

| Variable | Platform | Purpose |
| :--- | :--- | :--- |
| `KPKG_HOME` | All | Overrides the `kpkg` root directory used for `<KPKG_HOME>/bin`, `<KPKG_HOME>/global/installed.json`, and global `kirana-embedded` board discovery. |
| `LOCALAPPDATA` | Windows | Default base for `%LOCALAPPDATA%\kirana` (managed `versions/`, global `kirana`, and default `KPKG_HOME`). |
| `XDG_DATA_HOME` | Linux / macOS | Default base for `${XDG_DATA_HOME}/kirana` when `KPKG_HOME` is unset (falls back to `~/.local/kirana`). |
| `PATH` / `Path` | All | Fallback search path for `kirana`, `kirana-lsp`, `kpkg`, `kiranalint`, `kiranadoc`, and `kiranareport`. |

---

## Bundled Offline JSON Schemas

`package.json` registers two offline JSON Schema validations (`contributes.jsonValidation`) that provide instant autocomplete, hover descriptions, and validation without network access:

| File Pattern | Bundled Schema | Covers |
| :--- | :--- | :--- |
| `kirana.json` | `schemas/kirana.schema.json` | `name`, `version`, `description`, `kiranaVersion`, `entry`, `language` (`en`/`kn`/`knu`), `boardMap`, `embedded` (`board`, `boardMap`, `format`), `paths`, `dependencies`, `devDependencies`, `registries` (`https://`), `libDirs`, `build` |
| `*.map.json`, `board.map.json` | `schemas/board.map.schema.json` | `schema_version` (`1`), `name`, `catalog`, `target`, `cpu`, `optimize` (`ReleaseSmall`/`ReleaseFast`), `arena_bytes`, `linker_script`, `entry`, `entry_symbol`, `startup_sources`, `c_sources`, `c_flags`, `c_includes`, `c_lib_dirs`, `c_libs`, `memory`, `clock`, `flash`, `rtos`, `pins`, `uarts`, `i2cs`, `spis`, `pwms`, `adcs`, `dacs`, `cans`, `timers`, `usb`, `wifi`, `ble`, `watchdog`, `interrupts`, `delay`, `extern_symbols` |

---

## Related Guides

- [Commands, Keybindings, and Menus Reference](../reference/commands.md)
- [Configure Toolchain and Security](../how-to/configure-toolchain-and-security.md)
- [Use Live KiranaLint](../how-to/use-live-kiranalint.md)
