# Launch Configuration and Snippets Reference

Complete reference for `.vscode/launch.json` DAP attributes (`type: "kirana"`) and all built-in code snippets in `snippets/kirana.json`.

---

## DAP Launch Configuration (`type: "kirana"`)

Declared in `package.json` under `contributes.debuggers` and backed by `kirana dap` via `src/debugger.js`.

### Launch Attributes (`request: "launch"`)

| Attribute | Type | Required | Default | Allowed Values / Description |
| :--- | :--- | :---: | :--- | :--- |
| `type` | `string` | Yes | `"kirana"` | Must be `"kirana"`. |
| `request` | `string` | Yes | `"launch"` | Must be `"launch"`. |
| `name` | `string` | Yes | — | Display label in the Run and Debug dropdown. |
| `program` | `string` | **Yes** | `"${file}"` | Path to the `.krn` file to debug (supports VS Code variables such as `${file}` and `${workspaceFolder}`). |
| `stopOnEntry` | `boolean` | No | `true` | Pause automatically on the first executable line when the session starts. |
| `args` | `string[]` | No | `[]` | Command-line arguments forwarded to `kirana.sys.argv()`. |
| `lang` | `string` | No | *(auto)* | Optional language profile override: `"en"`, `"kn"`, or `"knu"`. |

### Default Initial Configuration

When you click **create a launch.json file** and pick **KiranaLang** (or press `F5` with no `launch.json` present), VS Code uses:

```json
{
  "version": "0.2.0",
  "configurations": [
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

### Multi-Profile Example with CLI Arguments

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "kirana",
      "request": "launch",
      "name": "Debug CLI Entry (English)",
      "program": "${workspaceFolder}/src/main.krn",
      "stopOnEntry": false,
      "args": ["--mode", "verify", "input.txt"],
      "lang": "en"
    },
    {
      "type": "kirana",
      "request": "launch",
      "name": "Debug Kannada Script (knu)",
      "program": "${workspaceFolder}/src/lekka.krn",
      "stopOnEntry": true,
      "lang": "knu"
    }
  ]
}
```

---

## Built-In Code Snippets (`snippets/kirana.json`)

All nine snippets available in `.krn` files (type the prefix and press `Tab` to jump through tabstops):

### General & Trilingual Snippets

| Prefix | Name | Description |
| :--- | :--- | :--- |
| `def` | Function Definition | Typed English function with return annotation |
| `kriya` | Kanglish Function | Typed Kanglish (`kn`) function (`kriya ... -> sankhye: kodu ...`) |
| `ಕ್ರಿಯೆ` | Kannada Function | Typed Kannada Unicode (`knu`) function (`ಕ್ರಿಯೆ ... -> ಸಂಖ್ಯೆ: ಕೊಡು ...`) |
| `class` | Class Definition | Class skeleton with `__init__` and `__str__` |
| `suite` | Test Suite | `kirana.testing` `TestSuite` with `assert_eq` and `suite.finish()` |
| `http` | HTTP JSON Handler | `kirana.http` JSON response handler using `req_method()`, `req_path()`, and `respond_json()` |

### Embedded Firmware (`--embedded`) Snippets

| Prefix | Name | Description |
| :--- | :--- | :--- |
| `emb-main` | Embedded Firmware Entry | Bare-metal superloop using `Pin("LED")`, `Uart("CONSOLE")`, and `Delay.ms(250)` |
| `emb-i2c` | Embedded I2C Sensor Function | `u8`-typed `I2c("SENSOR_BUS").read_reg(addr, reg)` helper |
| `emb-buf` | Embedded Fixed Stack Array | Zero-heap stack-allocated fixed array (`ring: array[u8, 8] = [...]`) |

---

## Snippet Expansions

### `suite`

```kirana
from kirana.testing import TestSuite, assert_eq

suite = TestSuite("MySuite")

def test_example():
    assert_eq(1 + 1, 2)

suite.test("works as expected", test_example)
suite.finish()
```

### `http`

```kirana
from kirana.http import req_method, req_path, respond_json

respond_json(200, {
    "method": req_method(),
    "path": req_path()
})
```

### `emb-main`, `emb-i2c`, and `emb-buf`

```kirana
# kirana: language=en
## Bare-metal KiranaLang firmware (--embedded).

led = Pin("LED")
uart = Uart("CONSOLE")
led.output()
uart.write_str("Kirana Embedded Ready\r\n")

ring: array[u8, 8] = [0, 0, 0, 0, 0, 0, 0, 0]

def read_sensor(addr: u8, reg: u8) -> u8:
    bus = I2c("SENSOR_BUS")
    return bus.read_reg(addr, reg)

while true:
    led.toggle()
    Delay.ms(250)
```

---

## Related Guides

- [Tutorial 3: Debugging and Testing](../tutorials/03-debugging-and-testing.md)
- [Configure Trilingual Editing](../how-to/configure-trilingual-editing.md)
- [Commands, Keybindings, and Menus Reference](../reference/commands.md)
