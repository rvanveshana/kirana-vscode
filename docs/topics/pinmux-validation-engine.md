# Pin-Mux Validation Engine

How `src/boardMapValidator.js`, `src/boardMapEditor.js`, and `src/boardMapWebview.js` validate `board.map.json` files, detect pin conflicts and alternate-function errors, compute chip layouts, and apply auto-fixes.

---

## End-to-End Bidirectional Sync Loop

The Visual Pin-Mux Custom Editor never maintains a separate out-of-sync copy of your board configuration. The underlying `TextDocument` is always the single source of truth:

```mermaid
flowchart LR
  UI["Webview UI (SVG Chip + Tabbed Inspector)"] -- "postMessage({ type: 'mutate', action })" --> ED["KiranaBoardMapEditorProvider"]
  ED -- "applyMutation(curMap, catalog, action)" --> RED["Pure Reducer (boardMapValidator.js)"]
  RED --> EDIT["WorkspaceEdit -> TextDocument (formatted JSON)"]
  EDIT -- "onDidChangeTextDocument" --> VAL["validateBoardMap + computeChipLayout"]
  VAL -- "postMessage({ type: 'sync', payload })" --> UI
```

Because every click passes through `vscode.WorkspaceEdit`, native VS Code undo (`Ctrl+Z`), redo (`Ctrl+Y`), dirty indicators, and side-by-side Raw JSON split editing stay synchronized automatically.

---

## Catalog Loading and Free-Form Fallback

`loadCatalogForMap(mapFilePath, mapObj)` in `src/boardMapEditor.js` searches two locations in order:

1. Explicit relative path in `mapObj.catalog` (resolved against `path.dirname(mapFilePath)`).
2. Sibling `board.catalog.json` in the same directory as `mapFilePath`.

If neither exists (or JSON parsing fails), `loadCatalogForMap()` returns `null`. The validator emits a single non-blocking `CAT-MISSING` info diagnostic, and the webview hides the SVG chip pane so the inspector expands to 100% width while all schema and conflict checks remain active.

---

## Pin Assignment Collection & Conflict Detection

`collectPinAssignments(mapObj)` flattens every active physical pin reference across 11 sections of `board.map.json`:

| Section | Fields Inspected | Owner Label Format | Role |
| :--- | :--- | :--- | :--- |
| `pins` | `pin` | `Pin.<name>` | `gpio` |
| `uarts` | `tx_pin`, `rx_pin` | `Uart.<name>.tx`, `Uart.<name>.rx` | `uart_tx`, `uart_rx` |
| `i2cs` | `sda_pin`, `scl_pin` | `I2c.<name>.sda`, `I2c.<name>.scl` | `i2c_sda`, `i2c_scl` |
| `spis` | `sck_pin`, `mosi_pin`, `miso_pin`, `cs_pin` | `Spi.<name>.sck`, `.mosi`, `.miso`, `.cs` | `spi_sck`, `spi_mosi`, `spi_miso`, `spi_cs` |
| `pwms` | `pin` | `Pwm.<name>` | `pwm` |
| `adcs` | `pin` | `Adc.<name>` | `adc` |
| `dacs` | `pin` | `Dac.<name>` | `dac` |
| `cans` | `tx_pin`, `rx_pin` | `Can.<name>.tx`, `Can.<name>.rx` | `can_tx`, `can_rx` |
| `timers` | `pin` | `Timer.<name>` | `pwm` |
| `interrupts` | `pin` | `IRQ.<name>` | `gpio` |
| `usb` *(only if `enabled: true`)* | `dp_pin`, `dm_pin` | `USB.D+`, `USB.D-` | `usb_dp`, `usb_dm` |

Each pin string is trimmed and uppercased into a canonical `key` (`pa5` and `PA5` map to `PA5`). `detectPinConflicts(mapObj)` groups assignments by `key` and flags any key claimed by more than one owner (`PIN-CONFLICT`), regardless of whether a catalog is loaded.

---

## Alternate-Function Role Matching

When a `board.catalog.json` is present, `pinSupportsRole(catalogPin, role)` checks `catalogPin.functions` against silicon-agnostic regular expressions (`ROLE_MATCHERS`) covering STM32, RP2040, ESP32, nRF52, SAMD21, and RISC-V naming conventions:

| Role | Matching `functions[]` Pattern |
| :--- | :--- |
| `gpio` | Always allowed |
| `uart_tx` / `uart_rx` | `UART*`, `USART*`, `SERCOM*` `_TX`/`-TX` or `_RX`/`-RX`, or bare `UART` |
| `i2c_sda` / `i2c_scl` | `I2C*`, `TWI*`, `SERCOM*` `_SDA`/`-SDA` or `_SCL`/`-SCL`, or bare `I2C` |
| `spi_sck` | `SPI*`, `SERCOM*` `_SCK`/`_CLK`, or bare `SPI` |
| `spi_mosi` / `spi_miso` | `SPI*`, `SERCOM*` `_MOSI`/`_TX` or `_MISO`/`_RX`, or bare `SPI` |
| `spi_cs` | `SPI*`, `SERCOM*` `_CS`/`_CSN`/`_NSS`, or bare `SPI`/`GPIO` |
| `pwm` | `PWM*`, `TIM*`, `TCC*` |
| `adc` | `ADC*`, `AIN*` |
| `dac` | `DAC*` |
| `can_tx` / `can_rx` | `CAN*`, `FDCAN*`, `TWAI*` `_TX` or `_RX`, or bare `CAN` |
| `usb_dp` / `usb_dm` | `USB_DP`/`USB_D+` or `USB_DM`/`USB_D-` |

When a pin fails `pinSupportsRole()`, `validateBoardMap()` calls `getCompatiblePins(catalogObj, role)` and embeds up to 6 valid physical pin names directly into the `CAT-AF` error message. The same partitioning drives the webview's `<optgroup label="Compatible">` dropdown ordering.

---

## Complete Diagnostic Code Reference

`validateBoardMap(mapObj, catalogObj)` returns `{ diagnostics, errorCount, warningCount, infoCount, fixableCount, usageByPin }`. Every code emitted by the validator:

| Code | Severity | Requires Catalog | Fixable | Trigger Condition |
| :--- | :--- | :---: | :---: | :--- |
| `MAP-001` | `error` | No | No | Root JSON value is null or not an object |
| `MAP-002` | `error` | No | No | `schema_version` is missing or not `1` |
| `MAP-003` | `error` | No | No | `target` Zig triple is missing or empty |
| `PIN-001` | `error` | No | No | `pins.<name>.mode` is neither `"mmio"` nor `"c_hal"` |
| `PIN-002` | `error` | No | No | `pins.<name>.bit` is not an integer in `0..31` |
| `PIN-003` | `error` | No | No | MMIO pin `base` fails `parseAddrValue()` (non-negative int or decimal/hex string) |
| `PIN-004` | `error` | No | No | `c_hal` pin specifies neither `hal_write_fn` nor `hal_read_fn` |
| `EXT-001` | `error` | No | No | `extern_symbols` entry missing `"name"` |
| `EXT-002` | `warning` | No | No | Duplicate `extern_symbols` name |
| `EXT-003` | `error` | No | No | `extern_symbols` parameter type not in `SIZED_TYPES` (`void`, `bool`, `u8`, `u16`, `u32`, `i32`, `i64`, `f32`, `f64`, `usize`) |
| `EXT-004` | `error` | No | No | `extern_symbols` return type not in `SIZED_TYPES` |
| `PIN-CONFLICT` | `error` | No | No | Two or more peripherals claim the same physical pin (case-insensitive) |
| `CAT-MISSING` | `info` | No | No | No `board.catalog.json` linked (free-form editing active) |
| `CAT-MEM` | `error` | Yes | No | `memory.flash_kb` or `memory.ram_kb` exceeds catalog limits |
| `CAT-CLK` | `warning` | Yes | No | `clock.sysclk_hz` exceeds catalog `max_clock_hz` |
| `CAT-PIN` | `error` | Yes | No | Assigned physical pin does not exist in `catalogObj.pins` |
| `CAT-AF` | `error` | Yes | No | Assigned pin does not support its peripheral role (lists up to 6 valid pins) |
| `CAT-REG` | `warning` | Yes | **Yes** | MMIO GPIO `base` address differs from catalog `base` |
| `CAT-BIT` | `warning` | Yes | **Yes** | MMIO GPIO `bit` differs from catalog `bit` |

---

## Pure Mutation Reducer & One-Click Auto-Fix

`applyMutation(mapObj, catalogObj, action)` deep-clones `mapObj` and applies one of 11 action kinds without mutating inputs:

- **Field updates:** `setField` (dot-path updates such as `rtos.mode`, `memory.flash_kb`, `catalog`).
- **GPIO CRUD:** `addPin`, `updatePin` (changing `pin` in `mmio` mode auto-fills `base` and `bit` from the catalog), `deletePin`.
- **Peripheral CRUD:** `addPeripheral` (populates sensible defaults for `uarts`, `i2cs`, `spis`, `pwms`, `adcs`, `cans`, `timers`, `dacs`), `updatePeripheral`, `deletePeripheral`.
- **Extern C-ABI CRUD:** `addExtern` (filters types against `SIZED_TYPES`), `deleteExtern`.
- **Chip click quick-assign:** `assignCatalogPin` maps a clicked chip pin to GPIO, UART (`CONSOLE`), I2C (`SENSOR_BUS`), SPI (`FLASH_SPI`), PWM, or ADC, or clears all references on `unassign`.
- **Auto-fix:** `autoFixPinRegs` iterates all MMIO entries under `pins` and restores `base` and `bit` from matching catalog entries, clearing `CAT-REG` and `CAT-BIT` diagnostics in one edit.

---

## Chip Layout Algorithm & Webview Security

`computeChipLayout(catalogObj)` places every pin from `catalogObj.pins` with zero dropped pins:
- **2-sided `'dip'` layout:** Selected when `package` contains `DIP`, `TSSOP`, or `SOIC`, or `pins.length <= 16`. Splits pins across `left` (`ceil(n / 2)`) and `right` (remainder).
- **4-sided `'qfn'` layout:** Splits pins across `left`, `bottom`, `right`, and `top` (`ceil(n / 4)` per side).

To keep untrusted `*.map.json` files safe to open visually, `renderBoardMapHtml()` enforces:
- Strict CSP: `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-<16-byte-hex>'`.
- HTML entity escaping (`escapeHtml()`) on titles and labels.
- `<` escaping (`\u003c`) in the embedded JSON bootstrap payload so `</script>` sequences inside board names or strings cannot break out of the script tag.

---

## Related Guides

- [Tutorial 2: Visual Pin-Mux Walkthrough](../tutorials/02-visual-pinmux-walkthrough.md)
- [Extension Architecture](../topics/extension-architecture.md)
- [Commands Reference](../reference/commands.md)
