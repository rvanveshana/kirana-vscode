# How to Run KiranaLang in VS Code for the Web (`vscode.dev` / `github.dev`)

Run and type-check multi-file `.krn` repositories directly in your browser using the KiranaLang WebAssembly runtime with zero local installation.

---

## How VS Code for the Web Works

`package.json` declares a dedicated browser entrypoint (`"browser": "./src/webExtension.js"`). When you open any repository containing `.krn` files in **`vscode.dev`** or **`github.dev`** (including pressing `.` on a GitHub repository page) with the `rvanveshana.kiranalang` extension installed, VS Code loads `src/webExtension.js` inside the browser Web Extension Host.

Instead of spawning native `kirana` or `kirana-lsp` processes, the web extension fetches and instantiates KiranaLang's WebAssembly runtime (`kirana-playground.wasm`) directly in browser memory.

---

## Step 1: Open a `.krn` File and Check Diagnostics

1. Open a `.krn` file in `vscode.dev` or `github.dev`.
2. On open and on every edit (debounced by **300 ms** via `scheduleDocumentCheck()`), the web extension:
   - Synchronizes sibling `.krn` files from your workspace into the WASM Virtual File System (`kirana_vfs_clear` / `kirana_vfs_set`).
   - Runs `kirana_check()` on the active document.
   - Decodes JSON diagnostics (`line`, `column`, `endColumn`, `message`, `note`, `code`) and displays red squiggles in the editor and **Problems** panel.

You can also trigger an explicit check anytime via the inline **✓ Check** CodeLens or **`KiranaLang: Check Current File`**.

---

## Step 2: Run Code in the Browser Output Panel

Click **▶ Run in Browser (WASM)** in the CodeLens above line 1 (or press `Ctrl+Alt+R` / `Cmd+Alt+R`, or run **`KiranaLang: Run Current File`**):

1. The **KiranaLang (Web)** Output channel opens and clears previous output.
2. Output written by `kirana_js_write` streams directly into the Output panel as the program executes (falling back to the final WASM output buffer if no streaming chunks were emitted).
3. All WASM tasks are serialized through a FIFO promise queue (`enqueueWasmTask`) so concurrent edits and runs never corrupt shared linear memory.
4. If execution exits with a negative status code, the extension automatically re-runs `checkDocumentInternal()` to populate diagnostics.

---

## Step 3: Switch Language Profiles in the Browser

Run **`KiranaLang: Switch Language Profile (en / kn / knu)`** from the Command Palette or editor context menu to insert or update `# kirana: language=en|kn|knu`. UTF-8 BOMs and `#!` shebang lines are preserved, and a WASM re-check is scheduled automatically.

---

## Configure a Custom WebAssembly Runtime URL

By default, the web extension downloads the official runtime from:

```text
https://rvanveshana.github.io/kiranalang/kirana-playground.wasm
```

To test a self-hosted or pinned WASM build, configure `kirana.wasmUrl` in User Settings (note: `kirana.wasmUrl` is marked `restricted: true` in `package.json` for untrusted workspaces):

```json
{
  "kirana.wasmUrl": "https://cdn.example.com/kirana/kirana-playground.wasm"
}
```

Whenever `kirana.wasmUrl` changes—or when you run **`KiranaLang: Restart Language Server`**—the extension clears the cached WebAssembly module and linear memory so the next run or check fetches a fresh instance.

---

## Browser Limits and Desktop vs. Web Feature Parity

Because `src/webExtension.js` runs strictly inside browser WebAssembly memory without native child processes, the following limits apply:

| Constraint | Value | Behavior When Exceeded |
| :--- | :--- | :--- |
| Workspace VFS file count | Up to **32** `.krn` files (excluding `node_modules`) | Extra files are not synced into the VFS |
| Relative path length | **128 bytes** (UTF-8) | Skipped with a log entry in `KiranaLang (Web)` |
| File size | **256 KiB** (`262,144` bytes) | Skipped during VFS sync, check, or run with an Output channel notice |
| Edit check debounce | **300 ms** | Coalesces rapid typing per document URI |

### Feature Availability Matrix

| Capability | Desktop VS Code | VS Code for the Web (`vscode.dev` / `github.dev`) |
| :--- | :---: | :---: |
| Trilingual syntax highlighting & snippets (`en` / `kn` / `knu`) | Yes | Yes |
| Offline JSON schemas (`kirana.json`, `*.map.json`) | Yes | Yes |
| Run / Check `.krn` files & multi-file imports | Yes (native CLI) | Yes (WASM + VFS) |
| Language profile switcher (`en` / `kn` / `knu`) | Yes | Yes |
| Full multi-file `kirana-lsp` (hover, completion, go-to-def) | Yes | Diagnostics only (WASM) |
| Native DAP debugger & inline values | Yes | Desktop only |
| `kirana fmt`, KiranaLint, `kpkg`, Visual Pin-Mux Editor, AOT & embedded builds | Yes | Desktop only |

All 23 commands in `package.json` are registered in both entrypoints; invoking a Desktop-only command on Web displays a clear notice explaining that Desktop VS Code with the KiranaLang CLI is required.

> **Using GitHub Codespaces:** Inside a Codespace backed by a remote Linux container, VS Code runs the **Desktop** extension host (`src/extension.js`) inside the container—giving you the full native `kirana` CLI, `kirana-lsp`, DAP debugger, KiranaLint, and `kpkg` support.

---

## Troubleshooting

- **"Failed to fetch KiranaLang WASM":** Verify your browser can reach `kirana.wasmUrl` without CORS blocking or corporate proxy interception. Open the **KiranaLang (Web)** Output channel for the HTTP status code and URL.
- **Stale WASM state after an error:** Run **`KiranaLang: Restart Language Server`** to reset the WebAssembly instance and linear memory.

---

## Related Guides

- [Extension Architecture](../topics/extension-architecture.md)
- [Commands Reference](../reference/commands.md)
- [Settings Reference](../reference/settings.md)
