'use strict';

/**
 * Allowed zero-GC sized primitive types for `extern_symbols` parameter and
 * return declarations in `board.map.json`.
 *
 * @type {Set<string>}
 */
const SIZED_TYPES = new Set(['void', 'bool', 'u8', 'u16', 'u32', 'i32', 'i64', 'f32', 'f64', 'usize']);
const ADDR_RE = /^(0[xX][0-9a-fA-F]+|[0-9]+)$/;

const ROLE_MATCHERS = {
  gpio: () => true,
  uart_tx: (fn) => /(?:UART|USART|SERCOM)\d*[_-]TX\b/i.test(fn) || /^UART$/i.test(fn),
  uart_rx: (fn) => /(?:UART|USART|SERCOM)\d*[_-]RX\b/i.test(fn) || /^UART$/i.test(fn),
  i2c_sda: (fn) => /(?:I2C|TWI|SERCOM)\d*[_-]SDA\b/i.test(fn) || /^I2C$/i.test(fn),
  i2c_scl: (fn) => /(?:I2C|TWI|SERCOM)\d*[_-]SCL\b/i.test(fn) || /^I2C$/i.test(fn),
  spi_sck: (fn) => /(?:SPI|SERCOM)\d*[_-](?:SCK|CLK)\b/i.test(fn) || /^SPI$/i.test(fn),
  spi_mosi: (fn) => /(?:SPI|SERCOM)\d*[_-](?:MOSI|TX)\b/i.test(fn) || /^SPI$/i.test(fn),
  spi_miso: (fn) => /(?:SPI|SERCOM)\d*[_-](?:MISO|RX)\b/i.test(fn) || /^SPI$/i.test(fn),
  spi_cs: (fn) => /(?:SPI|SERCOM)\d*[_-](?:CS|CSN|NSS)\b/i.test(fn) || /^(SPI|GPIO)$/i.test(fn),
  pwm: (fn) => /\b(?:PWM|TIM|TCC)\d*/i.test(fn),
  adc: (fn) => /\b(?:ADC|AIN)\d*/i.test(fn),
  dac: (fn) => /\bDAC\d*/i.test(fn),
  can_tx: (fn) => /(?:CAN|FDCAN|TWAI)\d*[_-]TX\b/i.test(fn) || /^CAN$/i.test(fn),
  can_rx: (fn) => /(?:CAN|FDCAN|TWAI)\d*[_-]RX\b/i.test(fn) || /^CAN$/i.test(fn),
  usb_dp: (fn) => /USB[_-]?(?:DP|D\+)/i.test(fn),
  usb_dm: (fn) => /USB[_-]?(?:DM|D-)/i.test(fn),
};

/**
 * Parses a register address or numeric offset from either a non-negative
 * integer or a decimal/hexadecimal string (`0x...` or digits).
 *
 * Returns `null` for negative numbers, floats, malformed hex strings, or
 * non-string/non-number values.
 *
 * @param {number | string | null | undefined} v - Raw address value from a board map or catalog.
 * @returns {number | null} Non-negative integer value, or `null` if invalid.
 *
 * @example
 * // Hexadecimal MMIO base address
 * parseAddrValue('0x40020800');
 * // => 1073874944
 *
 * @example
 * // Integer or decimal string offset
 * parseAddrValue(24);      // => 24
 * parseAddrValue('1024');  // => 1024
 *
 * @example
 * // Invalid inputs return null
 * parseAddrValue('NOT_HEX'); // => null
 * parseAddrValue(-1);        // => null
 */
function parseAddrValue(v) {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v;
  if (typeof v === 'string' && ADDR_RE.test(v.trim())) {
    const trimmed = v.trim();
    return /^0[xX]/.test(trimmed) ? parseInt(trimmed, 16) : parseInt(trimmed, 10);
  }
  return null;
}

/**
 * Extracts every physical pin assignment declared across all peripheral
 * sections of a `board.map.json` object.
 *
 * Scans `pins`, `uarts`, `i2cs`, `spis`, `pwms`, `adcs`, `dacs`, `cans`,
 * `timers`, `interrupts`, and (when `usb.enabled` is true) `usb.dp_pin` /
 * `usb.dm_pin`. Empty or whitespace-only pin fields are omitted. Each returned
 * entry includes a case-normalized uppercase `key` for conflict grouping.
 *
 * @param {object | null | undefined} mapObj - Parsed `board.map.json` object.
 * @returns {Array<{ pin: string, key: string, owner: string, kind: string, role: string, section: string, entryName: string, field: string }>}
 *   Flat list of active pin bindings with owner labels and peripheral roles.
 *
 * @example
 * const assignments = collectPinAssignments({
 *   pins: { LED: { pin: 'PC13' } },
 *   uarts: { CONSOLE: { tx_pin: 'PA9', rx_pin: 'PA10' } },
 * });
 * // => [
 * //   { pin: 'PC13', key: 'PC13', owner: 'Pin.LED', kind: 'gpio', role: 'gpio', section: 'pins', entryName: 'LED', field: 'pin' },
 * //   { pin: 'PA9',  key: 'PA9',  owner: 'Uart.CONSOLE.tx', kind: 'uart', role: 'uart_tx', ... },
 * //   { pin: 'PA10', key: 'PA10', owner: 'Uart.CONSOLE.rx', kind: 'uart', role: 'uart_rx', ... },
 * // ]
 *
 * @example
 * // Disabled USB pins are excluded from active assignments
 * collectPinAssignments({ usb: { enabled: false, dp_pin: 'PA12', dm_pin: 'PA11' } });
 * // => []
 */
function collectPinAssignments(mapObj) {
  const assignments = [];
  const add = (pin, owner, kind, role, section, entryName, field) => {
    const clean = String(pin || '').trim();
    if (!clean) return;
    assignments.push({ pin: clean, key: clean.toUpperCase(), owner, kind, role, section, entryName, field });
  };

  for (const [name, p] of Object.entries(mapObj?.pins || {})) {
    add(p?.pin, `Pin.${name}`, 'gpio', 'gpio', 'pins', name, 'pin');
  }
  for (const [name, u] of Object.entries(mapObj?.uarts || {})) {
    add(u?.tx_pin, `Uart.${name}.tx`, 'uart', 'uart_tx', 'uarts', name, 'tx_pin');
    add(u?.rx_pin, `Uart.${name}.rx`, 'uart', 'uart_rx', 'uarts', name, 'rx_pin');
  }
  for (const [name, b] of Object.entries(mapObj?.i2cs || {})) {
    add(b?.sda_pin, `I2c.${name}.sda`, 'i2c', 'i2c_sda', 'i2cs', name, 'sda_pin');
    add(b?.scl_pin, `I2c.${name}.scl`, 'i2c', 'i2c_scl', 'i2cs', name, 'scl_pin');
  }
  for (const [name, s] of Object.entries(mapObj?.spis || {})) {
    add(s?.sck_pin, `Spi.${name}.sck`, 'spi', 'spi_sck', 'spis', name, 'sck_pin');
    add(s?.mosi_pin, `Spi.${name}.mosi`, 'spi', 'spi_mosi', 'spis', name, 'mosi_pin');
    add(s?.miso_pin, `Spi.${name}.miso`, 'spi', 'spi_miso', 'spis', name, 'miso_pin');
    add(s?.cs_pin, `Spi.${name}.cs`, 'spi', 'spi_cs', 'spis', name, 'cs_pin');
  }
  for (const [name, pw] of Object.entries(mapObj?.pwms || {})) {
    add(pw?.pin, `Pwm.${name}`, 'pwm', 'pwm', 'pwms', name, 'pin');
  }
  for (const [name, ad] of Object.entries(mapObj?.adcs || {})) {
    add(ad?.pin, `Adc.${name}`, 'adc', 'adc', 'adcs', name, 'pin');
  }
  for (const [name, da] of Object.entries(mapObj?.dacs || {})) {
    add(da?.pin, `Dac.${name}`, 'dac', 'dac', 'dacs', name, 'pin');
  }
  for (const [name, c] of Object.entries(mapObj?.cans || {})) {
    add(c?.tx_pin, `Can.${name}.tx`, 'can', 'can_tx', 'cans', name, 'tx_pin');
    add(c?.rx_pin, `Can.${name}.rx`, 'can', 'can_rx', 'cans', name, 'rx_pin');
  }
  for (const [name, t] of Object.entries(mapObj?.timers || {})) {
    add(t?.pin, `Timer.${name}`, 'pwm', 'pwm', 'timers', name, 'pin');
  }
  for (const [name, irq] of Object.entries(mapObj?.interrupts || {})) {
    add(irq?.pin, `IRQ.${name}`, 'gpio', 'gpio', 'interrupts', name, 'pin');
  }
  if (mapObj?.usb?.enabled) {
    add(mapObj.usb.dp_pin, 'USB.D+', 'usb', 'usb_dp', 'usb', 'usb', 'dp_pin');
    add(mapObj.usb.dm_pin, 'USB.D-', 'usb', 'usb_dm', 'usb', 'usb', 'dm_pin');
  }
  return assignments;
}

/**
 * Detects duplicate physical pin assignments across all peripherals in a board map.
 *
 * Comparison is case-insensitive (`'pa5'` and `'PA5'` collide) and works with
 * or without a `board.catalog.json` datasheet. Returns one conflict record per
 * contended physical pin listing every claiming owner.
 *
 * @param {object | null | undefined} mapObj - Parsed `board.map.json` object.
 * @returns {Array<{ pin: string, owners: string[] }>} List of physical pin conflicts (empty when clean).
 *
 * @example
 * // Conflict between a GPIO pin and an SPI clock line (case-insensitive)
 * detectPinConflicts({
 *   pins: { LED: { pin: 'PA5' } },
 *   spis: { FLASH: { sck_pin: 'pa5', mosi_pin: 'PA7' } },
 * });
 * // => [{ pin: 'PA5', owners: ['Pin.LED', 'Spi.FLASH.sck'] }]
 *
 * @example
 * // Distinct pins produce no conflicts
 * detectPinConflicts({
 *   pins: { LED: { pin: 'PC13' } },
 *   uarts: { CONSOLE: { tx_pin: 'PA9', rx_pin: 'PA10' } },
 * });
 * // => []
 */
function detectPinConflicts(mapObj) {
  const usage = new Map();
  for (const a of collectPinAssignments(mapObj)) {
    if (!usage.has(a.key)) usage.set(a.key, { pin: a.pin, owners: [], kinds: [] });
    const entry = usage.get(a.key);
    entry.owners.push(a.owner);
    entry.kinds.push(a.kind);
  }
  const conflicts = [];
  for (const entry of usage.values()) {
    if (entry.owners.length > 1) {
      conflicts.push({ pin: entry.pin, owners: entry.owners });
    }
  }
  return conflicts;
}

/**
 * Checks whether a single catalog pin supports a requested peripheral role
 * (such as `uart_tx`, `i2c_sda`, `spi_sck`, `pwm`, `adc`, or `usb_dp`).
 *
 * Matches against `catalogPin.functions` using silicon-agnostic alternate
 * function patterns (`UART`/`USART`/`SERCOM`, `I2C`/`TWI`, `SPI`, `TIM`/`TCC`,
 * `ADC`/`AIN`, `CAN`/`FDCAN`/`TWAI`, `USB_DP`/`USB_DM`). Always returns `true`
 * for `'gpio'` and for unrecognized roles.
 *
 * @param {{ pin?: string, functions?: string[] } | null | undefined} catalogPin - Pin entry from `board.catalog.json`.
 * @param {string} role - Normalized role identifier (e.g. `'uart_tx'`, `'i2c_scl'`, `'adc'`, `'gpio'`).
 * @returns {boolean} `true` if the pin advertises a matching alternate function.
 *
 * @example
 * // STM32 PA9 supports USART1_TX
 * pinSupportsRole({ pin: 'PA9', functions: ['GPIO', 'USART1_TX'] }, 'uart_tx');
 * // => true
 *
 * @example
 * // PC13 does not support UART TX
 * pinSupportsRole({ pin: 'PC13', functions: ['GPIO', 'ONBOARD_LED'] }, 'uart_tx');
 * // => false
 *
 * @example
 * // GPIO role is universally allowed
 * pinSupportsRole({ pin: 'PC13', functions: [] }, 'gpio');
 * // => true
 */
function pinSupportsRole(catalogPin, role) {
  const matcher = ROLE_MATCHERS[role];
  if (!matcher) return true;
  if (role === 'gpio') return true;
  const fns = Array.isArray(catalogPin?.functions) ? catalogPin.functions : [];
  return fns.some((fn) => matcher(String(fn)));
}

/**
 * Partitions all pins in a chip catalog into `compatible` and `other` buckets
 * for a given peripheral role.
 *
 * Used by both the validator (to suggest valid pins in `CAT-AF` error messages)
 * and the Visual Pin-Mux inspector dropdowns (to group compatible pins first).
 *
 * @param {{ pins?: Array<{ pin: string, functions?: string[] }> } | null | undefined} catalogObj - Parsed `board.catalog.json`.
 * @param {string} role - Target peripheral role (e.g. `'i2c_sda'`, `'spi_mosi'`, `'adc'`).
 * @returns {{ compatible: object[], other: object[] }} Partitioned arrays preserving catalog pin order.
 *
 * @example
 * const { compatible, other } = getCompatiblePins(stm32Catalog, 'uart_tx');
 * // compatible.map(p => p.pin) => ['PA2', 'PA9', 'PB6']
 *
 * @example
 * // Missing or empty catalog yields empty arrays
 * getCompatiblePins(null, 'adc');
 * // => { compatible: [], other: [] }
 */
function getCompatiblePins(catalogObj, role) {
  const pins = Array.isArray(catalogObj?.pins) ? catalogObj.pins : [];
  const compatible = [];
  const other = [];
  for (const p of pins) {
    if (pinSupportsRole(p, role)) compatible.push(p);
    else other.push(p);
  }
  return { compatible, other };
}

/**
 * Validates a `board.map.json` object against schema invariants, pin-conflict
 * rules, and (when provided) a chip's `board.catalog.json` datasheet.
 *
 * Always-on checks (no catalog required):
 * - Root object, `schema_version === 1` (`MAP-001`, `MAP-002`), and non-empty `target` (`MAP-003`).
 * - GPIO `mode`, `bit` bounds `0..31`, MMIO `base` address syntax, and `c_hal` callback presence (`PIN-001`..`PIN-004`).
 * - `extern_symbols` names, duplicate warnings, and sized primitive types (`EXT-001`..`EXT-004`).
 * - Case-insensitive physical pin collisions across all peripherals (`PIN-CONFLICT`).
 *
 * Optional catalog checks (when `catalogObj.pins` is an array):
 * - Flash/RAM size bounds (`CAT-MEM`) and rated max clock frequency (`CAT-CLK`).
 * - Unknown physical pins (`CAT-PIN`) and alternate-function compatibility with valid-pin hints (`CAT-AF`).
 * - MMIO GPIO `base` and `bit` drift from datasheet values (`CAT-REG`, `CAT-BIT`, flagged `fixable: true`).
 *
 * When no catalog is provided, emits a non-blocking `info` diagnostic (`CAT-MISSING`).
 *
 * @param {object | null | undefined} mapObj - Parsed `board.map.json` object.
 * @param {object | null | undefined} catalogObj - Optional parsed `board.catalog.json` datasheet.
 * @returns {{
 *   diagnostics: Array<{ severity: 'error' | 'warning' | 'info', code: string, message: string, pin?: string, fixable?: boolean }>,
 *   errorCount: number,
 *   warningCount: number,
 *   infoCount: number,
 *   fixableCount: number,
 *   usageByPin: Record<string, { pin: string, owners: string[], kinds: string[] }>
 * }} Structured validation report and per-pin usage map.
 *
 * @example
 * // Validating with a chip catalog (returns zero errors/warnings for a clean map)
 * const report = validateBoardMap(stm32Map, stm32Catalog);
 * // report.errorCount === 0 && report.warningCount === 0
 *
 * @example
 * // Free-form editing without a catalog emits CAT-MISSING info while still checking conflicts
 * const report = validateBoardMap(customMap, null);
 * // report.diagnostics.some(d => d.code === 'CAT-MISSING') === true
 *
 * @example
 * // Detecting fixable MMIO register drift against the catalog
 * const report = validateBoardMap(driftedMap, stm32Catalog);
 * if (report.fixableCount > 0) {
 *   const repaired = applyMutation(driftedMap, stm32Catalog, { kind: 'autoFixPinRegs' });
 * }
 */
function validateBoardMap(mapObj, catalogObj) {
  const diagnostics = [];
  const push = (severity, code, message, extra = {}) => {
    diagnostics.push({ severity, code, message, ...extra });
  };

  if (!mapObj || typeof mapObj !== 'object') {
    push('error', 'MAP-001', 'Board map root must be a valid JSON object.');
    return summarizeValidation(diagnostics, mapObj);
  }

  if (mapObj.schema_version !== 1) {
    push('error', 'MAP-002', `Unsupported schema_version (${mapObj.schema_version ?? 'missing'}); expected 1.`);
  }
  if (!mapObj.target || typeof mapObj.target !== 'string' || !mapObj.target.trim()) {
    push('error', 'MAP-003', 'Missing required Zig target triple (e.g. "thumb-freestanding-eabi").');
  }

  // Validate pins (mode, bit range, address syntax, c_hal requirements)
  for (const [name, p] of Object.entries(mapObj.pins || {})) {
    const mode = p?.mode || 'mmio';
    if (mode !== 'mmio' && mode !== 'c_hal') {
      push('error', 'PIN-001', `Pin.${name}: invalid mode "${mode}" (expected "mmio" or "c_hal").`, { pin: p?.pin });
    }
    if (p?.bit !== undefined && (!Number.isInteger(p.bit) || p.bit < 0 || p.bit > 31)) {
      push('error', 'PIN-002', `Pin.${name}: bit must be an integer in 0..31 (got ${p.bit}).`, { pin: p?.pin });
    }
    if (mode === 'mmio' && p?.base !== undefined && parseAddrValue(p.base) === null) {
      push('error', 'PIN-003', `Pin.${name}: invalid register base address "${p.base}".`, { pin: p?.pin });
    }
    if (mode === 'c_hal' && !p?.hal_write_fn && !p?.hal_read_fn) {
      push('error', 'PIN-004', `Pin.${name}: c_hal mode requires hal_write_fn or hal_read_fn.`, { pin: p?.pin });
    }
  }

  // Validate extern_symbols duplicates & types
  const seenExterns = new Set();
  for (const sym of Array.isArray(mapObj.extern_symbols) ? mapObj.extern_symbols : []) {
    if (!sym?.name) {
      push('error', 'EXT-001', 'extern_symbols entry is missing required "name".');
      continue;
    }
    if (seenExterns.has(sym.name)) {
      push('warning', 'EXT-002', `Duplicate extern_symbol "${sym.name}".`);
    }
    seenExterns.add(sym.name);
    for (const pt of Array.isArray(sym.params) ? sym.params : []) {
      if (!SIZED_TYPES.has(pt)) {
        push('error', 'EXT-003', `extern_symbol "${sym.name}" uses invalid parameter type "${pt}".`);
      }
    }
    if (sym.ret && !SIZED_TYPES.has(sym.ret)) {
      push('error', 'EXT-004', `extern_symbol "${sym.name}" uses invalid return type "${sym.ret}".`);
    }
  }

  // Duplicate physical pin conflicts (always checked, with or without catalog)
  for (const c of detectPinConflicts(mapObj)) {
    push('error', 'PIN-CONFLICT', `Physical pin ${c.pin} is assigned to multiple peripherals: ${c.owners.join(', ')}.`, {
      pin: c.pin,
    });
  }

  // Optional catalog checks
  if (!catalogObj || !Array.isArray(catalogObj.pins)) {
    push(
      'info',
      'CAT-MISSING',
      'No board.catalog.json linked — free-form editing active. Link a chip catalog to enable alternate-function validation and the visual chip pinout.'
    );
    return summarizeValidation(diagnostics, mapObj);
  }

  const catalogByKey = new Map();
  for (const cp of catalogObj.pins) {
    if (cp?.pin) catalogByKey.set(String(cp.pin).trim().toUpperCase(), cp);
  }

  // Memory & clock bounds against datasheet
  if (catalogObj.flash_kb && mapObj.memory?.flash_kb > catalogObj.flash_kb) {
    push(
      'error',
      'CAT-MEM',
      `Configured flash_kb (${mapObj.memory.flash_kb} KB) exceeds ${catalogObj.mcu || 'MCU'} maximum (${catalogObj.flash_kb} KB).`
    );
  }
  if (catalogObj.ram_kb && mapObj.memory?.ram_kb > catalogObj.ram_kb) {
    push(
      'error',
      'CAT-MEM',
      `Configured ram_kb (${mapObj.memory.ram_kb} KB) exceeds ${catalogObj.mcu || 'MCU'} maximum (${catalogObj.ram_kb} KB).`
    );
  }
  if (catalogObj.max_clock_hz && mapObj.clock?.sysclk_hz > catalogObj.max_clock_hz) {
    push(
      'warning',
      'CAT-CLK',
      `Configured sysclk_hz (${mapObj.clock.sysclk_hz} Hz) exceeds ${catalogObj.mcu || 'MCU'} rated max (${catalogObj.max_clock_hz} Hz).`
    );
  }

  // Verify every assigned pin exists & supports its alternate function
  for (const a of collectPinAssignments(mapObj)) {
    const catPin = catalogByKey.get(a.key);
    if (!catPin) {
      push('error', 'CAT-PIN', `${a.owner} references unknown pin "${a.pin}" (not present in ${catalogObj.mcu || 'catalog'}).`, {
        pin: a.pin,
      });
      continue;
    }
    if (!pinSupportsRole(catPin, a.role)) {
      const valid = getCompatiblePins(catalogObj, a.role).compatible.map((p) => p.pin).slice(0, 6);
      const hint = valid.length ? ` Valid pins: ${valid.join(', ')}.` : '';
      push(
        'error',
        'CAT-AF',
        `${a.owner}: pin ${catPin.pin} does not support ${a.role.toUpperCase()} (supports: ${(catPin.functions || []).join(', ')}).${hint}`,
        { pin: catPin.pin }
      );
    }
  }

  // Verify MMIO GPIO pin base & bit match catalog (with auto-fix flag!)
  for (const [name, p] of Object.entries(mapObj.pins || {})) {
    if ((p?.mode || 'mmio') !== 'mmio' || !p?.pin) continue;
    const catPin = catalogByKey.get(String(p.pin).trim().toUpperCase());
    if (!catPin) continue;
    const mapBase = parseAddrValue(p.base);
    const catBase = parseAddrValue(catPin.base);
    if (catBase !== null && mapBase !== catBase) {
      push(
        'warning',
        'CAT-REG',
        `Pin.${name} (${catPin.pin}): base address ${p.base ?? '(unset)'} differs from catalog ${catPin.base}.`,
        { pin: catPin.pin, fixable: true }
      );
    }
    if (typeof catPin.bit === 'number' && p.bit !== catPin.bit) {
      push(
        'warning',
        'CAT-BIT',
        `Pin.${name} (${catPin.pin}): bit ${p.bit ?? '(unset)'} differs from catalog bit ${catPin.bit}.`,
        { pin: catPin.pin, fixable: true }
      );
    }
  }

  return summarizeValidation(diagnostics, mapObj);
}

function summarizeValidation(diagnostics, mapObj) {
  const usageByPin = {};
  for (const a of collectPinAssignments(mapObj)) {
    if (!usageByPin[a.key]) usageByPin[a.key] = { pin: a.pin, owners: [], kinds: [] };
    usageByPin[a.key].owners.push(a.owner);
    usageByPin[a.key].kinds.push(a.kind);
  }
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const infoCount = diagnostics.filter((d) => d.severity === 'info').length;
  const fixableCount = diagnostics.filter((d) => d.fixable).length;
  return {
    diagnostics,
    errorCount,
    warningCount,
    infoCount,
    fixableCount,
    usageByPin,
  };
}

/**
 * Computes the geometric pin distribution for the interactive SVG chip diagram.
 *
 * Selects a 2-sided `'dip'` layout when the package name contains `DIP`,
 * `TSSOP`, or `SOIC`, or when total pins `<= 16`; otherwise distributes pins
 * counter-clockwise across all 4 sides (`left`, `bottom`, `right`, `top`) for
 * `'qfn'`/`LQFP` packages. Every pin in `catalogObj.pins` is placed on exactly
 * one side with zero dropped pins.
 *
 * @param {{ package?: string, pins?: object[] } | null | undefined} catalogObj - Parsed chip catalog.
 * @returns {{ style: 'dip' | 'qfn', package: string, left: object[], right: object[], top: object[], bottom: object[] }}
 *   Layout descriptor consumed by {@link renderBoardMapHtml}.
 *
 * @example
 * // Raspberry Pi Pico (DIP40) -> 2-sided layout
 * const dip = computeChipLayout({ package: 'DIP40', pins: rp2040Pins });
 * // dip.style === 'dip' && dip.top.length === 0 && dip.bottom.length === 0
 *
 * @example
 * // STM32F411 (UFQFPN48) -> 4-sided layout
 * const qfn = computeChipLayout({ package: 'UFQFPN48', pins: stm32Pins });
 * // qfn.style === 'qfn' && (qfn.left.length + qfn.right.length + qfn.top.length + qfn.bottom.length === stm32Pins.length)
 */
function computeChipLayout(catalogObj) {
  const pins = Array.isArray(catalogObj?.pins) ? catalogObj.pins : [];
  const pkg = String(catalogObj?.package || '').toUpperCase();
  const isTwoSided = pkg.includes('DIP') || pkg.includes('TSSOP') || pkg.includes('SOIC') || pins.length <= 16;

  if (isTwoSided) {
    const half = Math.ceil(pins.length / 2);
    return {
      style: 'dip',
      package: catalogObj?.package || 'DIP',
      left: pins.slice(0, half),
      right: pins.slice(half),
      top: [],
      bottom: [],
    };
  }

  const perSide = Math.ceil(pins.length / 4);
  return {
    style: 'qfn',
    package: catalogObj?.package || 'QFN',
    left: pins.slice(0, perSide),
    bottom: pins.slice(perSide, perSide * 2),
    right: pins.slice(perSide * 2, perSide * 3),
    top: pins.slice(perSide * 3),
  };
}

function cloneMap(mapObj) {
  return JSON.parse(JSON.stringify(mapObj || { schema_version: 1, target: 'thumb-freestanding-eabi' }));
}

function findCatalogPin(catalogObj, physPin) {
  if (!catalogObj || !Array.isArray(catalogObj.pins) || !physPin) return null;
  const key = String(physPin).trim().toUpperCase();
  return catalogObj.pins.find((p) => String(p.pin || '').trim().toUpperCase() === key) || null;
}

function setNested(obj, dotPath, value) {
  const parts = String(dotPath).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

/**
 * Pure state reducer that applies a single Visual Pin-Mux Editor mutation to a
 * cloned copy of `mapObj` without mutating the input object.
 *
 * Supported `action.kind` values:
 * - `'setField'`: sets a dot-delimited nested path (e.g. `'rtos.mode'`, `'catalog'`).
 * - `'addPin'` / `'updatePin'` / `'deletePin'`: CRUD on `pins` (auto-fills `base`/`bit` from `catalogObj` for MMIO pins).
 * - `'addPeripheral'` / `'updatePeripheral'` / `'deletePeripheral'`: CRUD on `uarts`, `i2cs`, `spis`, `pwms`, `adcs`, `cans`, `timers`, `dacs`.
 * - `'addExtern'` / `'deleteExtern'`: CRUD on `extern_symbols` (filtering parameter types against {@link SIZED_TYPES}).
 * - `'assignCatalogPin'`: click-on-chip quick-assign (`gpio`, `uart_tx`, `uart_rx`, `i2c_sda`, `i2c_scl`, `spi_*`, `pwm`, `adc`) or `'unassign'`.
 * - `'autoFixPinRegs'`: repairs all MMIO `pins.*.base` and `pins.*.bit` fields from `catalogObj`.
 *
 * Unrecognized actions or invalid inputs return a deep clone unchanged.
 *
 * @param {object | null | undefined} mapObj - Current board map object.
 * @param {object | null | undefined} catalogObj - Optional chip catalog used for register auto-fill and auto-fix.
 * @param {object | null | undefined} action - Discriminated mutation action payload with `.kind`.
 * @returns {object} Newly cloned and updated board map object.
 *
 * @example
 * // Adding a GPIO pin automatically populates MMIO base and bit from the catalog
 * const next = applyMutation(map, stm32Catalog, { kind: 'addPin', name: 'RELAY', pin: 'PC14' });
 * // next.pins.RELAY.base === '0x40020800' && next.pins.RELAY.bit === 14
 *
 * @example
 * // Quick-assigning a pin directly from the SVG chip diagram, then unassigning it
 * let next = applyMutation(map, stm32Catalog, { kind: 'assignCatalogPin', pin: 'PA9', role: 'uart_tx' });
 * next = applyMutation(next, stm32Catalog, { kind: 'assignCatalogPin', pin: 'PA9', role: 'unassign' });
 *
 * @example
 * // One-click auto-fix for mismatched MMIO register bases and bit numbers
 * const fixed = applyMutation(driftedMap, stm32Catalog, { kind: 'autoFixPinRegs' });
 */
function applyMutation(mapObj, catalogObj, action) {
  const next = cloneMap(mapObj);
  if (!action || typeof action !== 'object') return next;

  switch (action.kind) {
    case 'setField': {
      setNested(next, action.path, action.value);
      return next;
    }
    case 'addPin': {
      const name = String(action.name || '').trim();
      if (!name) return next;
      if (!next.pins) next.pins = {};
      const cat = findCatalogPin(catalogObj, action.pin);
      next.pins[name] = {
        mode: action.mode || 'mmio',
        pin: cat ? cat.pin : String(action.pin || '').trim(),
        pull: action.pull || 'none',
        drive: action.drive || 'push_pull',
        base: cat?.base || action.base || '0x40020000',
        dir_reg: '0x00',
        read_reg: '0x14',
        set_reg: '0x18',
        clear_reg: '0x18',
        bit: typeof cat?.bit === 'number' ? cat.bit : Number(action.bit || 0),
        active_low: Boolean(action.active_low),
      };
      return next;
    }
    case 'updatePin': {
      const p = next.pins?.[action.name];
      if (!p) return next;
      p[action.field] = action.value;
      if (action.field === 'pin') {
        const cat = findCatalogPin(catalogObj, action.value);
        if (cat && (p.mode || 'mmio') === 'mmio') {
          if (cat.base) p.base = cat.base;
          if (typeof cat.bit === 'number') p.bit = cat.bit;
        }
      }
      return next;
    }
    case 'deletePin': {
      if (next.pins) delete next.pins[action.name];
      return next;
    }
    case 'addPeripheral': {
      const section = action.section;
      const name = String(action.name || '').trim();
      if (!section || !name) return next;
      if (!next[section]) next[section] = {};
      const defaults = {
        uarts: { mode: 'mmio', tx_pin: '', rx_pin: '', baud: 115200, base: '0x40011000', status_reg: '0x00', tx_reg: '0x04', rx_reg: '0x04', tx_ready_mask: '0x80', rx_ready_mask: '0x20' },
        i2cs: { mode: 'mmio', sda_pin: '', scl_pin: '', freq_hz: 400000, base: '0x40005400', addr_reg: '0x08', tx_reg: '0x10', rx_reg: '0x10', status_reg: '0x14', ready_mask: '0x01' },
        spis: { mode: 'mmio', sck_pin: '', mosi_pin: '', miso_pin: '', cs_pin: '', freq_hz: 8000000, base: '0x40013000', status_reg: '0x08', tx_reg: '0x0C', rx_reg: '0x0C', ready_mask: '0x02' },
        pwms: { mode: 'mmio', pin: '', freq_hz: 20000, base: '0x40000000', duty_reg: '0x34', period_reg: '0x2C' },
        adcs: { mode: 'mmio', pin: '', bits: 12, base: '0x40012000', status_reg: '0x00', data_reg: '0x4C', ready_mask: '0x02' },
        cans: { mode: 'c_hal', tx_pin: '', rx_pin: '', bitrate: 500000, hal_id: 0 },
        timers: { mode: 'c_hal', pin: '', freq_hz: 1000, hal_id: 0 },
        dacs: { mode: 'c_hal', pin: '', hal_id: 0 },
      };
      next[section][name] = { ...(defaults[section] || { mode: 'c_hal' }), ...(action.initial || {}) };
      return next;
    }
    case 'updatePeripheral': {
      const entry = next[action.section]?.[action.name];
      if (!entry) return next;
      entry[action.field] = action.value;
      return next;
    }
    case 'deletePeripheral': {
      if (next[action.section]) delete next[action.section][action.name];
      return next;
    }
    case 'addExtern': {
      const name = String(action.name || '').trim();
      if (!name) return next;
      if (!Array.isArray(next.extern_symbols)) next.extern_symbols = [];
      const params = Array.isArray(action.params)
        ? action.params.filter((t) => SIZED_TYPES.has(t))
        : String(action.params || '')
            .split(',')
            .map((s) => s.trim())
            .filter((t) => SIZED_TYPES.has(t));
      const ret = SIZED_TYPES.has(action.ret) ? action.ret : 'void';
      next.extern_symbols.push({ name, params, ret });
      return next;
    }
    case 'deleteExtern': {
      if (Array.isArray(next.extern_symbols)) {
        next.extern_symbols.splice(Number(action.index), 1);
      }
      return next;
    }
    case 'assignCatalogPin': {
      // Quick-assign from clicking a pin directly on the interactive SVG chip!
      const phys = String(action.pin || '').trim();
      if (!phys) return next;
      const role = action.role;
      const logical = String(action.logicalName || phys).trim();
      if (role === 'unassign') {
        const key = phys.toUpperCase();
        for (const [k, p] of Object.entries(next.pins || {})) {
          if (String(p?.pin || '').toUpperCase() === key) delete next.pins[k];
        }
        for (const sec of ['uarts', 'i2cs', 'spis', 'pwms', 'adcs', 'cans', 'timers', 'dacs']) {
          for (const entry of Object.values(next[sec] || {})) {
            for (const f of ['pin', 'tx_pin', 'rx_pin', 'sda_pin', 'scl_pin', 'sck_pin', 'mosi_pin', 'miso_pin', 'cs_pin']) {
              if (String(entry?.[f] || '').toUpperCase() === key) entry[f] = '';
            }
          }
        }
        return next;
      }
      if (role === 'gpio') {
        return applyMutation(next, catalogObj, { kind: 'addPin', name: logical, pin: phys });
      }
      const mapRole = {
        uart_tx: ['uarts', 'CONSOLE', 'tx_pin'],
        uart_rx: ['uarts', 'CONSOLE', 'rx_pin'],
        i2c_sda: ['i2cs', 'SENSOR_BUS', 'sda_pin'],
        i2c_scl: ['i2cs', 'SENSOR_BUS', 'scl_pin'],
        spi_sck: ['spis', 'FLASH_SPI', 'sck_pin'],
        spi_mosi: ['spis', 'FLASH_SPI', 'mosi_pin'],
        spi_miso: ['spis', 'FLASH_SPI', 'miso_pin'],
        spi_cs: ['spis', 'FLASH_SPI', 'cs_pin'],
        pwm: ['pwms', logical, 'pin'],
        adc: ['adcs', logical, 'pin'],
      }[role];
      if (mapRole) {
        const [sec, defaultName, field] = mapRole;
        const targetName = action.busName || Object.keys(next[sec] || {})[0] || defaultName;
        if (!next[sec]?.[targetName]) {
          const added = applyMutation(next, catalogObj, { kind: 'addPeripheral', section: sec, name: targetName });
          added[sec][targetName][field] = phys;
          return added;
        }
        next[sec][targetName][field] = phys;
      }
      return next;
    }
    case 'autoFixPinRegs': {
      if (!catalogObj || !Array.isArray(catalogObj.pins)) return next;
      for (const p of Object.values(next.pins || {})) {
        if ((p?.mode || 'mmio') !== 'mmio' || !p?.pin) continue;
        const cat = findCatalogPin(catalogObj, p.pin);
        if (!cat) continue;
        if (cat.base) p.base = cat.base;
        if (typeof cat.bit === 'number') p.bit = cat.bit;
      }
      return next;
    }
    default:
      return next;
  }
}

module.exports = {
  SIZED_TYPES,
  parseAddrValue,
  collectPinAssignments,
  detectPinConflicts,
  pinSupportsRole,
  getCompatiblePins,
  validateBoardMap,
  computeChipLayout,
  applyMutation,
};
