# Tutorial 1: Setup and First Run

Install KiranaLang for VS Code, set up the managed compiler and language server, create a multi-file project, and run, check, and format your first `.krn` file.

---

## What You Will Build

By the end of this walkthrough you will have:

1. The `rvanveshana.kiranalang` extension installed in Desktop VS Code (`^1.85.0`).
2. A verified `kirana` CLI and `kirana-lsp` installation managed outside your repository.
3. A small project with `kirana.json`, a helper module, and an entry script that you run, check, format, and compile natively.

---

## Step 1: Install the Extension

### From the VS Code Marketplace

1. Open Visual Studio Code and open the Extensions view (`Ctrl+Shift+X` on Windows/Linux, `Cmd+Shift+X` on macOS).
2. Search for **KiranaLang** (`rvanveshana.kiranalang`) and click **Install**.

### From a `.vsix` Release Package

If you prefer offline installation or want to pin an exact extension build, download the `.vsix` archive from [GitHub Releases](https://github.com/rvanveshana/kirana-vscode/releases) and run:

```bash
code --install-extension kiranalang-0.7.1.vsix
```

The extension activates automatically whenever you open a `.krn` file (`onLanguage:kirana`), start a `kirana` debug session (`onDebug:kirana`), or open a `*.map.json` file in the Visual Board Map Editor (`onCustomEditor:kirana.boardMapEditor`).

---

## Step 2: Create a Project Folder and `kirana.json`

Create a new directory called `hello-kirana`, open it in VS Code, and click **Yes, I trust the authors** when VS Code asks about Workspace Trust.

> **Why Workspace Trust matters:** In Restricted Mode, the extension ignores workspace-local binaries, `kirana.json` version pins, and workspace-scoped `kirana.cliPath` / `kirana.lspPath` settings. See [Configure Toolchain and Security](../how-to/configure-toolchain-and-security.md) for details.

Create `kirana.json` at the workspace root. Because the extension bundles `schemas/kirana.schema.json` offline, you get autocomplete and hover documentation for every field right away:

```json
{
  "name": "hello-kirana",
  "version": "0.1.0",
  "entry": "src/main.krn",
  "language": "en",
  "paths": {
    "src": "src",
    "tests": "tests",
    "out": "dist"
  }
}
```

---

## Step 3: Create Your First `.krn` Files

Create `src/greeter.krn`:

```kirana
# kirana: language=en
## Formats a greeting for a caller-supplied name.
## @param name: Recipient name to greet.
## @returns Formatted greeting line.
public def format_greeting(name: str) -> str:
    return f"Namaskara, {name}!"
```

Now create `src/main.krn`:

```kirana
# kirana: language=en
from greeter import format_greeting

def main():
    names = ["Bengaluru", "Mysuru", "Hubballi"]
    for city in names:
        print(format_greeting(city))

main()
```

---

## Step 4: Detect or Install the KiranaLang Toolchain

As soon as you open `src/main.krn`, the extension inspects your system for `kirana` and `kirana-lsp` and shows three status bar indicators in the bottom-right corner:

- **`$(globe) Kirana: en (English)`** — active source language profile (click to switch between `en`, `kn`, and `knu`).
- **`$(rocket) Kirana v0.7.x`** (or **`$(warning) Install KiranaLang`** if missing) — active toolchain version and source (click to switch, install, or browse for a binary).
- **`$(play) Run Kirana`** — one-click runner for the active `.krn` file.

If the warning badge **`Install KiranaLang`** appears:

1. Click **`Install KiranaLang`** in the status bar (or press `Ctrl+Shift+P` and run **`KiranaLang: Update to Latest Version`**).
2. The extension fetches the latest release from GitHub over HTTPS, verifies the `SHA256SUMS` digest when published, audits the archive for path traversal or symlinks, and extracts `kirana` and `kirana-lsp` into your user LocalData folder:
   - **Windows:** `%LOCALAPPDATA%\kirana\versions\<tag>\` (and `%LOCALAPPDATA%\kirana\` for global updates)
   - **Linux / macOS:** `~/.local/kirana/versions/<tag>/` (and `~/.local/kirana/` for global updates)
3. Once extraction finishes, the extension pins `kiranaVersion` in `kirana.json`, updates your workspace settings, and starts `kirana-lsp` automatically.

Verify language server features inside `src/main.krn`:
- Hover over `format_greeting` to view its KDoc signature.
- Press `F12` on `format_greeting` to jump to `src/greeter.krn`.
- Open the **Output** panel and select **KiranaLang** if you ever need to inspect `kirana-lsp` startup logs.

---

## Step 5: Run, Check, Format, and Build

Above line 1 of `src/main.krn`, inline CodeLens actions appear when `kirana.enableCodeLens` is `true`:

- **▶ Run** (`Ctrl+Alt+R` / `Cmd+Alt+R`) — runs `kirana run src/main.krn` in a dedicated task terminal.
- **🐞 Debug** — launches the DAP debugger on `src/main.krn`.
- **✨ Format** (`Shift+Alt+F` / `Shift+Option+F`) — formats the document via `kirana fmt`.

Click **▶ Run** (or press `Ctrl+Alt+R`). The extension saves dirty edits first and executes `kirana` directly via VS Code's `ProcessExecution` API so Python `.venv` activation scripts or shell hooks never intercept the run. Expected terminal output:

```text
Namaskara, Bengaluru!
Namaskara, Mysuru!
Namaskara, Hubballi!
```

Now try the other project actions from the Command Palette (`Ctrl+Shift+P`):

1. **`KiranaLang: Run Project Entry (kirana.json)`** — executes `kirana run` from the directory containing `kirana.json`, even if `src/greeter.krn` is the focused tab.
2. **`KiranaLang: Check Current File`** — runs `kirana check <file.krn>` to type-check without executing.
3. **`KiranaLang: Format Current File`** (`Shift+Alt+F`) — runs `kirana fmt` on a temporary snapshot and applies a `WorkspaceEdit` only if the buffer did not change while formatting ran.
4. **`KiranaLang: Build Native Binary`** — compiles the active `.krn` file AOT via `kirana build <file.krn>`.

---

## Next Steps

- Build and validate microcontroller board maps visually in [Tutorial 2: Visual Pin-Mux Walkthrough](../tutorials/02-visual-pinmux-walkthrough.md).
- Set breakpoints and run `kirana.testing` suites in [Tutorial 3: Debugging and Testing](../tutorials/03-debugging-and-testing.md).
- Write code in English, Kanglish, or Kannada Unicode in [Configure Trilingual Editing](../how-to/configure-trilingual-editing.md).
- Return to the [Documentation Home](../README.md).
