# How to Configure Trilingual Editing (`en`, `kn`, `knu`)

Switch between English, Kanglish, and Kannada Unicode profiles in `.krn` files while keeping UTF-8 BOMs, shebangs, syntax highlighting, snippets, and LSP aligned.

---

## Language Profiles and File Pragmas

Every `.krn` file declares its source profile via a top-of-file pragma comment (defaulting to `en` when omitted):

| Profile | Language | Pragma | Function Example |
| :--- | :--- | :--- | :--- |
| `en` | English *(default)* | `# kirana: language=en` | `public def greet(name: str) -> str: return f"Hello, {name}"` |
| `kn` | Kanglish *(Romanized Kannada)* | `# kirana: language=kn` | `saarva kriya namaskara(hesaru: padya) -> padya: kodu f"Namaskara, {hesaru}"` |
| `knu` | Kannada Unicode (`ಕನ್ನಡ`) | `# kirana: language=knu` | `ಸಾರ್ವ ಕ್ರಿಯೆ ನಮಸ್ಕಾರ(ಹೆಸರು: ಪಠ್ಯ) -> ಪಠ್ಯ: ಕೊಡು f"ನಮಸ್ಕಾರ, {ಹೆಸರು}"` |

You can also set a default profile for a project in `kirana.json`:

```json
{
  "name": "kannada-cli",
  "language": "knu",
  "entry": "src/main.krn"
}
```

---

## Switch a File's Profile Without Breaking BOMs or Shebangs

1. Open any `.krn` file.
2. Click **`$(globe) Kirana: en (English)`** in the bottom-right status bar, or right-click in the editor → **`KiranaLang: Switch Language Profile (en / kn / knu)`** (also available in the Command Palette).
3. Choose `en`, `kn`, or `knu`.

The profile switcher (`planProfileSwitch()` in `src/extension.js` and the matching handler in `src/webExtension.js`) handles edge cases automatically:

- **UTF-8 BOM (`\uFEFF`) on line 0:** Replaces or inserts the pragma after the BOM so encoding stays intact.
- **Executable shebang (`#!/usr/bin/env kirana`) on line 0:** Keeps the shebang on line 0 and inserts or updates `# kirana: language=...` on line 1.
- **Single-line shebang file:** Appends `\n# kirana: language=<profile>` cleanly.
- **Web VS Code:** Schedules a debounced WebAssembly re-check immediately after updating the pragma.

---

## Use Trilingual Snippets and Auto-Indentation

The extension's `language-configuration.json` and `snippets/kirana.json` work across all three profiles:

- **Function snippets:** Type `def` (`en`), `kriya` (`kn`), or `ಕ್ರಿಯೆ` (`knu`) and press `Tab` to insert a typed function skeleton.
- **Auto-indentation on `:`:** Pressing `Enter` after `def`, `class`, `if`, `kriya`, `roopa`, `adre`, `ಕ್ರಿಯೆ`, `ರೂಪ`, `ಆದರೆ` (with optional visibility modifiers `public`/`saarva`/`ಸಾರ್ವ`, etc.) indents automatically; typing `elif`/`else`/`inadre`/`illa`/`ಇಲ್ಲದಿದ್ದರೆ`/`ಇಲ್ಲ` outdents automatically.
- **Unicode-aware word selection:** `wordPattern` includes the full Kannada Unicode block (`\u0C80-\u0CFF`), so double-clicking a Kannada identifier selects the entire word including combining vowel signs.

---

## How Grammar Word Boundaries Prevent False Highlights

In `syntaxes/kirana.tmLanguage.json`, Kannada (`knu`) keywords, visibility modifiers (`ಸಾರ್ವ`, `ಸ್ವಂತ`, `ವಂಶ`, `ಒಳಗೆ`), types (`ಸಂಖ್ಯೆ`, `ದಶಾಂಶ`, `ತರ್ಕ`, `ಪಠ್ಯ`, `ಪಟ್ಟಿ`, `ಗುಂಪು`), booleans (`ಸರಿ`, `ಸುಳ್ಳು`, `ಶೂನ್ಯ`), and builtins (`ಮುದ್ರಿಸು`, `ವಿಧ`, `ಮಲಗು`, `ಶ್ರೇಣಿ`) use Unicode lookarounds (`(?<![\p{L}\p{N}_\u0C80-\u0CFF])...(?![\p{L}\p{N}_\u0C80-\u0CFF])`).

As a result:
- Standalone keywords like `ಆದರೆ`, `ಇಲ್ಲದಿದ್ದರೆ`, `ಸರಿ`, and `ಸಾರ್ವ` highlight accurately.
- Longer Kannada identifiers containing those substrings—such as `ಇಲ್ಲವೇ`, `ಮಲ್ಲಿಗೆ`, `ಸರಿಯಾಗಿ`, or `ಸಾರ್ವಜನಿಕ`—never get partially highlighted as keywords.
- `##` KDoc comments match before regular `#` comments (`comment.line.documentation.kirana`), and f-string interpolations `{...}` highlight nested strings, keywords, types, and operators.

---

## Verify Multi-File LSP Intelligence Across Profiles

On Desktop VS Code, `kirana-lsp` runs over stdio for all `file`-scheme `.krn` documents and provides:
- Type-aware member completions (hiding `_private` members outside their owning class).
- Embedded type and hardware handle completions/hover (`u8`..`usize`, `void`, `array`, `Pin`, `Uart`, `I2c`, `Spi`, `Pwm`, `Adc`, `Delay`).
- Go-to-Definition (`F12`), Find References (`Shift+F12`), Signature Help, and Hover documentation.

If completions or hover stop responding after changing `kirana.lspPath` or installing a new compiler version, run **`KiranaLang: Restart Language Server`** from the Command Palette and check the **KiranaLang** Output channel for startup messages.

---

## Troubleshooting

- **Status bar does not show the profile indicator:** Ensure the active tab's language mode is `KiranaLang` (`kirana`). Files with a `.krn` extension or a first line matching `^#\s*kirana\s*:\s*language\s*=` are detected automatically.
- **Kannada characters render as boxes:** Select a monospace font in VS Code (`editor.fontFamily`) with Kannada glyphs or rely on system font fallback (for example Noto Sans Kannada alongside your primary coding font).

---

## Related Guides

- [Tutorial 1: Setup and First Run](../tutorials/01-setup-and-first-run.md)
- [Launch Configuration and Snippets Reference](../reference/launch-and-snippets.md)
- [Run in VS Code for the Web and WASM](../how-to/run-in-vscode-web-and-wasm.md)
