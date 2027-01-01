# Trilingual Profiles, LSP Intelligence & Live KiranaLint

## 1. Trilingual Syntax Profiles (`en` / `kn` / `knu`)

KiranaLang supports three interchangeable source profiles inside `.krn` files:

| Profile | Language | Line-1 Pragma | Example |
| :--- | :--- | :--- | :--- |
| `en` *(default)* | English | `# kirana: language=en` | `def greet(name: str): print(name)` |
| `kn` | Kanglish (Romanized Kannada) | `# kirana: language=kn` | `kriya namaskara(hesaru: padya): mudrisu(hesaru)` |
| `knu` | Kannada Unicode | `# kirana: language=knu` | `ಕ್ರಿಯೆ ನಮಸ್ಕಾರ(ಹೆಸರು: ಪಠ್ಯ): ಮುದ್ರಿಸು(ಹೆಸರು)` |

Click the **profile indicator** in the bottom-right status bar (or run **`KiranaLang: Switch Language Profile`**) to insert or update the pragma while preserving UTF-8 BOMs and `#!/usr/bin/env kirana` shebang lines.

## 2. Syntax Highlighting (Desktop & Embedded)

`syntaxes/kirana.tmLanguage.json` highlights:
- Trilingual keywords, visibility modifiers (`public`, `private`, `ಸಾರ್ವ`, `ಸ್ವಂತ`), `##` KDoc comments, f-string interpolation, raw strings, triple-quoted strings, and hex/binary/octal/scientific numbers.
- **Embedded zero-GC types & handles:** `u8`, `u16`, `u32`, `i32`, `i64`, `f32`, `f64`, `usize`, `void`, `array`, `buffer`, `Pin`, `Uart`, `I2c`, `Spi`, `Pwm`, `Adc`, `Delay`.

## 3. Multi-File LSP Intelligence (`kirana-lsp`)

Powered by the bundled `kirana-lsp` server over stdio:
- **Type-aware dot completions**: Typing `acc.` on a class instance suggests only `acc`'s public methods and fields (hiding `_private` members outside the class).
- **Embedded symbol awareness**: Recognizes `Pin`, `Uart`, `I2c`, `Spi`, `Pwm`, `Adc`, `Delay`, and sized primitive types with inline hover documentation and zero false-positive desktop errors.
- **Go-to-Definition (`F12`), Find References (`Shift+F12`), Hover Docs, Signature Help (`(`), and Document Symbols**.
- **Built-in shadowing warnings (`KIRANA-W001`)**.

## 4. Live `KiranaLint` Diagnostics (KEP-001 & KEP-002)

When [`kiranalint`](https://rvanveshana.github.io/kiranalint/latest/) is installed on `PATH` (or configured via `kirana.lint.executablePath`), the extension runs it automatically on open and save and displays style/correctness/KDoc diagnostics directly in VS Code's **Problems** panel:

```json
{
  "kirana.lint.enabled": true,
  "kirana.lint.executablePath": "",
  "kirana.lint.requireKdoc": true
}
```
