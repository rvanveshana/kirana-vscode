# KiranaLang for Visual Studio Code

[![Version](https://img.shields.io/badge/version-0.7.1-14b8a6.svg)](https://github.com/rvanveshana/kirana-vscode/releases)
[![Docs](https://img.shields.io/badge/docs-Kirana%20VS%20Code-0ea5e9.svg)](https://rvanveshana.github.io/kirana-vscode/latest/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Sponsor: RV Anveshana](https://img.shields.io/badge/sponsor-RV%20Anveshana-8b5cf6.svg)](https://rvanveshana.com)

Official Visual Studio Code extension for **[KiranaLang](https://rvanveshana.github.io/kiranalang/)** (`rvanveshana.kiranalang`) — supporting **Desktop VS Code** (Windows, Linux, macOS) and **VS Code for the Web** (`vscode.dev` and `github.dev`).

Includes trilingual syntax highlighting (`en`, `kn`, `knu`), multi-file `kirana-lsp` intelligence, native DAP debugging with live inline values, `kirana fmt` formatting, live KEP-001/002 `kiranalint` diagnostics, an Activity Bar Ecosystem Manager (`kpkg`), per-project toolchain management, WebAssembly browser execution, and an interactive **Visual Pin-Mux Board Map Editor** for embedded `*.map.json` firmware targets.

---

## First Steps

1. **Install the extension:** Search for **KiranaLang** (`rvanveshana.kiranalang`) in VS Code Extensions (`Ctrl+Shift+X`), or install a `.vsix` from [GitHub Releases](https://github.com/rvanveshana/kirana-vscode/releases) with `code --install-extension kiranalang-0.7.1.vsix`.
2. **Install the KiranaLang toolchain (Desktop):** Open any `.krn` file and click **`Install KiranaLang`** in the bottom-right status bar (or run **`KiranaLang: Update to Latest Version`**). Managed binaries install into `%LOCALAPPDATA%\kirana\versions\` (Windows) or `~/.local/kirana/versions/` (Linux/macOS) with HTTPS-only transport and SHA-256 verification.
3. **Run your first file:** Press `Ctrl+Alt+R` (`Cmd+Alt+R` on macOS) or click **▶ Run** above line 1. On `vscode.dev` or `github.dev`, your `.krn` file runs directly in the browser via WebAssembly.

---

## Documentation Pathways

### Tutorials (Step-by-Step Walkthroughs)

- **[Tutorial 1: Setup and First Run](docs/tutorials/01-setup-and-first-run.md)** — Install the extension, set up the managed compiler and LSP, create `kirana.json`, and run, check, format, and build your first project.
- **[Tutorial 2: Visual Pin-Mux Walkthrough](docs/tutorials/02-visual-pinmux-walkthrough.md)** — Configure STM32 QFN-48 and RP2040 DIP-40 boards visually, quick-assign pins on the SVG chip, auto-fix register drift, and build `.bin`/`.hex`/`.elf`/`.a` firmware.
- **[Tutorial 3: Debugging and Testing](docs/tutorials/03-debugging-and-testing.md)** — Launch `kirana dap`, inspect live inline values, configure `.vscode/launch.json`, run `kirana.testing` suites, and generate KiranaReport summaries.

### How-to Guides (Practical Recipes)

- **[Configure Trilingual Editing](docs/how-to/configure-trilingual-editing.md)** — Work across English (`en`), Kanglish (`kn`), and Kannada Unicode (`knu`) profiles with BOM/shebang-safe switching, snippets, and Unicode-bounded highlighting.
- **[Manage Packages with the Ecosystem Sidebar](docs/how-to/manage-packages-with-sidebar.md)** — Install global CLI tools (`kpkg`, `kiranalint`, `kiranadoc`, `kiranareport`), manage `kirana.json` dependencies, and open discovered embedded boards.
- **[Use Live KiranaLint Diagnostics](docs/how-to/use-live-kiranalint.md)** — Enable real-time KEP-001/002 checks on open and save, enforce `##` KDoc rules (`kirana.lint.requireKdoc`), and tune `kiranalint.json`.
- **[Run in VS Code for the Web and WASM](docs/how-to/run-in-vscode-web-and-wasm.md)** — Run and type-check multi-file `.krn` repos on `vscode.dev` / `github.dev`, configure `kirana.wasmUrl`, and understand browser VFS limits.
- **[Configure Toolchains, Offline Installs, and Security](docs/how-to/configure-toolchain-and-security.md)** — Pin per-project versions in `kirana.json`, use local `zig-out/bin` builds, deploy air-gapped installs, and understand Workspace Trust boundaries.

### Topic Guides (Architecture & Internals)

- **[Extension Architecture](docs/topics/extension-architecture.md)** — Desktop vs. Web entrypoints, `kirana-lsp` lifecycle, `ProcessExecution` tasks, DAP inline value masking, and serialized WASM execution.
- **[Pin-Mux Validation Engine](docs/topics/pinmux-validation-engine.md)** — How `boardMapValidator.js` collects pin assignments, detects conflicts and alternate-function mismatches, computes DIP/QFN layouts, and runs one-click auto-fixes.

### Reference

- **[Commands, Keybindings, and Menus](docs/reference/commands.md)** — Every Command Palette command ID, Desktop/Web parity, keyboard shortcut, toolbar button, and context menu item.
- **[Settings and JSON Schemas](docs/reference/settings.md)** — Every `kirana.*` setting, Workspace Trust restriction, environment variable (`KPKG_HOME`, `LOCALAPPDATA`, `XDG_DATA_HOME`), and bundled offline schema (`kirana.json`, `*.map.json`).
- **[Launch Configuration and Snippets](docs/reference/launch-and-snippets.md)** — All `type: "kirana"` `launch.json` attributes and built-in code snippets (`def`, `kriya`, `ಕ್ರಿಯೆ`, `class`, `suite`, `http`, `emb-main`, `emb-i2c`, `emb-buf`).

---

## Key Capabilities at a Glance

- **Trilingual Editing (`en` / `kn` / `knu`)**: TextMate grammar with Unicode word boundaries for Kannada combining vowel signs, `##` KDoc highlighting, f-string interpolation, and profile-aware snippets.
- **Multi-File `kirana-lsp` & Direct Runner**: Type-aware completions, go-to-definition, signature help, `Shift+Alt+F` native formatting (`kirana fmt`), and direct `ProcessExecution` runs immune to Python `.venv` shell hooks.
- **Visual DAP Debugger & Inline Values**: Native `kirana dap` integration with breakpoints, stepping, and zero-overhead inline variable previews while paused across English, Kanglish, and Kannada identifiers.
- **Visual Pin-Mux Board Map Editor (`*.map.json`)**: Interactive 4-sided QFN/LQFP and 2-sided DIP chip views, click-to-assign pin drawer, real-time conflict and alternate-function validation, one-click MMIO Auto-Fix, free-form no-catalog editing, and one-click embedded firmware builds.
- **Kirana Ecosystem Sidebar (`kpkg`)**: Activity Bar tree for global CLI tools, `kirana-embedded` board discovery, and project dependencies from registries, GitHub, Git, HTTPS archives, or local paths.
- **Workspace Trust & Verified Downloads**: `untrustedWorkspaces: "limited"` blocks untrusted repo binaries and workspace path overrides in Restricted Mode; managed downloads verify HTTPS, `SHA256SUMS`, and archive path safety before extraction.

---

## Ecosystem Links

- **KiranaLang Compiler & Docs**: [https://rvanveshana.github.io/kiranalang/](https://rvanveshana.github.io/kiranalang/)
- **KiranaLint Static Analyzer**: [https://rvanveshana.github.io/kiranalint/](https://rvanveshana.github.io/kiranalint/)
- **KiranaDoc Documentation Generator**: [https://rvanveshana.github.io/kiranadoc/](https://rvanveshana.github.io/kiranadoc/)
- **Kirana Embedded MCU SDK**: [https://rvanveshana.github.io/kirana-embedded/](https://rvanveshana.github.io/kirana-embedded/)

---

## Sponsors & Support

**KiranaLang for VS Code** is free, open-source software maintained independently by **Ravikirana Byadarahalli**. Sponsors receive visible logo, name, and link credit across our documentation sites, repository READMEs, and releases.

| Tier | Sponsors | How to Sponsor |
| :--- | :--- | :--- |
| **Founding & Platinum** | **[RV Anveshana](https://rvanveshana.com)** — *Open-Source Systems & AI Research* | [Contact RV Anveshana](https://rvanveshana.com/contact/) *(corporate sponsorship, invoices & priority support)* |
| **Gold & Community Backers** | *Your name or company logo here!* | [Support via Razorpay (UPI / Card)](https://razorpay.me/@ravikiranabyadarahalli) |

---

## Contributing

Bug fixes, grammar improvements, tests, and documentation updates are welcome. See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the local development and `npm test` workflow.

- **Author**: Ravikirana Byadarahalli
- **Sponsored by**: **[RV Anveshana](https://rvanveshana.com)**
- **License**: [MIT License](LICENSE)
