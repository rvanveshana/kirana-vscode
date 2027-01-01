# Visual Pin-Mux & Board Map Editor (`*.map.json`)

The **Visual Pin-Mux & Board Map Custom Editor** lets you configure microcontroller pins, UART/I2C/SPI/PWM/ADC buses, RTOS, USB, Wi-Fi/BLE radios, and C-HAL externs visually right inside VS Code — with **real-time pin-conflict detection**, **optional chip catalog validation**, **live bidirectional JSON sync**, and **one-click firmware builds**.

## 1. Opening the Visual Editor

1. Open any `board.map.json` (or `*.map.json`) file in VS Code.
2. Run **`KiranaLang: Open Visual Board Map Editor`** from the Command Palette (`Ctrl+Shift+P`), or right-click the file in Explorer → **Open With… → KiranaLang Visual Board Map Editor**.
3. Use the top-right **icon toolbar** (no bulky text buttons — built for maximum workspace area):
   - **Document icon**: Link or switch `board.catalog.json`
   - **Wrench icon**: One-click **Auto-Fix** for mismatched MMIO register `base` / `bit` values (appears automatically when fixable warnings exist)
   - **`{}` icon**: Switch to Raw JSON (or open side-by-side in split view with live sync & native `Ctrl+Z` undo/redo)
   - **`▶` Play icon**: Build flashable `.bin`, `.hex`, `.elf`, `.a` + `.h`, or `.o` firmware directly!

---

## 2. 4-Sided QFN/LQFP Chip View (STM32, ESP32, nRF52, SAMD21)

When a `board.catalog.json` datasheet sits next to your `board.map.json` (as in every board in [kirana-embedded](https://rvanveshana.github.io/kirana-embedded/latest/)), the left pane renders an interactive **4-sided QFN/LQFP IC diagram** with color-coded pins (`GPIO` emerald, `UART` sky, `I2C` violet, `SPI` amber, `PWM` pink, `ADC` cyan, `USB` orange, `Error` red):

![STM32F411 BlackPill 4-sided QFN48 Visual Pin-Mux Editor](assets/pinmux-stm32-qfn48.png)

- Use the **Filter pins / functions…** box to highlight pins supporting any peripheral (e.g., type `I2C` or `ADC` and all non-matching pins dim automatically).
- Every pin dropdown in the right inspector automatically groups **Compatible** pins first and auto-fills `base` + `bit` when you pick a pin.

---

## 3. 2-Sided DIP Board View (RP2040 Pico, CH32V003)

For 2-sided packages such as **Raspberry Pi Pico (DIP40)** or **WCH CH32V003 (TSSOP20)**, the editor automatically switches to a clean 2-sided board pinout paired with full Add/Edit/Delete controls for **UART**, **I2C**, and **SPI** buses:

![Raspberry Pi Pico RP2040 DIP40 Visual Pin-Mux Editor with Buses Tab](assets/pinmux-rp2040-dip40.png)

---

## 4. Click-on-Chip Quick Assignment

Click **any pin directly on the SVG chip** to inspect its physical port, bit, register base address, and all valid alternate functions in the bottom drawer — then click a role button (`+ GPIO`, `UART TX`, `UART RX`, `I2C SDA`, `I2C SCL`, `SPI`, `PWM`, `ADC`, or `Unassign`) to map it immediately:

![Clicking pin PA9 directly on the chip opens the inline Alternate-Function Quick-Assign Drawer](assets/pinmux-quick-assign.png)

---

## 5. Live Catalog Validation & One-Click Auto-Fix

The built-in validator runs on every change and catches real hardware mistakes before you ever flash a board:

- **Duplicate Pin Conflicts (`PIN-CONFLICT`)**: Flags any physical pin claimed by two peripherals (for example, assigning `PC13` to both `Pin.LED` and `Uart.CONSOLE.tx`).
- **Alternate-Function Mismatches (`CAT-AF`)**: Flags assigning a peripheral to a pin that does not support it in silicon — and prints the exact **valid pins** (`PA2, PA9, PB6`).
- **MMIO Register / Bit Mismatches (`CAT-REG`, `CAT-BIT`)**: Flags wrong register addresses or bit numbers with a one-click **Fix** button (or the top-bar wrench icon) that repairs them straight from the catalog.
- **Datasheet Over-Spec Checks (`CAT-MEM`, `CAT-CLK`)**: Catches Flash, RAM, or clock speeds exceeding the MCU's physical limits.

![Live pin conflict, invalid alternate function, and one-click Auto-Fix in the Issues tab](assets/pinmux-validation-autofix.png)

---

## 6. Optional Catalog Mode (100% Full-Width Free-Form Editing)

A `board.catalog.json` is **completely optional**. If you are targeting a custom or unlisted MCU without a catalog:

- The chip diagram pane collapses automatically so the inspector expands to **100% full width**.
- A slim non-blocking **Info strip** appears at the top (with a **Link Catalog…** button if you add one later).
- Schema validation, duplicate pin-conflict detection, bit bounds (`0..31`), `c_hal` checks, and `extern_symbols` validation remain **100% active**.

![No-catalog full-width editing mode with Radio and RTOS configuration](assets/pinmux-nocatalog-fullwidth.png)

> **Zero-Byte Unused Guarantee:** Even if you configure dozens of pins or buses in `board.map.json`, any peripheral your `.krn` code never calls compiles to **0 bytes** in the final `.bin`/`.hex` firmware.
