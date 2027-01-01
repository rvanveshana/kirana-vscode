# Visual Line-by-Line Debugging (DAP) & Testing

## 1. Visual Debugging (`F5`)

The extension connects VS Code's native **Run and Debug** panel directly to KiranaLang's built-in Debug Adapter Protocol server (`kirana dap`).

1. Open any `.krn` file and click in the left gutter to place red breakpoints.
2. Press **`F5`** (or click **🐞 Debug** in the inline CodeLens or editor toolbar).
3. Step cleanly through code with:
   - **Continue (`F5`)**
   - **Step Over (`F10`)**
   - **Step Into (`F11`)**
   - **Step Out (`Shift+F11`)**
4. Inspect **Locals**, **Globals**, and **Imported / Modules** scopes in the Variables pane — plus **live inline variable values** directly beside your source lines (supporting English, Kanglish, and Kannada Unicode identifiers!).

### Example `.vscode/launch.json`

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "kirana",
      "request": "launch",
      "name": "Debug Current KiranaLang File",
      "program": "${file}",
      "stopOnEntry": true,
      "args": []
    }
  ]
}
```

## 2. Running Test Suites (`kirana.testing`)

Any file using `TestSuite`, `kirana.testing`, or named `test_*.krn` automatically displays a **🧪 Run Tests** CodeLens action at the top of the file. Clicking it executes `kirana test <file.krn>` directly in a dedicated VS Code task terminal.
