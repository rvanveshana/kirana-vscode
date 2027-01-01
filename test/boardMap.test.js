'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const validator = require('../src/boardMapValidator');
const editor = require('../src/boardMapEditor');

const STM32_CATALOG = {
  schema_version: 1,
  board: 'stm32f411_blackpill',
  mcu: 'STM32F411CEU6',
  package: 'UFQFPN48',
  architecture: 'ARM Cortex-M4F',
  flash_kb: 512,
  ram_kb: 128,
  max_clock_hz: 100000000,
  pins: [
    { pin: 'PA0',  port: 'GPIOA', base: '0x40020000', bit: 0,  functions: ['GPIO', 'ADC1_IN0', 'USER_BTN'] },
    { pin: 'PA2',  port: 'GPIOA', base: '0x40020000', bit: 2,  functions: ['GPIO', 'ADC1_IN2', 'USART2_TX'] },
    { pin: 'PA3',  port: 'GPIOA', base: '0x40020000', bit: 3,  functions: ['GPIO', 'ADC1_IN3', 'USART2_RX'] },
    { pin: 'PA4',  port: 'GPIOA', base: '0x40020000', bit: 4,  functions: ['GPIO', 'SPI1_NSS'] },
    { pin: 'PA5',  port: 'GPIOA', base: '0x40020000', bit: 5,  functions: ['GPIO', 'SPI1_SCK'] },
    { pin: 'PA6',  port: 'GPIOA', base: '0x40020000', bit: 6,  functions: ['GPIO', 'SPI1_MISO', 'TIM3_CH1'] },
    { pin: 'PA7',  port: 'GPIOA', base: '0x40020000', bit: 7,  functions: ['GPIO', 'SPI1_MOSI', 'TIM3_CH2'] },
    { pin: 'PA8',  port: 'GPIOA', base: '0x40020000', bit: 8,  functions: ['GPIO', 'TIM1_CH1'] },
    { pin: 'PA9',  port: 'GPIOA', base: '0x40020000', bit: 9,  functions: ['GPIO', 'USART1_TX'] },
    { pin: 'PA10', port: 'GPIOA', base: '0x40020000', bit: 10, functions: ['GPIO', 'USART1_RX'] },
    { pin: 'PA11', port: 'GPIOA', base: '0x40020000', bit: 11, functions: ['GPIO', 'USB_DM'] },
    { pin: 'PA12', port: 'GPIOA', base: '0x40020000', bit: 12, functions: ['GPIO', 'USB_DP'] },
    { pin: 'PB6',  port: 'GPIOB', base: '0x40020400', bit: 6,  functions: ['GPIO', 'I2C1_SCL', 'USART1_TX'] },
    { pin: 'PB7',  port: 'GPIOB', base: '0x40020400', bit: 7,  functions: ['GPIO', 'I2C1_SDA', 'USART1_RX'] },
    { pin: 'PC13', port: 'GPIOC', base: '0x40020800', bit: 13, functions: ['GPIO', 'ONBOARD_LED'] },
    { pin: 'PC14', port: 'GPIOC', base: '0x40020800', bit: 14, functions: ['GPIO', 'OSC32_IN'] },
    { pin: 'PC15', port: 'GPIOC', base: '0x40020800', bit: 15, functions: ['GPIO', 'OSC32_OUT'] },
  ],
};

const RP2040_CATALOG = {
  schema_version: 1,
  board: 'rp2040_pico',
  mcu: 'RP2040',
  package: 'DIP40',
  architecture: 'Dual ARM Cortex-M0+',
  flash_kb: 2048,
  ram_kb: 264,
  max_clock_hz: 133000000,
  pins: [
    { pin: 'GP0',  port: 'SIO', base: '0xD0000000', bit: 0,  functions: ['GPIO', 'UART0_TX', 'I2C0_SDA'] },
    { pin: 'GP1',  port: 'SIO', base: '0xD0000000', bit: 1,  functions: ['GPIO', 'UART0_RX', 'I2C0_SCL'] },
    { pin: 'GP25', port: 'SIO', base: '0xD0000000', bit: 25, functions: ['GPIO', 'ONBOARD_LED', 'PWM4_B'] },
    { pin: 'GP26', port: 'SIO', base: '0xD0000000', bit: 26, functions: ['GPIO', 'ADC0'] },
  ],
};

function makeValidStm32Map() {
  return {
    schema_version: 1,
    name: 'stm32f411_blackpill',
    target: 'thumb-freestanding-eabi',
    cpu: 'cortex_m4',
    memory: { flash_kb: 512, ram_kb: 128 },
    clock: { sysclk_hz: 100000000 },
    pins: {
      LED: { mode: 'mmio', pin: 'PC13', base: '0x40020800', bit: 13, active_low: true },
      BTN: { mode: 'mmio', pin: 'PA0', base: '0x40020000', bit: 0, active_low: true },
    },
    uarts: { CONSOLE: { mode: 'mmio', tx_pin: 'PA9', rx_pin: 'PA10', baud: 115200 } },
    i2cs: { SENSOR_BUS: { mode: 'mmio', scl_pin: 'PB6', sda_pin: 'PB7', freq_hz: 400000 } },
    spis: { FLASH_SPI: { mode: 'mmio', sck_pin: 'PA5', miso_pin: 'PA6', mosi_pin: 'PA7', cs_pin: 'PA4' } },
    pwms: { MOTOR_PWM: { mode: 'mmio', pin: 'PA8', freq_hz: 20000 } },
    adcs: { TEMP_ADC: { mode: 'mmio', pin: 'PA2', bits: 12 } },
    usb: { enabled: true, stack: 'tinyusb', dp_pin: 'PA12', dm_pin: 'PA11' },
    extern_symbols: [{ name: 'khal_crc8', params: ['u8', 'u8'], ret: 'u8' }],
  };
}

test('validator (no catalog): emits non-blocking info and still validates schema, conflicts, bits, c_hal, externs', () => {
  const clean = makeValidStm32Map();
  const resClean = validator.validateBoardMap(clean, null);
  assert.equal(resClean.errorCount, 0);
  assert.equal(resClean.warningCount, 0);
  assert.equal(resClean.infoCount, 1);
  assert.equal(resClean.diagnostics[0].code, 'CAT-MISSING');

  const broken = {
    schema_version: 2,
    target: '',
    pins: {
      BAD_BIT: { mode: 'mmio', pin: 'PA5', base: 'NOT_HEX', bit: 42 },
      BAD_HAL: { mode: 'c_hal', pin: 'PA5' },
    },
    extern_symbols: [
      { name: 'dup_fn', params: ['bad_type'], ret: 'void' },
      { name: 'dup_fn', params: ['u8'], ret: 'bad_ret' },
    ],
  };
  const res = validator.validateBoardMap(broken, null);
  const codes = new Set(res.diagnostics.map((d) => d.code));
  assert.ok(codes.has('MAP-002'));
  assert.ok(codes.has('MAP-003'));
  assert.ok(codes.has('PIN-002'));
  assert.ok(codes.has('PIN-003'));
  assert.ok(codes.has('PIN-004'));
  assert.ok(codes.has('PIN-CONFLICT'));
  assert.ok(codes.has('EXT-002'));
  assert.ok(codes.has('EXT-003'));
  assert.ok(codes.has('EXT-004'));
});

test('validator (with catalog): passes valid board, catches unknown pins, bad alternate functions, over-spec memory/clock, and auto-fixes registers', () => {
  const validRes = validator.validateBoardMap(makeValidStm32Map(), STM32_CATALOG);
  assert.equal(validRes.errorCount, 0);
  assert.equal(validRes.warningCount, 0);
  assert.equal(validRes.infoCount, 0);

  const invalid = makeValidStm32Map();
  invalid.memory.flash_kb = 1024; // exceeds 512 KB
  invalid.clock.sysclk_hz = 200000000; // exceeds 100 MHz
  invalid.uarts.CONSOLE.tx_pin = 'PC13'; // PC13 does not support UART TX!
  invalid.adcs.TEMP_ADC.pin = 'PA99'; // unknown pin!
  invalid.pins.LED.base = '0x40020000'; // wrong base (catalog has 0x40020800)
  invalid.pins.LED.bit = 5; // wrong bit (catalog has 13)

  const res = validator.validateBoardMap(invalid, STM32_CATALOG);
  const codes = new Set(res.diagnostics.map((d) => d.code));
  assert.ok(codes.has('CAT-MEM'));
  assert.ok(codes.has('CAT-CLK'));
  assert.ok(codes.has('CAT-AF'));
  assert.ok(codes.has('CAT-PIN'));
  assert.ok(codes.has('CAT-REG'));
  assert.ok(codes.has('CAT-BIT'));
  assert.equal(res.fixableCount, 2);

  // Check valid pin hint is included in CAT-AF diagnostic
  const afDiag = res.diagnostics.find((d) => d.code === 'CAT-AF');
  assert.ok(afDiag.message.includes('PA9'), `expected valid UART TX pin hint in: ${afDiag.message}`);

  // Auto-fix repairs CAT-REG & CAT-BIT cleanly
  const fixed = validator.applyMutation(invalid, STM32_CATALOG, { kind: 'autoFixPinRegs' });
  assert.equal(fixed.pins.LED.base, '0x40020800');
  assert.equal(fixed.pins.LED.bit, 13);
  const afterFix = validator.validateBoardMap(fixed, STM32_CATALOG);
  assert.equal(afterFix.fixableCount, 0);
});

test('mutations: full CRUD for GPIO, UART/I2C/SPI/PWM/ADC, Externs, RTOS/Radio, and click-on-chip quick assign', () => {
  let map = makeValidStm32Map();

  // Add GPIO pin -> auto-fills base & bit from STM32 catalog
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'addPin', name: 'RELAY', pin: 'PC14' });
  assert.equal(map.pins.RELAY.base, '0x40020800');
  assert.equal(map.pins.RELAY.bit, 14);

  // Update GPIO pin -> changing physical pin updates base & bit automatically
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'updatePin', name: 'RELAY', field: 'pin', value: 'PA3' });
  assert.equal(map.pins.RELAY.base, '0x40020000');
  assert.equal(map.pins.RELAY.bit, 3);

  // Delete GPIO pin
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'deletePin', name: 'RELAY' });
  assert.equal(map.pins.RELAY, undefined);

  // Add, update, delete peripheral bus
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'addPeripheral', section: 'uarts', name: 'GPS' });
  assert.equal(map.uarts.GPS.baud, 115200);
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'updatePeripheral', section: 'uarts', name: 'GPS', field: 'tx_pin', value: 'PA2' });
  assert.equal(map.uarts.GPS.tx_pin, 'PA2');
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'deletePeripheral', section: 'uarts', name: 'GPS' });
  assert.equal(map.uarts.GPS, undefined);

  // Add & delete extern symbol
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'addExtern', name: 'hal_wdt', params: 'u32, invalid_t', ret: 'bool' });
  assert.deepEqual(map.extern_symbols[1], { name: 'hal_wdt', params: ['u32'], ret: 'bool' });
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'deleteExtern', index: 1 });
  assert.equal(map.extern_symbols.length, 1);

  // Click-on-chip quick assign + unassign
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'assignCatalogPin', pin: 'PC15', role: 'gpio', logicalName: 'STATUS' });
  assert.equal(map.pins.STATUS.pin, 'PC15');
  assert.equal(map.pins.STATUS.bit, 15);
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'assignCatalogPin', pin: 'PC15', role: 'unassign' });
  assert.equal(map.pins.STATUS, undefined);

  // Nested RTOS / Radio setting
  map = validator.applyMutation(map, STM32_CATALOG, { kind: 'setField', path: 'rtos.mode', value: 'freertos' });
  assert.equal(map.rtos.mode, 'freertos');
});

test('chip layout: computes 2-sided DIP layout and 4-sided QFN layout with zero dropped pins', () => {
  const dip = validator.computeChipLayout(RP2040_CATALOG);
  assert.equal(dip.style, 'dip');
  assert.equal(dip.top.length, 0);
  assert.equal(dip.bottom.length, 0);
  assert.equal(dip.left.length + dip.right.length, RP2040_CATALOG.pins.length);

  const qfn = validator.computeChipLayout(STM32_CATALOG);
  assert.equal(qfn.style, 'qfn');
  const totalQfn = qfn.left.length + qfn.right.length + qfn.top.length + qfn.bottom.length;
  assert.equal(totalQfn, STM32_CATALOG.pins.length);
  assert.ok(qfn.left.length > 0 && qfn.right.length > 0 && qfn.bottom.length > 0);
});

test('loadCatalogForMap & renderBoardMapHtml: real filesystem catalog loading and CSP/XSS-safe visual UI', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kirana-map-test-'));
  try {
    const mapFile = path.join(tmpDir, 'board.map.json');
    const catFile = path.join(tmpDir, 'board.catalog.json');
    fs.writeFileSync(mapFile, JSON.stringify(makeValidStm32Map(), null, 2));
    assert.equal(editor.loadCatalogForMap(mapFile, makeValidStm32Map()), null);

    fs.writeFileSync(catFile, JSON.stringify(STM32_CATALOG, null, 2));
    const loaded = editor.loadCatalogForMap(mapFile, makeValidStm32Map());
    assert.equal(loaded.mcu, 'STM32F411CEU6');

    const mapWithHtml = makeValidStm32Map();
    mapWithHtml.name = 'board<script>evil()</script>';
    const val = validator.validateBoardMap(mapWithHtml, loaded);
    const html = editor.renderBoardMapHtml('testnonce99', mapWithHtml, loaded, val);
    assert.ok(html.includes("script-src 'nonce-testnonce99'"));
    assert.ok(!html.includes('<script>evil()</script>'));
    assert.ok(html.includes('chipCanvas'));
    assert.ok(html.includes('btnAutoFix'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('real kirana-embedded boards (when sibling repo exists): all 8 boards validate cleanly against their real catalogs', () => {
  const embeddedBoardsDir = path.resolve(__dirname, '..', '..', 'kirana-embedded', 'boards');
  if (!fs.existsSync(embeddedBoardsDir)) return;

  const findMaps = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...findMaps(full));
      else if (ent.name.endsWith('.map.json')) out.push(full);
    }
    return out;
  };

  const mapFiles = findMaps(embeddedBoardsDir);
  assert.ok(mapFiles.length >= 8, `expected >= 8 real board maps, found ${mapFiles.length}`);
  for (const mf of mapFiles) {
    const mapObj = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const catObj = editor.loadCatalogForMap(mf, mapObj);
    assert.ok(catObj, `expected catalog beside ${mf}`);
    const res = validator.validateBoardMap(mapObj, catObj);
    // Filter out intentional board-specific shared pins if any? No — assert 0 unexpected schema/catalog errors!
    const hardErrors = res.diagnostics.filter((d) => d.severity === 'error');
    assert.deepEqual(
      hardErrors,
      [],
      `Real board ${path.relative(embeddedBoardsDir, mf)} has catalog validation errors: ${JSON.stringify(hardErrors)}`
    );
  }
});
