# Getting Started with KiranaLang for VS Code

The official **KiranaLang for Visual Studio Code** extension (`rvanveshana.kiranalang`) turns both **Desktop VS Code** (Windows, Linux, macOS) and **VS Code for the Web** (`vscode.dev` / `github.dev`) into a complete IDE for KiranaLang — from your very first `.krn` script to multi-file desktop apps and bare-metal microcontroller firmware.

## 1. Install the Extension

### From VS Code Marketplace (Recommended)

1. Open Visual Studio Code.
2. Open **Extensions** (`Ctrl+Shift+X` on Windows/Linux, `Cmd+Shift+X` on macOS).
3. Search for **`KiranaLang`** (`rvanveshana.kiranalang`) and click **Install**.

### From a GitHub Release (`.vsix`)

Download `kiranalang-vscode.vsix` from [Releases](https://github.com/rvanveshana/kirana-vscode/releases) and run:

```bash
code --install-extension kiranalang-vscode.vsix
```

## 2. Automatic Toolchain Setup (Desktop)

Open any `.krn` file — the extension automatically checks for `kirana` and `kirana-lsp`. If KiranaLang is not installed yet:

1. Click **`Install KiranaLang`** in the bottom-right status bar (or press `Ctrl+Shift+P` → **`KiranaLang: Update to Latest Version`**).
2. The extension downloads the official release archive, verifies its **SHA-256 checksum**, and extracts it cleanly into your user LocalData directory (`%LOCALAPPDATA%\kirana\versions\` on Windows, `~/.local/kirana/versions/` on Linux/macOS).

## 3. Running, Formatting & Testing Files

Every `.krn` file gets inline **CodeLens** controls above line 1 (**▶ Run · 🐞 Debug · ✨ Format · 🧪 Run Tests**) plus editor toolbar icons:

| Action | Shortcut | What It Runs |
| :--- | :---: | :--- |
| Run Current File | `Ctrl+Alt+R` (`Cmd+Alt+R`) | `kirana run <file.krn>` via direct `ProcessExecution` |
| Format Current File | `Shift+Alt+F` (`Shift+Option+F`) | `kirana fmt <file.krn>` (4-space canonical formatting) |
| Debug Current File | `F5` | Launches native DAP debugger (`kirana dap`) |
| Build Native Binary | Command Palette | `kirana build <file.krn>` (Native AOT executable) |
| Build Embedded Firmware | Command Palette | `kirana build --embedded --map <board.map.json>` (`.bin`/`.hex`/`.elf`/`.a`) |

> **Zero Python `.venv` interference:** The extension runs `kirana` directly via VS Code's `ProcessExecution` API instead of an interactive shell, so mixed Python/Node workspaces never hijack execution.

## 4. Zero-Install Browser Mode (`vscode.dev` / `github.dev`)

Open any GitHub repository containing `.krn` files in `vscode.dev` or `github.dev`. The Web Extension loads KiranaLang's WebAssembly runtime (`kirana-playground.wasm`) directly in your browser with multi-file workspace VFS sync, live red-squiggle diagnostics, and streamed Output execution.
