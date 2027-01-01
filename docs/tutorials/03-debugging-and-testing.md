# Tutorial 3: Debugging and Testing

Configure `.vscode/launch.json`, set breakpoints, inspect live inline values across English and Kannada code, and run `kirana.testing` test suites inside VS Code.

---

## What You Will Build

In this tutorial you will:

1. Step through a `.krn` program line by line using KiranaLang's native DAP server (`kirana dap`).
2. Configure `.vscode/launch.json` with command-line arguments and a language profile override.
3. Write and execute a `kirana.testing` `TestSuite` using the inline **🧪 Run Tests** CodeLens and generate a test report with KiranaReport.

---

## Step 1: Create a Sample Program to Debug

Create `src/stats.krn`:

```kirana
# kirana: language=en
from kirana.sys import argv

public def running_total(values: list) -> int:
    total = 0
    for item in values:
        total = total + item
    return total

args = argv()
samples = [10, 25, 40, 15]
result = running_total(samples)
print(f"Args: {len(args)} | Total: {result}")
```

---

## Step 2: Launch a Zero-Config Debug Session (`F5`)

You do not need a `launch.json` file to start debugging:

1. Open `src/stats.krn` and click the left gutter beside `total = total + item` to place a red breakpoint.
2. Start the debugger in any of three ways:
   - Press **`F5`** (VS Code uses the extension's `DebugConfigurationProvider` to inject a default launch config with `"program": "${file}"` and `"stopOnEntry": true`).
   - Click **🐞 Debug** in the inline CodeLens above line 1.
   - Run **`KiranaLang: Debug Current File`** from the Command Palette or the editor title bar.

If `src/stats.krn` has unsaved changes, the extension saves it automatically before starting `kirana dap`.

While paused:
- **Continue (`F5`)** resumes until the next breakpoint.
- **Step Over (`F10`)** advances one line in the current frame.
- **Step Into (`F11`)** enters `running_total(samples)`.
- **Step Out (`Shift+F11`)** finishes the current function and returns to the caller.

---

## Step 3: Inspect Variables and Live Inline Values

The extension sets `"debug.inlineValues": "on"` by default for `[kirana]` editors via `configurationDefaults` in `package.json`.

While paused on `total = total + item`:
- Open the **Run and Debug** sidebar to inspect **Variables** (Locals / Modules) and **Call Stack**.
- Look directly to the right of each executed line in the editor: `KiranaInlineValuesProvider` renders live values for `values`, `total`, and `item`.
- Inline values execute **only while paused** (zero runtime overhead while running) and scan only up to `context.stoppedLocation`, so lines not yet executed are never evaluated early.
- The scanner tracks triple-quoted multiline strings (`"""` and `'''`) from line 0, ignores comments, keywords, type annotations (`values: list`), and direct function call targets (`len(...)`), and works equally well with English (`en`), Kanglish (`kn`), and Kannada Unicode (`knu`) identifiers and visibility modifiers (`public`, `saarva`, `ಸಾರ್ವ`).

---

## Step 4: Customize `.vscode/launch.json`

When you want to pass CLI arguments (`kirana.sys.argv()`), disable pausing on line 1, or launch a fixed entry file regardless of which tab is open, create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "kirana",
      "request": "launch",
      "name": "Debug Stats with Args",
      "program": "${workspaceFolder}/src/stats.krn",
      "stopOnEntry": false,
      "args": ["--verbose", "batch-1"],
      "lang": "en"
    },
    {
      "type": "kirana",
      "request": "launch",
      "name": "Debug Current KiranaLang File",
      "program": "${file}",
      "stopOnEntry": true
    }
  ]
}
```

Every supported `launch.json` attribute (`program`, `stopOnEntry`, `args`, `lang`) is documented in [Launch Configuration and Snippets Reference](../reference/launch-and-snippets.md).

---

## Step 5: Write and Run a `kirana.testing` Suite

Create `tests/test_stats.krn`. You can type `suite` and press `Tab` to expand the built-in `TestSuite` snippet, then fill in assertions:

```kirana
# kirana: language=en
from kirana.testing import TestSuite, assert_eq
from stats import running_total

suite = TestSuite("Stats")

def test_running_total_basic():
    assert_eq(running_total([10, 25, 40, 15]), 90)

def test_running_total_empty():
    assert_eq(running_total([]), 0)

suite.test("sums positive integers", test_running_total_basic)
suite.test("returns zero for empty list", test_running_total_empty)
suite.finish()
```

Notice that an extra **🧪 Run Tests** CodeLens automatically appears at the top of `tests/test_stats.krn`. The extension displays **🧪 Run Tests** whenever a `.krn` file:
- Contains `TestSuite` or `kirana.testing`, or
- Has a filename starting with `test_`.

Click **🧪 Run Tests** (or run **`KiranaLang: Run Test File`** from the Command Palette or editor title bar). VS Code runs `kirana test tests/test_stats.krn` directly via `ProcessExecution` from your project root (the nearest ancestor containing `kirana.json`).

---

## Step 6: Generate an HTML / JUnit Test Report (Optional)

If your test workflow produces `.kirana/artifacts/results.json`, run **`KiranaLang: Generate Test Report (KiranaReport)`** from the Command Palette:

- If `kiranareport` is already installed (next to `kirana`, in `<KPKG_HOME>/bin`, or on `PATH`), VS Code runs `kiranareport .kirana/artifacts/results.json` in a dedicated task terminal.
- If `kiranareport` is missing, VS Code prompts to install it globally via `kpkg` (`kpkg add -g kiranareport`) and then runs the report task automatically.

---

## Next Steps

- Enable live KEP-001/002 static checks on save in [Use Live KiranaLint](../how-to/use-live-kiranalint.md).
- Review all `launch.json` attributes and snippets in [Launch Configuration and Snippets Reference](../reference/launch-and-snippets.md).
- Explore how the debugger and inline values provider are wired in [Extension Architecture](../topics/extension-architecture.md).
- Return to the [Documentation Home](../README.md).
