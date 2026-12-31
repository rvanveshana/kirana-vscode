# Contributing to KiranaLang for VS Code (`kirana-vscode`)

Thank you for your interest in contributing to **kirana-vscode** and the **KiranaLang** ecosystem! Bug fixes, grammar improvements, security hardening, test cases, and documentation updates are all warmly welcomed.

## Ways You Can Contribute

- **Extension Features & Fixes**: Improve LSP integration, DAP inline values, toolchain management, KiranaLint diagnostics, or VS Code for the Web support.
- **Grammar & Snippets**: Refine `syntaxes/kirana.tmLanguage.json`, `language-configuration.json`, or `snippets/kirana.json` across `en`, `kn`, and `knu` profiles.
- **Tests**: Add unit tests in `test/extension.test.js` using Node's built-in `node:test` runner (zero extra devDependencies required).
- **Documentation**: Clarify guides, settings, troubleshooting notes, or examples in `README.md`.

## Local Development Workflow

1. **Fork & Clone** the repository and create a descriptive branch (`feat/...`, `fix/...`, `docs/...`):
   ```bash
   git clone https://github.com/rvanveshana/kirana-vscode.git
   cd kirana-vscode
   npm install
   ```
2. **Run Locally in VS Code**:
   - Open the repository in VS Code and press **F5** to launch an Extension Development Host window.
   - Open any `.krn` file to test syntax highlighting, CodeLens, LSP, formatting, debugging, and KiranaLint integration.
3. **Verify Before Opening a Pull Request**:
   ```bash
   # Syntax-check all source modules
   node --check src/extension.js
   node --check src/webExtension.js
   node --check src/toolchain.js
   node --check src/debugger.js
   node --check src/linter.js

   # Run the unit test suite
   npm test

   # Optional: test VSIX packaging locally
   npx @vscode/vsce package
   ```
4. **Open a Pull Request** with a clear summary of what changed, why, and how it was verified.

---

- **Author**: Ravikirana Byadarahalli
- **Sponsored by**: **[RV Anveshana](https://rvanveshana.com)** ([https://rvanveshana.com](https://rvanveshana.com))
- **License**: All contributions are licensed under the [MIT License](LICENSE).
