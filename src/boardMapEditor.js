const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function detectPinConflicts(mapObj) {
  const usage = new Map();
  const record = (pin, owner) => {
    const clean = String(pin || '').trim();
    if (!clean) return;
    const key = clean.toUpperCase();
    if (!usage.has(key)) usage.set(key, { pin: clean, owners: [] });
    usage.get(key).owners.push(owner);
  };

  for (const [name, p] of Object.entries(mapObj?.pins || {})) {
    record(p?.pin, `Pin.${name}`);
  }
  for (const [name, u] of Object.entries(mapObj?.uarts || {})) {
    record(u?.tx_pin, `Uart.${name}.tx`);
    record(u?.rx_pin, `Uart.${name}.rx`);
  }
  for (const [name, b] of Object.entries(mapObj?.i2cs || {})) {
    record(b?.sda_pin, `I2c.${name}.sda`);
    record(b?.scl_pin, `I2c.${name}.scl`);
  }
  for (const [name, s] of Object.entries(mapObj?.spis || {})) {
    record(s?.sck_pin, `Spi.${name}.sck`);
    record(s?.mosi_pin, `Spi.${name}.mosi`);
    record(s?.miso_pin, `Spi.${name}.miso`);
    record(s?.cs_pin, `Spi.${name}.cs`);
  }
  for (const [name, pw] of Object.entries(mapObj?.pwms || {})) {
    record(pw?.pin, `Pwm.${name}`);
  }
  for (const [name, ad] of Object.entries(mapObj?.adcs || {})) {
    record(ad?.pin, `Adc.${name}`);
  }
  if (mapObj?.usb?.enabled) {
    record(mapObj.usb.dp_pin, 'USB.D+');
    record(mapObj.usb.dm_pin, 'USB.D-');
  }

  const conflicts = [];
  for (const entry of usage.values()) {
    if (entry.owners.length > 1) {
      conflicts.push({ pin: entry.pin, owners: entry.owners });
    }
  }
  return conflicts;
}

function loadCatalogForMap(mapFilePath, mapObj) {
  if (!mapFilePath) return null;
  const dir = path.dirname(mapFilePath);
  const candidates = [];
  if (mapObj && typeof mapObj.catalog === 'string' && mapObj.catalog.trim()) {
    candidates.push(path.resolve(dir, mapObj.catalog));
  }
  candidates.push(path.join(dir, 'board.catalog.json'));
  for (const cand of candidates) {
    try {
      if (fs.existsSync(cand)) {
        return JSON.parse(fs.readFileSync(cand, 'utf8'));
      }
    } catch (_) {
      // Ignore malformed catalog and fall back to free-text pin fields
    }
  }
  return null;
}

function renderBoardMapHtml(nonce, mapObj, catalogObj, conflicts) {
  const safeJson = JSON.stringify({
    map: mapObj || { schema_version: 1, target: 'thumb-freestanding-eabi' },
    catalog: catalogObj || null,
    conflicts: conflicts || [],
  }).replace(/</g, '\\u003c');

  const boardTitle = escapeHtml(mapObj?.name || catalogObj?.board || 'Board Map');
  const mcuBadge = escapeHtml(catalogObj?.mcu || mapObj?.cpu || mapObj?.target || 'MCU');
  const flashKb = mapObj?.memory?.flash_kb || catalogObj?.flash_kb || '?';
  const ramKb = mapObj?.memory?.ram_kb || catalogObj?.ram_kb || '?';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>KiranaLang Board Map — ${boardTitle}</title>
<style>
  :root {
    --bg: var(--vscode-editor-background, #1e1e1e);
    --fg: var(--vscode-editor-foreground, #d4d4d4);
    --panel: var(--vscode-sideBar-background, #252526);
    --border: var(--vscode-panel-border, #3c3c3c);
    --accent: var(--vscode-button-background, #0e639c);
    --accent-fg: var(--vscode-button-foreground, #ffffff);
    --input-bg: var(--vscode-input-background, #3c3c3c);
    --input-fg: var(--vscode-input-foreground, #cccccc);
    --warn-bg: rgba(245, 158, 11, 0.16);
    --warn-border: #f59e0b;
    --ok-bg: rgba(16, 185, 129, 0.14);
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px 20px; font-family: var(--vscode-font-family, sans-serif); background: var(--bg); color: var(--fg); font-size: 13px; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
  .title-wrap h1 { margin: 0; font-size: 18px; }
  .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .badge { background: var(--panel); border: 1px solid var(--border); border-radius: 999px; padding: 2px 10px; font-size: 11px; }
  .actions { display: flex; gap: 8px; }
  button { background: var(--accent); color: var(--accent-fg); border: none; border-radius: 4px; padding: 6px 12px; cursor: pointer; font-size: 12px; }
  button.secondary { background: var(--panel); color: var(--fg); border: 1px solid var(--border); }
  button.danger { background: #b91c1c; color: #fff; padding: 4px 8px; }
  .conflict-box { margin: 12px 0; padding: 10px 12px; border-radius: 6px; border: 1px solid var(--warn-border); background: var(--warn-bg); }
  .ok-box { margin: 12px 0; padding: 8px 12px; border-radius: 6px; border: 1px solid #10b981; background: var(--ok-bg); font-size: 12px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 14px 0 12px; border-bottom: 1px solid var(--border); }
  .tab { background: transparent; color: var(--fg); border: 1px solid transparent; border-bottom: none; border-radius: 4px 4px 0 0; padding: 7px 14px; opacity: 0.78; }
  .tab.active { background: var(--panel); border-color: var(--border); opacity: 1; font-weight: 600; }
  .card { background: var(--panel); border: 1px solid var(--border); border-radius: 6px; padding: 14px; margin-bottom: 14px; }
  .card h2 { margin: 0 0 10px; font-size: 14px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 11px; opacity: 0.9; }
  input, select { background: var(--input-bg); color: var(--input-fg); border: 1px solid var(--border); border-radius: 4px; padding: 5px 8px; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--border); font-size: 12px; }
  th { opacity: 0.8; font-weight: 600; }
  .pin-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; margin-top: 8px; }
  .pin-chip { padding: 6px 8px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); font-size: 11px; }
  .pin-chip.used { border-color: #10b981; }
  .pin-chip.conflict { border-color: #f59e0b; background: var(--warn-bg); }
  .muted { opacity: 0.7; font-size: 11px; }
</style>
</head>
<body>
  <header>
    <div class="title-wrap">
      <h1>KiranaLang Visual Pin-Mux &amp; Board Map — <span id="hdrName">${boardTitle}</span></h1>
      <div class="badges">
        <span class="badge">MCU: ${mcuBadge}</span>
        <span class="badge">Flash: ${flashKb} KB</span>
        <span class="badge">RAM: ${ramKb} KB</span>
        <span class="badge">0-Byte Unused Pruning</span>
      </div>
    </div>
    <div class="actions">
      <button class="secondary" id="btnRaw">Open Raw JSON</button>
      <button id="btnBuild">Build Embedded Firmware</button>
    </div>
  </header>

  <div id="conflictBanner"></div>

  <div class="tabs">
    <button class="tab active" data-tab="overview">Overview &amp; RTOS</button>
    <button class="tab" data-tab="pins">GPIO Pins</button>
    <button class="tab" data-tab="buses">UART / I2C / SPI</button>
    <button class="tab" data-tab="analog">PWM / ADC / Delay</button>
    <button class="tab" data-tab="radio">USB / Wi-Fi / BLE</button>
    <button class="tab" data-tab="catalog">Chip Pinout Catalog</button>
  </div>

  <div id="content"></div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let state = ${safeJson};
  let activeTab = 'overview';

  function commit() {
    vscode.postMessage({ type: 'update', map: state.map });
    render();
  }

  function pinOptionsHtml(current) {
    const pins = (state.catalog && Array.isArray(state.catalog.pins)) ? state.catalog.pins : [];
    if (!pins.length) return '';
    return pins.map((p) => '<option value="' + p.pin + '"' + (p.pin === current ? ' selected' : '') + '>' + p.pin + ' (' + (p.functions || []).slice(0, 3).join(', ') + ')</option>').join('');
  }

  function computeConflicts(map) {
    const usage = {};
    const add = (pin, who) => {
      if (!pin) return;
      const k = String(pin).trim().toUpperCase();
      if (!k) return;
      if (!usage[k]) usage[k] = { pin, owners: [] };
      usage[k].owners.push(who);
    };
    Object.entries(map.pins || {}).forEach(([n, p]) => add(p.pin, 'Pin.' + n));
    Object.entries(map.uarts || {}).forEach(([n, u]) => { add(u.tx_pin, 'Uart.' + n + '.tx'); add(u.rx_pin, 'Uart.' + n + '.rx'); });
    Object.entries(map.i2cs || {}).forEach(([n, b]) => { add(b.sda_pin, 'I2c.' + n + '.sda'); add(b.scl_pin, 'I2c.' + n + '.scl'); });
    Object.entries(map.spis || {}).forEach(([n, s]) => { add(s.sck_pin, 'Spi.' + n + '.sck'); add(s.mosi_pin, 'Spi.' + n + '.mosi'); add(s.miso_pin, 'Spi.' + n + '.miso'); add(s.cs_pin, 'Spi.' + n + '.cs'); });
    Object.entries(map.pwms || {}).forEach(([n, pw]) => add(pw.pin, 'Pwm.' + n));
    Object.entries(map.adcs || {}).forEach(([n, ad]) => add(ad.pin, 'Adc.' + n));
    if (map.usb && map.usb.enabled) { add(map.usb.dp_pin, 'USB.D+'); add(map.usb.dm_pin, 'USB.D-'); }
    return { usage, conflicts: Object.values(usage).filter((u) => u.owners.length > 1) };
  }

  function render() {
    const map = state.map;
    document.getElementById('hdrName').textContent = map.name || 'board';
    const { usage, conflicts } = computeConflicts(map);
    const banner = document.getElementById('conflictBanner');
    if (conflicts.length) {
      banner.innerHTML = '<div class="conflict-box"><strong>Pin Conflict Detected:</strong> ' +
        conflicts.map((c) => '<code>' + c.pin + '</code> shared by ' + c.owners.join(' &amp; ')).join(' | ') + '</div>';
    } else {
      banner.innerHTML = '<div class="ok-box">No pin conflicts detected. Unused pins &amp; peripherals compile to <strong>0 bytes</strong>.</div>';
    }

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });

    const root = document.getElementById('content');
    if (activeTab === 'overview') {
      const mem = map.memory || {};
      const rtos = map.rtos || { mode: 'bare_metal', tick_hz: 1000, heap_bytes: 0 };
      const fl = map.flash || {};
      root.innerHTML =
        '<div class="card"><h2>Target &amp; Compiler</h2><div class="grid">' +
          '<label>Board Name<input data-path="name" value="' + (map.name || '') + '" /></label>' +
          '<label>Zig Target Triple<input data-path="target" value="' + (map.target || '') + '" /></label>' +
          '<label>CPU Model<input data-path="cpu" value="' + (map.cpu || '') + '" /></label>' +
          '<label>Optimize<select data-path="optimize"><option value="ReleaseSmall"' + (map.optimize !== 'ReleaseFast' ? ' selected' : '') + '>ReleaseSmall</option><option value="ReleaseFast"' + (map.optimize === 'ReleaseFast' ? ' selected' : '') + '>ReleaseFast</option></select></label>' +
          '<label>Linker Script (.ld)<input data-path="linker_script" value="' + (map.linker_script || '') + '" /></label>' +
          '<label>Entry Symbol<input data-path="entry_symbol" value="' + (map.entry_symbol || '') + '" /></label>' +
        '</div></div>' +
        '<div class="card"><h2>Memory, Flasher &amp; RTOS</h2><div class="grid">' +
          '<label>Flash (KB)<input type="number" data-path="memory.flash_kb" value="' + (mem.flash_kb || 0) + '" /></label>' +
          '<label>RAM (KB)<input type="number" data-path="memory.ram_kb" value="' + (mem.ram_kb || 0) + '" /></label>' +
          '<label>Flasher Tool<input data-path="flash.tool" value="' + (fl.tool || '') + '" /></label>' +
          '<label>Flash Chip ID<input data-path="flash.chip" value="' + (fl.chip || '') + '" /></label>' +
          '<label>RTOS Mode<select data-path="rtos.mode"><option value="bare_metal"' + (rtos.mode === 'bare_metal' ? ' selected' : '') + '>Bare Metal (Zero RTOS)</option><option value="freertos"' + (rtos.mode === 'freertos' ? ' selected' : '') + '>FreeRTOS</option><option value="zephyr"' + (rtos.mode === 'zephyr' ? ' selected' : '') + '>Zephyr</option></select></label>' +
          '<label>RTOS Tick (Hz)<input type="number" data-path="rtos.tick_hz" value="' + (rtos.tick_hz || 1000) + '" /></label>' +
        '</div></div>';
    } else if (activeTab === 'pins') {
      const pins = map.pins || {};
      const rows = Object.entries(pins).map(([name, p]) =>
        '<tr>' +
          '<td><strong>' + name + '</strong></td>' +
          '<td><input data-pin="' + name + '" data-field="pin" value="' + (p.pin || '') + '" placeholder="e.g. PC13" /></td>' +
          '<td><select data-pin="' + name + '" data-field="mode"><option value="mmio"' + (p.mode !== 'c_hal' ? ' selected' : '') + '>mmio</option><option value="c_hal"' + (p.mode === 'c_hal' ? ' selected' : '') + '>c_hal</option></select></td>' +
          '<td><input data-pin="' + name + '" data-field="base" value="' + (p.base || '0x0') + '" /></td>' +
          '<td><input type="number" min="0" max="31" data-pin="' + name + '" data-field="bit" value="' + (p.bit ?? 0) + '" style="width:64px" /></td>' +
          '<td><select data-pin="' + name + '" data-field="active_low"><option value="false"' + (!p.active_low ? ' selected' : '') + '>false</option><option value="true"' + (p.active_low ? ' selected' : '') + '>true</option></select></td>' +
          '<td><button class="danger" data-del-pin="' + name + '">Remove</button></td>' +
        '</tr>'
      ).join('');
      root.innerHTML =
        '<div class="card"><h2>GPIO Pin Bindings (<code>Pin("NAME")</code>)</h2>' +
        '<div style="display:flex;gap:8px;margin-bottom:8px;"><input id="newPinName" placeholder="Logical name (e.g. RELAY)" /><input id="newPinPhys" placeholder="Physical pin (e.g. PB1)" /><button id="btnAddPin">+ Add Pin</button></div>' +
        '<table><thead><tr><th>Logical Name</th><th>Physical Pin</th><th>Mode</th><th>Base Addr</th><th>Bit</th><th>Active Low</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    } else if (activeTab === 'buses') {
      const renderBus = (title, kind, obj, fields) => {
        const rows = Object.entries(obj || {}).map(([n, b]) =>
          '<tr><td><strong>' + n + '</strong></td>' +
          fields.map((f) => '<td><input data-bus="' + kind + '" data-bname="' + n + '" data-field="' + f + '" value="' + (b[f] ?? '') + '" /></td>').join('') +
          '</tr>'
        ).join('');
        return '<div class="card"><h2>' + title + '</h2><table><thead><tr><th>Name</th>' + fields.map((f) => '<th>' + f + '</th>').join('') + '</tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="muted">None configured</td></tr>') + '</tbody></table></div>';
      };
      root.innerHTML =
        renderBus('UART Serial Buses (Uart("NAME"))', 'uarts', map.uarts, ['mode', 'tx_pin', 'rx_pin', 'baud', 'base']) +
        renderBus('I2C Buses (I2c("NAME"))', 'i2cs', map.i2cs, ['mode', 'sda_pin', 'scl_pin', 'freq_hz', 'base']) +
        renderBus('SPI Buses (Spi("NAME"))', 'spis', map.spis, ['mode', 'sck_pin', 'mosi_pin', 'miso_pin', 'cs_pin']);
    } else if (activeTab === 'analog') {
      const d = map.delay || { mode: 'busy_wait', cpu_hz: 16000000 };
      const pwmRows = Object.entries(map.pwms || {}).map(([n, p]) => '<tr><td><strong>' + n + '</strong></td><td>' + (p.pin || '-') + '</td><td>' + (p.freq_hz || 1000) + ' Hz</td><td>' + (p.mode || 'mmio') + '</td></tr>').join('');
      const adcRows = Object.entries(map.adcs || {}).map(([n, a]) => '<tr><td><strong>' + n + '</strong></td><td>' + (a.pin || '-') + '</td><td>' + (a.bits || 12) + '-bit</td><td>' + (a.mode || 'mmio') + '</td></tr>').join('');
      root.innerHTML =
        '<div class="card"><h2>Delay Configuration</h2><div class="grid">' +
          '<label>Delay Mode<select data-path="delay.mode"><option value="busy_wait"' + (d.mode !== 'c_hal' ? ' selected' : '') + '>busy_wait</option><option value="c_hal"' + (d.mode === 'c_hal' ? ' selected' : '') + '>c_hal</option></select></label>' +
          '<label>CPU Frequency (Hz)<input type="number" data-path="delay.cpu_hz" value="' + (d.cpu_hz || 16000000) + '" /></label>' +
        '</div></div>' +
        '<div class="card"><h2>PWM Channels</h2><table><thead><tr><th>Name</th><th>Pin</th><th>Frequency</th><th>Mode</th></tr></thead><tbody>' + (pwmRows || '<tr><td colspan="4" class="muted">None</td></tr>') + '</tbody></table></div>' +
        '<div class="card"><h2>ADC Channels</h2><table><thead><tr><th>Name</th><th>Pin</th><th>Resolution</th><th>Mode</th></tr></thead><tbody>' + (adcRows || '<tr><td colspan="4" class="muted">None</td></tr>') + '</tbody></table></div>';
    } else if (activeTab === 'radio') {
      const usb = map.usb || { enabled: false, stack: 'tinyusb', classes: ['cdc'] };
      const wifi = map.wifi || { enabled: false, stack: 'none', mode: 'sta' };
      const ble = map.ble || { enabled: false, stack: 'none', role: 'peripheral' };
      root.innerHTML =
        '<div class="card"><h2>USB (TinyUSB / Native)</h2><div class="grid">' +
          '<label>Enabled<select data-bool="usb.enabled"><option value="false"' + (!usb.enabled ? ' selected' : '') + '>false</option><option value="true"' + (usb.enabled ? ' selected' : '') + '>true</option></select></label>' +
          '<label>Stack<select data-path="usb.stack"><option value="tinyusb"' + (usb.stack === 'tinyusb' ? ' selected' : '') + '>tinyusb</option><option value="vendor"' + (usb.stack === 'vendor' ? ' selected' : '') + '>vendor</option><option value="none"' + (usb.stack === 'none' ? ' selected' : '') + '>none</option></select></label>' +
          '<label>D+ Pin<input data-path="usb.dp_pin" value="' + (usb.dp_pin || '') + '" /></label>' +
          '<label>D- Pin<input data-path="usb.dm_pin" value="' + (usb.dm_pin || '') + '" /></label>' +
        '</div></div>' +
        '<div class="card"><h2>Wi-Fi &amp; BLE Radio Stacks</h2><div class="grid">' +
          '<label>Wi-Fi Enabled<select data-bool="wifi.enabled"><option value="false"' + (!wifi.enabled ? ' selected' : '') + '>false</option><option value="true"' + (wifi.enabled ? ' selected' : '') + '>true</option></select></label>' +
          '<label>Wi-Fi Stack<select data-path="wifi.stack"><option value="none"' + (wifi.stack === 'none' ? ' selected' : '') + '>none</option><option value="esp_idf"' + (wifi.stack === 'esp_idf' ? ' selected' : '') + '>esp_idf</option><option value="cyw43"' + (wifi.stack === 'cyw43' ? ' selected' : '') + '>cyw43</option><option value="zephyr"' + (wifi.stack === 'zephyr' ? ' selected' : '') + '>zephyr</option></select></label>' +
          '<label>BLE Enabled<select data-bool="ble.enabled"><option value="false"' + (!ble.enabled ? ' selected' : '') + '>false</option><option value="true"' + (ble.enabled ? ' selected' : '') + '>true</option></select></label>' +
          '<label>BLE Stack<select data-path="ble.stack"><option value="none"' + (ble.stack === 'none' ? ' selected' : '') + '>none</option><option value="nimble"' + (ble.stack === 'nimble' ? ' selected' : '') + '>nimble</option><option value="zephyr"' + (ble.stack === 'zephyr' ? ' selected' : '') + '>zephyr</option><option value="softdevice"' + (ble.stack === 'softdevice' ? ' selected' : '') + '>softdevice</option></select></label>' +
        '</div></div>';
    } else if (activeTab === 'catalog') {
      const cat = state.catalog;
      if (!cat || !Array.isArray(cat.pins)) {
        root.innerHTML = '<div class="card"><h2>Chip Pinout Catalog</h2><p class="muted">No sibling <code>board.catalog.json</code> found next to this board map. Add one (see <code>kirana-embedded/boards/</code>) to visualize every physical MCU pin and alternate function.</p></div>';
      } else {
        const chips = cat.pins.map((p) => {
          const u = usage[String(p.pin).toUpperCase()];
          const cls = u ? (u.owners.length > 1 ? 'pin-chip conflict' : 'pin-chip used') : 'pin-chip';
          return '<div class="' + cls + '"><strong>' + p.pin + '</strong> <span class="muted">(' + p.port + ':' + p.bit + ')</span>' +
            '<div class="muted">' + (p.functions || []).join(' · ') + '</div>' +
            (u ? '<div style="margin-top:3px;font-weight:600;">→ ' + u.owners.join(', ') + '</div>' : '') +
            '</div>';
        }).join('');
        root.innerHTML = '<div class="card"><h2>' + cat.mcu + ' (' + cat.package + ' · ' + cat.architecture + ')</h2><div class="pin-grid">' + chips + '</div></div>';
      }
    }

    bindInputs();
  }

  function setNested(obj, dotPath, val) {
    const parts = dotPath.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }

  function bindInputs() {
    document.querySelectorAll('[data-path]').forEach((el) => {
      el.onchange = () => {
        const v = el.type === 'number' ? Number(el.value || 0) : el.value;
        setNested(state.map, el.dataset.path, v);
        commit();
      };
    });
    document.querySelectorAll('[data-bool]').forEach((el) => {
      el.onchange = () => {
        setNested(state.map, el.dataset.bool, el.value === 'true');
        commit();
      };
    });
    document.querySelectorAll('[data-pin]').forEach((el) => {
      el.onchange = () => {
        const p = state.map.pins[el.dataset.pin];
        if (!p) return;
        const f = el.dataset.field;
        p[f] = f === 'bit' ? Number(el.value || 0) : (f === 'active_low' ? el.value === 'true' : el.value);
        commit();
      };
    });
    document.querySelectorAll('[data-del-pin]').forEach((btn) => {
      btn.onclick = () => {
        delete state.map.pins[btn.dataset.delPin];
        commit();
      };
    });
    document.querySelectorAll('[data-bus]').forEach((el) => {
      el.onchange = () => {
        const grp = state.map[el.dataset.bus];
        if (!grp || !grp[el.dataset.bname]) return;
        const f = el.dataset.field;
        grp[el.dataset.bname][f] = (f === 'baud' || f === 'freq_hz') ? Number(el.value || 0) : el.value;
        commit();
      };
    });
    const addBtn = document.getElementById('btnAddPin');
    if (addBtn) {
      addBtn.onclick = () => {
        const name = (document.getElementById('newPinName').value || '').trim();
        const phys = (document.getElementById('newPinPhys').value || '').trim();
        if (!name) return;
        if (!state.map.pins) state.map.pins = {};
        const catPin = (state.catalog?.pins || []).find((p) => p.pin.toUpperCase() === phys.toUpperCase());
        state.map.pins[name] = {
          mode: 'mmio',
          pin: phys || (catPin ? catPin.pin : ''),
          base: catPin ? catPin.base : '0x40020000',
          dir_reg: '0x00',
          read_reg: '0x14',
          set_reg: '0x18',
          clear_reg: '0x18',
          bit: catPin ? catPin.bit : 0,
          active_low: false,
        };
        commit();
      };
    }
  }

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.onclick = () => { activeTab = btn.dataset.tab; render(); };
  });
  document.getElementById('btnRaw').onclick = () => vscode.postMessage({ type: 'openRaw' });
  document.getElementById('btnBuild').onclick = () => vscode.postMessage({ type: 'buildFirmware' });

  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'sync') {
      state.map = event.data.map;
      state.catalog = event.data.catalog;
      render();
    }
  });

  render();
</script>
</body>
</html>`;
}

class KiranaBoardMapEditorProvider {
  constructor(context, onBuildEmbedded) {
    this.context = context;
    this.onBuildEmbedded = onBuildEmbedded;
  }

  async resolveCustomTextEditor(document, webviewPanel) {
    webviewPanel.webview.options = { enableScripts: true };
    const nonce = crypto.randomBytes(16).toString('hex');

    const parseDoc = () => {
      try {
        return JSON.parse(document.getText());
      } catch (_) {
        return { schema_version: 1, name: path.basename(document.fileName), target: 'thumb-freestanding-eabi' };
      }
    };

    const initialMap = parseDoc();
    const initialCatalog = loadCatalogForMap(document.fileName, initialMap);
    webviewPanel.webview.html = renderBoardMapHtml(
      nonce,
      initialMap,
      initialCatalog,
      detectPinConflicts(initialMap)
    );

    let applyingFromWebview = false;
    const changeSub = vscode.workspace.onDidChangeTextDocument((e) => {
      if (applyingFromWebview || e.document.uri.toString() !== document.uri.toString()) return;
      const nextMap = parseDoc();
      webviewPanel.webview.postMessage({
        type: 'sync',
        map: nextMap,
        catalog: loadCatalogForMap(document.fileName, nextMap),
      });
    });

    webviewPanel.onDidDispose(() => changeSub.dispose());

    webviewPanel.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'update' && msg.map) {
        applyingFromWebview = true;
        try {
          const text = JSON.stringify(msg.map, null, 2) + '\n';
          const edit = new vscode.WorkspaceEdit();
          edit.replace(
            document.uri,
            new vscode.Range(0, 0, document.lineCount, 0),
            text
          );
          await vscode.workspace.applyEdit(edit);
        } finally {
          applyingFromWebview = false;
        }
      } else if (msg.type === 'openRaw') {
        await vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
      } else if (msg.type === 'buildFirmware' && typeof this.onBuildEmbedded === 'function') {
        await this.onBuildEmbedded(document.fileName);
      }
    });
  }
}

function registerBoardMapEditor(context, onBuildEmbedded) {
  if (!vscode) return;
  const provider = new KiranaBoardMapEditorProvider(context, onBuildEmbedded);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider('kirana.boardMapEditor', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );
}

module.exports = {
  detectPinConflicts,
  loadCatalogForMap,
  renderBoardMapHtml,
  registerBoardMapEditor,
};
