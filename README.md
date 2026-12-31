# KiranaLang for Visual Studio Code

[![Version](https://img.shields.io/badge/version-0.6.0-14b8a6.svg)](https://github.com/rvanveshana/kirana-vscode/releases)
[![Docs](https://img.shields.io/badge/docs-KiranaLang-0ea5e9.svg)](https://rvanveshana.github.io/kiranalang/tooling/vscode-extension/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Sponsor: RV Anveshana](https://img.shields.io/badge/sponsor-RV%20Anveshana-8b5cf6.svg)](https://rvanveshana.com)

Official Visual Studio Code extension for **[KiranaLang](https://rvanveshana.github.io/kiranalang/)** — bringing first-class IDE intelligence, debugging, formatting, and live static linting to Desktop VS Code and VS Code for the Web.

---

## Features

- **Trilingual Syntax Highlighting & Autocomplete**: Full support for English (`en`), Kannada (`kn`), and Kanglish (`knu`) profiles with profile-isolated completions.
- **Multi-File Language Server (LSP)**: Hover types, go-to-definition, signature help, and workspace diagnostics powered by `kirana-lsp`.
- **Live KiranaLint Diagnostics**: Runs [`kiranalint`](https://github.com/rvanveshana/kiranalint) automatically on open/save for KEP-001 style and KEP-002 `##` KDoc compliance (`Kirana: Lint Current File`, `Kirana: Lint Workspace`).
- **Native DAP Debugger**: Breakpoints, call stack, separated Locals/Modules variable scopes, and inline variable values.
- **CodeLens Run, Test & Debug**: One-click execution via direct `ProcessExecution` (no Python venv conflicts) plus `kirana test` discovery.
- **Native Formatter & Snippets**: Format `.krn` files via `kirana fmt` with full compound-operator and indentation support.
- **VS Code for the Web**: Powered by the KiranaLang WebAssembly runtime.

---

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `kirana.lint.enable` | `true` | Enable live `kiranalint` diagnostics on open and save |
| `kirana.lint.executablePath` | `kiranalint` | Path to the `kiranalint` binary |
| `kirana.lint.checkKdoc` | `false` | Warn on public classes/functions missing KEP-002 `##` KDoc |
| `kirana.lint.maxLineLength` | `0` | Override `kiranalint.json` line-length threshold (`0` uses config) |

---

## Documentation & Ecosystem

- **Extension Guide**: https://rvanveshana.github.io/kiranalang/tooling/vscode-extension/
- **KiranaLang Compiler & Docs**: https://rvanveshana.github.io/kiranalang/
- **KiranaLint Static Analyzer**: https://rvanveshana.github.io/kiranalint/
- **KiranaDoc Documentation Generator**: https://rvanveshana.github.io/kiranadoc/

---

## Author & Sponsor

- **Author**: Ravikirana Byadarahalli
- **Sponsored by**: **[RV Anveshana](https://rvanveshana.com)** — [https://rvanveshana.com](https://rvanveshana.com)

Licensed under the [MIT License](LICENSE).
---

## Sponsors & Support

**Kirana VS Code** is free, open-source software maintained independently by **Ravikirana Byadarahalli**. Sponsors receive visible logo, name, and link credit across our documentation sites, repository READMEs, and releases.

| Tier | Sponsors | How to Sponsor |
| :--- | :--- | :--- |
| **Founding & Platinum** | **[RV Anveshana](https://rvanveshana.com)** — *Open-Source Systems & AI Research* | [Contact RV Anveshana](https://rvanveshana.com/contact/) *(corporate sponsorship, invoices & priority support)* |
| **Gold & Community Backers** | *Your name or company logo here!* | [Support via Razorpay (UPI / Card)](https://razorpay.me/@ravikiranabyadarahalli) |

## Contributing

Contributions of every kind — bug fixes, new features, tests, benchmarks, documentation improvements, and examples — are warmly welcomed! See **[CONTRIBUTING.md](CONTRIBUTING.md)** to get started, or support the project for free by starring the repository and sharing your feedback.