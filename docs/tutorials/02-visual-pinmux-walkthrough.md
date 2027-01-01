# Tutorial 2: Visual Pin-Mux Walkthrough

Configure microcontroller pins, UART/I2C/SPI buses, RTOS/radio options, resolve pin conflicts with Auto-Fix, and compile embedded firmware from `board.map.json`.

---

## Prerequisites

- Desktop VS Code with `rvanveshana.kiranalang` installed and a trusted workspace.
- Either a local `board.map.json` (plus optional sibling `board.catalog.json`) or the `kirana-embedded` SDK installed via the Ecosystem sidebar (see [Manage Packages with the Sidebar](../how-to/manage-packages-with-sidebar.md)).

> **Zero-byte unused rule:** Every pin, bus, or radio declared in `board.map.json` that your `.krn` code does not reference compiles to **0 bytes** in the resulting `.bin`, `.hex`, `.elf`, `.a`, or `.o` artifact.

---

## Step 1: Open a Board Map in the Visual Editor

You can open any `*.map.json` file in the Visual Pin-Mux Custom Editor in three ways:

1. **Ecosystem Sidebar:** Click the **KiranaLang** icon in the Activity Bar, expand **Embedded SDK & Boards**, and click any discovered board (such as `STM32F411 BlackPill` or `Raspberry Pi Pico`).
2. **Command Palette:** Open a `board.map.json` file and run **`KiranaLang: Open Visual Board Map Editor`**.
3. **Explorer Context Menu:** Right-click any `*.map.json` file → **Open With… → KiranaLang Visual Board Map Editor**.

Look at the compact icon toolbar in the top-right corner of the editor:

| Icon | Action |
| :--- | :--- |
| **Document** | Link or switch the `board.catalog.json` datasheet (`catalog` field). |
| **Wrench** | One-click **Auto-Fix** for mismatched MMIO register `base` and `bit` values (visible only when fixable catalog warnings exist). |
| **`{}`** | Open the underlying raw `board.map.json` text editor (works side-by-side in split view with live bidirectional sync and native `Ctrl+Z` undo/redo). |
| **`▶` Play** | Trigger **`KiranaLang: Build Embedded Firmware (.bin / .hex / .elf / .a)`** using this board map. |

---

## Step 2: Inspect a 4-Sided QFN/LQFP Chip (STM32F411 BlackPill)

When a `board.catalog.json` datasheet sits next to `board.map.json` (or is referenced by `"catalog"`), the left pane renders an interactive SVG chip diagram. Packages with more than 16 pins that are not `DIP`/`TSSOP`/`SOIC` render as a 4-sided QFN/LQFP IC:

![STM32F411 BlackPill 4-sided QFN48 Visual Pin-Mux Editor](assets/pinmux-stm32-qfn48.png)

Each assigned pin is color-coded by peripheral role:
- **GPIO** (emerald), **UART** (sky), **I2C** (violet), **SPI** (amber), **PWM** (pink), **ADC** (cyan), **USB** (orange), **CAN** (yellow), **DAC** (teal), **Warning** (amber), **Error** (red).

Try filtering the chip view:
1. Click the **Filter pins / functions…** search input above the chip.
2. Type `I2C` or `ADC`. Non-matching pins dim to 22% opacity so valid hardware pins stand out immediately.
3. Clear the filter when done.

---

## Step 3: Edit Buses on a 2-Sided DIP Board (RP2040 Pico)

Open a `DIP40` board such as `rp2040_pico/board.map.json`. Because `computeChipLayout()` recognizes `DIP`, `TSSOP`, and `SOIC` packages (as well as chips with 16 or fewer pins), the diagram automatically switches to a 2-sided layout:

![Raspberry Pi Pico RP2040 DIP40 Visual Pin-Mux Editor with Buses Tab](assets/pinmux-rp2040-dip40.png)

In the right-hand inspector, click the **Buses** tab to add or update UART, I2C, and SPI buses:

1. In the **I2C Buses** card, enter a logical name (for example `SENSOR_BUS`) and click **`+`**.
2. Open the `sda_pin` and `scl_pin` dropdowns. Every pin dropdown partitions catalog pins into **Compatible** first (pins advertising `I2C`/`TWI`/`SERCOM` SDA/SCL alternate functions) and **Other** below.
3. Select `GP0` for `sda_pin`, `GP1` for `scl_pin`, and keep `400000` Hz for `freq_hz`.
4. Every edit writes formatted JSON back through VS Code's `WorkspaceEdit`, so pressing `Ctrl+Z` reverts your last click cleanly.

---

## Step 4: Quick-Assign Directly on the Chip Diagram

You do not need to hunt through tables to wire up a pin:

1. Click any physical pin directly on the SVG chip (for example `PA9` on STM32F411).
2. The bottom **Pin Drawer** opens, displaying the pin's port (`GPIOA`), bit (`9`), MMIO register base (`0x40020000`), current owner pill (if assigned), and every hardware alternate function listed in the catalog.
3. Click one of the valid role buttons (such as **`+ GPIO`**, **`UART TX`**, **`I2C SDA`**, **`SPI SCK`**, **`PWM`**, or **`ADC`**) to assign it immediately, or click **`Unassign`** to release the pin from every section that claims it.

![Clicking pin PA9 directly on the chip opens the inline Alternate-Function Quick-Assign Drawer](assets/pinmux-quick-assign.png)

When you add or reassign a GPIO pin in `mmio` mode, the editor automatically populates its `base` address and `bit` number from `board.catalog.json`.

---

## Step 5: Catch Pin Conflicts and Run One-Click Auto-Fix

To see the live validator in action, introduce three common hardware mistakes on an STM32F411 map:
1. Assign `PC13` (already used by `Pin.LED`) to `Uart.CONSOLE.tx_pin`.
2. Change `Pin.LED`'s MMIO `bit` from `13` to `5` (or edit `base` in raw JSON to `0x40020000`).

The header status pill immediately turns red (for example `2 Err · 2 Warn`). Click the status pill or open the **Issues** tab:

![Live pin conflict, invalid alternate function, and one-click Auto-Fix in the Issues tab](assets/pinmux-validation-autofix.png)

Look at each diagnostic code reported:
- **`[PIN-CONFLICT]`** — `Physical pin PC13 is assigned to multiple peripherals: Pin.LED, Uart.CONSOLE.tx.`
- **`[CAT-AF]`** — `Uart.CONSOLE.tx: pin PC13 does not support UART_TX (supports: GPIO, ONBOARD_LED). Valid pins: PA2, PA9, PB6.`
- **`[CAT-REG]` / `[CAT-BIT]`** — flags MMIO register base or bit drift against the datasheet with a **Fix** button next to the diagnostic (and reveals the top-bar wrench icon).

Fix both classes of errors:
1. Click **Fix** (or the top-bar **Wrench** icon) to run `autoFixPinRegs`, which restores `Pin.LED`'s `base` (`0x40020800`) and `bit` (`13`) directly from `board.catalog.json`.
2. Reassign `Uart.CONSOLE.tx_pin` back to `PA9`. The status pill returns to **`Valid · 0B Unused`**.

---

## Step 6: Free-Form Editing Without a Catalog

If you are bringing up a custom board without a `board.catalog.json`, the editor still works without blocking you:

- The SVG chip pane collapses automatically so the tabbed inspector expands to **100% width**.
- A slim blue info strip notes that no catalog is linked and offers a **Link Catalog…** button whenever you want to attach one later (saving a relative path to `"catalog"` in `board.map.json`).
- Schema checks (`MAP-001`–`MAP-003`, `PIN-001`–`PIN-004`), `extern_symbols` type checks (`EXT-001`–`EXT-004`), and physical pin-conflict detection (`PIN-CONFLICT`) remain active.

![No-catalog full-width editing mode with Radio and RTOS configuration](assets/pinmux-nocatalog-fullwidth.png)

Use the **Radio / RTOS** tab to configure `bare_metal` / `freertos` / `zephyr`, TinyUSB `dp_pin` / `dm_pin`, Wi-Fi (`esp_idf`, `cyw43`, `zephyr`), BLE (`nimble`, `zephyr`, `softdevice`), and watchdog timeout, and the **Build / Externs** tab to set `target`, `cpu`, `optimize`, `linker_script`, Flash/RAM KB, and C-ABI `extern_symbols`.

---

## Step 7: Compile Embedded Firmware

Create a firmware entry file `src/blink.krn` (type `emb-main` and press `Tab` to expand the built-in snippet):

```kirana
# kirana: language=en
## Bare-metal KiranaLang firmware (--embedded).

led = Pin("LED")
uart = Uart("CONSOLE")
led.output()
uart.write_str("Kirana Embedded Ready\r\n")

while true:
    led.toggle()
    Delay.ms(250)
```

Click the **`▶` Play** button in the Visual Board Map Editor toolbar (or run **`KiranaLang: Build Embedded Firmware (.bin / .hex / .elf / .a)`** from the Command Palette):

1. Pick your `.krn` firmware entry file if it is not the active editor tab.
2. Choose an output format:
   - **`.bin`** — raw flashable binary (`stlink`, `esptool`, `bossac`, `dfu-util`)
   - **`.hex`** — Intel HEX (`STM32Cube`, `nrfjprog`, `openocd`)
   - **`.elf`** — linked ELF image for GDB / OpenOCD / `probe-rs`
   - **`.a + .h (Static Library)`** — adds `--static-lib` and writes `dist/lib<stem>.a` for ESP-IDF / Zephyr / FreeRTOS
   - **`.o (Relocatable Object)`** — bare-metal object file
3. VS Code runs `kirana build --embedded --map <board.map.json> <entry.krn> -o dist/<output>` in a dedicated task terminal.

---

## Next Steps

- Understand every diagnostic code and mutation rule in [Pin-Mux Validation Engine](../topics/pinmux-validation-engine.md).
- Debug and test desktop or host-side logic in [Tutorial 3: Debugging and Testing](../tutorials/03-debugging-and-testing.md).
- Return to the [Documentation Home](../README.md).
