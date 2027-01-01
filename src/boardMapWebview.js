'use strict';

const { computeChipLayout } = require('./boardMapValidator');

/**
 * Escapes HTML special characters (`&`, `<`, `>`, `"`, `'`) in untrusted text
 * before interpolating into webview markup.
 *
 * Coerces `null` and `undefined` to an empty string so callers can safely pass
 * optional metadata fields from `board.map.json` or `board.catalog.json`.
 *
 * @param {unknown} str - Raw value to escape for HTML text or attribute context.
 * @returns {string} HTML-entity-escaped string.
 *
 * @example
 * // Neutralizing malicious script tags inside a board name
 * escapeHtml('board<script>alert(1)</script>');
 * // => 'board&lt;script&gt;alert(1)&lt;/script&gt;'
 *
 * @example
 * // Safely handling nullish and quoted values
 * escapeHtml(null);           // => ''
 * escapeHtml('Pin "LED" & 1'); // => 'Pin &quot;LED&quot; &amp; 1'
 */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders the complete self-contained HTML document for the Visual Pin-Mux &
 * Board Map Custom Editor webview.
 *
 * Enforces a strict Content-Security-Policy (`default-src 'none'; style-src
 * 'unsafe-inline'; script-src 'nonce-<nonce>'`) and escapes both HTML title
 * text and `<` characters inside the serialized JSON bootstrap payload
 * (`\u003c`) to prevent XSS from untrusted `*.map.json` files.
 *
 * When `catalogObj` is provided, renders the interactive 2-sided DIP or
 * 4-sided QFN SVG chip pane alongside the tabbed inspector (`GPIO`, `Buses`,
 * `PWM / ADC`, `Radio / RTOS`, `Build / Externs`, `Issues`). When `catalogObj`
 * is `null`, collapses the chip pane and displays the non-blocking Link
 * Catalog banner in full-width editing mode.
 *
 * @param {string} nonce - Per-panel random hex nonce matching the CSP `script-src` directive.
 * @param {object | null | undefined} mapObj - Parsed `board.map.json` state.
 * @param {object | null | undefined} catalogObj - Optional parsed `board.catalog.json` datasheet.
 * @param {object | null | undefined} validation - Output of {@link validateBoardMap}.
 * @returns {string} Complete HTML document string assigned to `webviewPanel.webview.html`.
 *
 * @example
 * // Rendering with a linked STM32 catalog and live validation results
 * const validation = validateBoardMap(mapObj, stm32Catalog);
 * const html = renderBoardMapHtml(crypto.randomBytes(16).toString('hex'), mapObj, stm32Catalog, validation);
 *
 * @example
 * // Rendering in catalog-free full-width mode
 * const html = renderBoardMapHtml('nonce123', customMap, null, validateBoardMap(customMap, null));
 */
function renderBoardMapHtml(nonce, mapObj, catalogObj, validation) {
  const layout = catalogObj ? computeChipLayout(catalogObj) : null;
  const payload = JSON.stringify({
    map: mapObj || { schema_version: 1, target: 'thumb-freestanding-eabi' },
    catalog: catalogObj || null,
    layout,
    validation: validation || { diagnostics: [], errorCount: 0, warningCount: 0, infoCount: 0, fixableCount: 0, usageByPin: {} },
  }).replace(/</g, '\\u003c');

  const title = escapeHtml(mapObj?.name || catalogObj?.board || 'Board Map');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>KiranaLang Pin-Mux — ${title}</title>
<style>
  :root {
    --bg: var(--vscode-editor-background, #18181b);
    --fg: var(--vscode-editor-foreground, #e4e4e7);
    --panel: var(--vscode-sideBar-background, #202024);
    --border: var(--vscode-panel-border, #333338);
    --accent: var(--vscode-button-background, #0ea5e9);
    --accent-fg: var(--vscode-button-foreground, #ffffff);
    --in-bg: var(--vscode-input-background, #2a2a30);
    --in-fg: var(--vscode-input-foreground, #f4f4f5);
    --muted: var(--vscode-descriptionForeground, #9ca3af);
    --err: #ef4444;
    --warn: #f59e0b;
    --ok: #10b981;
    --info: #38bdf8;
    --c-gpio: #10b981;
    --c-uart: #38bdf8;
    --c-i2c: #a855f7;
    --c-spi: #f59e0b;
    --c-pwm: #ec4899;
    --c-adc: #06b6d4;
    --c-usb: #f97316;
    --c-can: #eab308;
    --c-dac: #14b8a6;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; background: var(--bg); color: var(--fg); font-family: var(--vscode-font-family, sans-serif); font-size: 12px; }
  .shell { display: flex; flex-direction: column; height: 100vh; }
  .topbar { height: 38px; flex: 0 0 38px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 10px; background: var(--panel); border-bottom: 1px solid var(--border); }
  .top-left, .top-right { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .board-title { font-weight: 700; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 210px; }
  .pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; font-size: 11px; border: 1px solid var(--border); background: var(--bg); white-space: nowrap; }
  .pill.err { border-color: var(--err); color: var(--err); cursor: pointer; }
  .pill.warn { border-color: var(--warn); color: var(--warn); cursor: pointer; }
  .pill.ok { border-color: var(--ok); color: var(--ok); }
  .pill.info { border-color: var(--info); color: var(--info); cursor: pointer; }
  .icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 26px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: var(--fg); cursor: pointer; padding: 0; }
  .icon-btn:hover { border-color: var(--accent); color: var(--accent); }
  .icon-btn.primary { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  .icon-btn.primary:hover { filter: brightness(1.1); color: var(--accent-fg); }
  .icon-btn.danger { width: 22px; height: 22px; border-color: transparent; background: transparent; color: var(--muted); }
  .icon-btn.danger:hover { color: var(--err); border-color: var(--err); }
  .icon-btn svg { width: 14px; height: 14px; fill: currentColor; }
  .infostrip { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 10px; font-size: 11px; background: rgba(56, 189, 248, 0.10); border-bottom: 1px solid rgba(56, 189, 248, 0.35); }
  .workspace { flex: 1 1 auto; display: flex; min-height: 0; overflow: hidden; }
  .chip-pane { flex: 0 0 54%; display: flex; flex-direction: column; border-right: 1px solid var(--border); min-width: 0; overflow: hidden; }
  .chip-pane.hidden { display: none; }
  .chip-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 10px; border-bottom: 1px solid var(--border); background: var(--panel); }
  .chip-bar input { width: 160px; height: 24px; padding: 2px 7px; font-size: 11px; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px; font-size: 10px; color: var(--muted); }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 3px; vertical-align: middle; }
  .chip-canvas { flex: 1 1 auto; overflow: auto; display: flex; align-items: center; justify-content: center; padding: 8px; }
  .chip-canvas svg { max-width: 100%; height: auto; user-select: none; }
  .pin-drawer { flex: 0 0 auto; border-top: 1px solid var(--border); background: var(--panel); padding: 8px 10px; }
  .pin-drawer-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
  .quick-btns { display: flex; flex-wrap: wrap; gap: 4px; }
  .qbtn { padding: 3px 8px; font-size: 11px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: var(--fg); cursor: pointer; }
  .qbtn:hover { border-color: var(--accent); color: var(--accent); }
  .qbtn.unassign { border-color: var(--err); color: var(--err); }
  .inspector { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
  .tabbar { display: flex; align-items: center; gap: 2px; padding: 4px 8px 0; background: var(--panel); border-bottom: 1px solid var(--border); overflow-x: auto; flex: 0 0 auto; }
  .tab { display: inline-flex; align-items: center; gap: 4px; padding: 5px 9px; font-size: 11px; border: 1px solid transparent; border-bottom: none; border-radius: 4px 4px 0 0; background: transparent; color: var(--muted); cursor: pointer; white-space: nowrap; }
  .tab.active { background: var(--bg); color: var(--fg); border-color: var(--border); font-weight: 600; }
  .tab-body { flex: 1 1 auto; overflow: auto; padding: 10px; }
  .sec { background: var(--panel); border: 1px solid var(--border); border-radius: 5px; padding: 9px; margin-bottom: 9px; }
  .sec-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 7px; }
  .sec-head h3 { margin: 0; font-size: 12px; font-weight: 600; }
  .add-row { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); gap: 7px; }
  label { display: flex; flex-direction: column; gap: 3px; font-size: 10px; color: var(--muted); }
  input, select { background: var(--in-bg); color: var(--in-fg); border: 1px solid var(--border); border-radius: 3px; padding: 3px 6px; font-size: 11px; min-width: 0; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 4px 5px; border-bottom: 1px solid var(--border); text-align: left; font-size: 11px; vertical-align: middle; }
  th { font-size: 10px; color: var(--muted); font-weight: 600; }
  td input, td select { width: 100%; }
  .diag { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 4px; margin-bottom: 5px; font-size: 11px; border: 1px solid var(--border); }
  .diag.error { border-color: var(--err); background: rgba(239, 68, 68, 0.10); }
  .diag.warning { border-color: var(--warn); background: rgba(245, 158, 11, 0.10); }
  .diag.info { border-color: var(--info); background: rgba(56, 189, 248, 0.10); }
  .muted { color: var(--muted); font-size: 11px; }
  .svg-pin { cursor: pointer; }
  .svg-pin:hover rect.pin-box { stroke: var(--accent); stroke-width: 2; }
  .svg-pin.selected rect.pin-box { stroke: #ffffff; stroke-width: 2.2; }
  @media (max-width: 760px) {
    .workspace { flex-direction: column; }
    .chip-pane { flex: 0 0 46%; border-right: none; border-bottom: 1px solid var(--border); }
  }
</style>
</head>
<body>
<div class="shell">
  <div class="topbar">
    <div class="top-left">
      <span class="board-title" id="hdrTitle">${title}</span>
      <span class="pill" id="hdrSpec"></span>
      <span class="pill" id="hdrStatus"></span>
    </div>
    <div class="top-right">
      <button class="icon-btn" id="btnCatalog" title="Link / Change board.catalog.json">
        <svg viewBox="0 0 16 16"><path d="M9.5 1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4.5L9.5 1zM12 14H4V2h5v3h3v9z"/></svg>
      </button>
      <button class="icon-btn" id="btnAutoFix" title="Auto-Fix Pin Register Addresses &amp; Bits from Catalog" style="display:none">
        <svg viewBox="0 0 16 16"><path d="M14.7 3.3a4 4 0 0 1-5.2 5.2L4.2 13.8a1 1 0 0 1-1.4-1.4l5.3-5.3a4 4 0 0 1 5.2-5.2L11 4.2 11.8 5l2.9-1.7z"/></svg>
      </button>
      <button class="icon-btn" id="btnRaw" title="Open Raw board.map.json">
        <svg viewBox="0 0 16 16"><path d="M5.5 2C4.1 2 3 3.1 3 4.5v2c0 .6-.4 1-1 1v1c.6 0 1 .4 1 1v2C3 12.9 4.1 14 5.5 14H6v-1.2h-.5c-.7 0-1.3-.6-1.3-1.3v-2c0-.8-.4-1.3-1-1.5.6-.2 1-.7 1-1.5v-2c0-.7.6-1.3 1.3-1.3H6V2h-.5zm5 0H10v1.2h.5c.7 0 1.3.6 1.3 1.3v2c0 .8.4 1.3 1 1.5-.6.2-1 .7-1 1.5v2c0 .7-.6 1.3-1.3 1.3H10V14h.5c1.4 0 2.5-1.1 2.5-2.5v-2c0-.6.4-1 1-1v-1c-.6 0-1-.4-1-1v-2C13 3.1 11.9 2 10.5 2z"/></svg>
      </button>
      <button class="icon-btn primary" id="btnBuild" title="Build Embedded Firmware (.bin / .hex / .elf / .a)">
        <svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5-9-5.5z"/></svg>
      </button>
    </div>
  </div>

  <div class="infostrip" id="noCatStrip" style="display:none">
    <span>No <code>board.catalog.json</code> linked — free-form editing active (link a catalog for alternate-function validation &amp; visual IC diagram).</span>
    <button class="qbtn" id="btnLinkCatInline">Link Catalog…</button>
  </div>

  <div class="workspace">
    <div class="chip-pane" id="chipPane">
      <div class="chip-bar">
        <input id="pinSearch" placeholder="Filter pins / functions…" />
        <div class="legend">
          <span><i class="dot" style="background:var(--c-gpio)"></i>GPIO</span>
          <span><i class="dot" style="background:var(--c-uart)"></i>UART</span>
          <span><i class="dot" style="background:var(--c-i2c)"></i>I2C</span>
          <span><i class="dot" style="background:var(--c-spi)"></i>SPI</span>
          <span><i class="dot" style="background:var(--c-pwm)"></i>PWM</span>
          <span><i class="dot" style="background:var(--c-adc)"></i>ADC</span>
          <span><i class="dot" style="background:var(--err)"></i>Error</span>
        </div>
      </div>
      <div class="chip-canvas" id="chipCanvas"></div>
      <div class="pin-drawer" id="pinDrawer">
        <span class="muted">Click any pin on the chip to inspect alternate functions and quick-assign.</span>
      </div>
    </div>

    <div class="inspector">
      <div class="tabbar" id="tabBar">
        <button class="tab active" data-tab="gpio">GPIO</button>
        <button class="tab" data-tab="buses">Buses</button>
        <button class="tab" data-tab="analog">PWM / ADC</button>
        <button class="tab" data-tab="radio">Radio / RTOS</button>
        <button class="tab" data-tab="build">Build / Externs</button>
        <button class="tab" data-tab="issues" id="tabIssues">Issues</button>
      </div>
      <div class="tab-body" id="tabBody"></div>
    </div>
  </div>
</div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let data = ${payload};
  const saved = vscode.getState() || {};
  let ui = {
    activeTab: saved.activeTab || 'gpio',
    selectedPin: saved.selectedPin || null,
    pinQuery: saved.pinQuery || '',
  };

  const ROLE_RE = {
    gpio: () => true,
    uart_tx: (f) => /(?:UART|USART|SERCOM)\\d*[_-]TX\\b/i.test(f) || /^UART$/i.test(f),
    uart_rx: (f) => /(?:UART|USART|SERCOM)\\d*[_-]RX\\b/i.test(f) || /^UART$/i.test(f),
    i2c_sda: (f) => /(?:I2C|TWI|SERCOM)\\d*[_-]SDA\\b/i.test(f) || /^I2C$/i.test(f),
    i2c_scl: (f) => /(?:I2C|TWI|SERCOM)\\d*[_-]SCL\\b/i.test(f) || /^I2C$/i.test(f),
    spi_sck: (f) => /(?:SPI|SERCOM)\\d*[_-](?:SCK|CLK)\\b/i.test(f) || /^SPI$/i.test(f),
    spi_mosi: (f) => /(?:SPI|SERCOM)\\d*[_-](?:MOSI|TX)\\b/i.test(f) || /^SPI$/i.test(f),
    spi_miso: (f) => /(?:SPI|SERCOM)\\d*[_-](?:MISO|RX)\\b/i.test(f) || /^SPI$/i.test(f),
    spi_cs: (f) => /(?:SPI|SERCOM)\\d*[_-](?:CS|CSN|NSS)\\b/i.test(f) || /^(SPI|GPIO)$/i.test(f),
    pwm: (f) => /\\b(?:PWM|TIM|TCC)\\d*/i.test(f),
    adc: (f) => /\\b(?:ADC|AIN)\\d*/i.test(f),
    usb_dp: (f) => /USB[_-]?(?:DP|D\\+)/i.test(f),
    usb_dm: (f) => /USB[_-]?(?:DM|D-)/i.test(f),
  };

  const KIND_COLORS = {
    gpio: '#10b981', uart: '#38bdf8', i2c: '#a855f7', spi: '#f59e0b',
    pwm: '#ec4899', adc: '#06b6d4', usb: '#f97316', can: '#eab308', dac: '#14b8a6'
  };

  function esc(s) {
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function saveUi() { vscode.setState(ui); }
  function mutate(action) { vscode.postMessage({ type: 'mutate', action }); }

  function pinSelectHtml(attrs, current, role) {
    const pins = data.catalog && Array.isArray(data.catalog.pins) ? data.catalog.pins : null;
    if (!pins) {
      return '<input ' + attrs + ' value="' + esc(current || '') + '" placeholder="Pin" />';
    }
    const matcher = ROLE_RE[role] || (() => true);
    const compat = [], other = [];
    for (const p of pins) {
      const fns = p.functions || [];
      if (role === 'gpio' || fns.some(matcher)) compat.push(p);
      else other.push(p);
    }
    const opt = (p) => '<option value="' + esc(p.pin) + '"' + (p.pin === current ? ' selected' : '') + '>' + esc(p.pin) + '</option>';
    let html = '<select ' + attrs + '><option value="">—</option>';
    if (compat.length) html += '<optgroup label="Compatible">' + compat.map(opt).join('') + '</optgroup>';
    if (other.length) html += '<optgroup label="Other">' + other.map(opt).join('') + '</optgroup>';
    if (current && !pins.some((p) => p.pin === current)) {
      html += '<option value="' + esc(current) + '" selected>' + esc(current) + ' (custom)</option>';
    }
    return html + '</select>';
  }

  function pinColor(pinName) {
    const key = String(pinName || '').toUpperCase();
    const diags = (data.validation.diagnostics || []).filter((d) => d.pin && d.pin.toUpperCase() === key);
    if (diags.some((d) => d.severity === 'error')) return '#ef4444';
    if (diags.some((d) => d.severity === 'warning')) return '#f59e0b';
    const u = data.validation.usageByPin && data.validation.usageByPin[key];
    if (!u || !u.kinds || !u.kinds.length) return '#3f3f46';
    return KIND_COLORS[u.kinds[0]] || '#10b981';
  }

  function renderChipSvg() {
    const pane = document.getElementById('chipPane');
    const strip = document.getElementById('noCatStrip');
    if (!data.catalog || !data.layout) {
      pane.classList.add('hidden');
      strip.style.display = 'flex';
      return;
    }
    pane.classList.remove('hidden');
    strip.style.display = 'none';

    const layout = data.layout;
    const q = (ui.pinQuery || '').trim().toLowerCase();
    const usage = data.validation.usageByPin || {};
    const matches = (p) => !q || p.pin.toLowerCase().includes(q) || (p.functions || []).some((f) => f.toLowerCase().includes(q));

    let svg = '';
    if (layout.style === 'dip') {
      const rows = Math.max(layout.left.length, layout.right.length, 4);
      const rowH = 24;
      const bodyW = 160;
      const bodyH = rows * rowH + 24;
      const w = 480;
      const h = bodyH + 20;
      const bx = (w - bodyW) / 2;
      const by = 10;
      svg += '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">';
      svg += '<rect x="' + bx + '" y="' + by + '" width="' + bodyW + '" height="' + bodyH + '" rx="8" fill="#27272a" stroke="#52525b" stroke-width="1.5"/>';
      svg += '<circle cx="' + (bx + bodyW / 2) + '" cy="' + (by + 12) + '" r="5" fill="#18181b" stroke="#52525b"/>';
      svg += '<text x="' + (bx + bodyW / 2) + '" y="' + (by + bodyH / 2 - 4) + '" text-anchor="middle" fill="#e4e4e7" font-size="13" font-weight="700">' + esc(data.catalog.mcu) + '</text>';
      svg += '<text x="' + (bx + bodyW / 2) + '" y="' + (by + bodyH / 2 + 12) + '" text-anchor="middle" fill="#a1a1aa" font-size="10">' + esc(data.catalog.package) + '</text>';

      layout.left.forEach((p, i) => {
        const y = by + 20 + i * rowH;
        const col = pinColor(p.pin);
        const u = usage[p.pin.toUpperCase()];
        const sel = ui.selectedPin === p.pin ? ' selected' : '';
        const op = matches(p) ? '1' : '0.22';
        svg += '<g class="svg-pin' + sel + '" data-chip-pin="' + esc(p.pin) + '" opacity="' + op + '">';
        svg += '<rect class="pin-box" x="' + (bx - 52) + '" y="' + (y - 8) + '" width="50" height="16" rx="3" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '"/>';
        svg += '<text x="' + (bx - 27) + '" y="' + (y + 3) + '" text-anchor="middle" fill="#f4f4f5" font-size="10" font-weight="600">' + esc(p.pin) + '</text>';
        if (u) svg += '<text x="' + (bx - 58) + '" y="' + (y + 3) + '" text-anchor="end" fill="' + col + '" font-size="9.5">' + esc(u.owners[0]) + '</text>';
        svg += '<title>' + esc(p.pin + ': ' + (p.functions || []).join(', ')) + '</title></g>';
      });

      layout.right.forEach((p, i) => {
        const y = by + 20 + i * rowH;
        const col = pinColor(p.pin);
        const u = usage[p.pin.toUpperCase()];
        const sel = ui.selectedPin === p.pin ? ' selected' : '';
        const op = matches(p) ? '1' : '0.22';
        svg += '<g class="svg-pin' + sel + '" data-chip-pin="' + esc(p.pin) + '" opacity="' + op + '">';
        svg += '<rect class="pin-box" x="' + (bx + bodyW + 2) + '" y="' + (y - 8) + '" width="50" height="16" rx="3" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '"/>';
        svg += '<text x="' + (bx + bodyW + 27) + '" y="' + (y + 3) + '" text-anchor="middle" fill="#f4f4f5" font-size="10" font-weight="600">' + esc(p.pin) + '</text>';
        if (u) svg += '<text x="' + (bx + bodyW + 58) + '" y="' + (y + 3) + '" text-anchor="start" fill="' + col + '" font-size="9.5">' + esc(u.owners[0]) + '</text>';
        svg += '<title>' + esc(p.pin + ': ' + (p.functions || []).join(', ')) + '</title></g>';
      });
      svg += '</svg>';
    } else {
      const side = Math.max(layout.left.length, layout.right.length, layout.top.length, layout.bottom.length, 4);
      const step = 24;
      const body = Math.max(196, side * step + 28);
      const padX = 175;
      const padY = 148;
      const w = body + padX * 2;
      const h = body + padY * 2;
      svg += '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">';
      svg += '<rect x="' + padX + '" y="' + padY + '" width="' + body + '" height="' + body + '" rx="10" fill="#27272a" stroke="#52525b" stroke-width="1.5"/>';
      svg += '<circle cx="' + (padX + 14) + '" cy="' + (padY + 14) + '" r="4" fill="#a1a1aa"/>';
      svg += '<text x="' + (padX + body / 2) + '" y="' + (padY + body / 2 - 6) + '" text-anchor="middle" fill="#e4e4e7" font-size="13" font-weight="700">' + esc(data.catalog.mcu) + '</text>';
      svg += '<text x="' + (padX + body / 2) + '" y="' + (padY + body / 2 + 10) + '" text-anchor="middle" fill="#a1a1aa" font-size="10">' + esc(data.catalog.package) + ' · ' + esc(data.catalog.architecture) + '</text>';

      const drawHoriz = (pins, isLeft) => {
        pins.forEach((p, i) => {
          const y = padY + 20 + i * step;
          const x = isLeft ? padX - 50 : padX + body + 2;
          const col = pinColor(p.pin);
          const u = usage[p.pin.toUpperCase()];
          const sel = ui.selectedPin === p.pin ? ' selected' : '';
          const op = matches(p) ? '1' : '0.22';
          svg += '<g class="svg-pin' + sel + '" data-chip-pin="' + esc(p.pin) + '" opacity="' + op + '">';
          svg += '<rect class="pin-box" x="' + x + '" y="' + (y - 8) + '" width="48" height="16" rx="3" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '"/>';
          svg += '<text x="' + (x + 24) + '" y="' + (y + 3) + '" text-anchor="middle" fill="#f4f4f5" font-size="9.5" font-weight="600">' + esc(p.pin) + '</text>';
          if (u) svg += '<text x="' + (isLeft ? x - 6 : x + 54) + '" y="' + (y + 3) + '" text-anchor="' + (isLeft ? 'end' : 'start') + '" fill="' + col + '" font-size="9.5">' + esc(u.owners[0]) + '</text>';
          svg += '<title>' + esc(p.pin + ': ' + (p.functions || []).join(', ')) + '</title></g>';
        });
      };
      const drawVert = (pins, isTop) => {
        pins.forEach((p, i) => {
          const x = padX + 20 + i * step;
          const y = isTop ? padY - 50 : padY + body + 2;
          const col = pinColor(p.pin);
          const u = usage[p.pin.toUpperCase()];
          const sel = ui.selectedPin === p.pin ? ' selected' : '';
          const op = matches(p) ? '1' : '0.22';
          svg += '<g class="svg-pin' + sel + '" data-chip-pin="' + esc(p.pin) + '" opacity="' + op + '">';
          svg += '<rect class="pin-box" x="' + (x - 8) + '" y="' + y + '" width="16" height="48" rx="3" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '"/>';
          svg += '<text x="' + x + '" y="' + (y + 24) + '" transform="rotate(-90 ' + x + ' ' + (y + 24) + ')" text-anchor="middle" fill="#f4f4f5" font-size="9" font-weight="600">' + esc(p.pin) + '</text>';
          if (u) {
            const ly = isTop ? y - 6 : y + 54;
            const rot = isTop ? ('rotate(-90 ' + x + ' ' + ly + ')') : ('rotate(90 ' + x + ' ' + ly + ')');
            svg += '<text x="' + x + '" y="' + ly + '" transform="' + rot + '" text-anchor="start" dominant-baseline="middle" fill="' + col + '" font-size="9">' + esc(u.owners[0]) + '</text>';
          }
          svg += '<title>' + esc(p.pin + ': ' + (p.functions || []).join(', ')) + '</title></g>';
        });
      };

      drawHoriz(layout.left, true);
      drawHoriz(layout.right, false);
      drawVert(layout.top, true);
      drawVert(layout.bottom, false);
      svg += '</svg>';
    }

    document.getElementById('chipCanvas').innerHTML = svg;
    document.querySelectorAll('[data-chip-pin]').forEach((g) => {
      g.onclick = () => {
        ui.selectedPin = g.getAttribute('data-chip-pin');
        saveUi();
        renderChipSvg();
        renderPinDrawer();
      };
    });
    renderPinDrawer();
  }

  function renderPinDrawer() {
    const el = document.getElementById('pinDrawer');
    if (!ui.selectedPin || !data.catalog) {
      el.innerHTML = '<span class="muted">Click any pin on the chip to inspect alternate functions and quick-assign.</span>';
      return;
    }
    const p = (data.catalog.pins || []).find((x) => x.pin === ui.selectedPin);
    if (!p) { el.innerHTML = ''; return; }
    const u = (data.validation.usageByPin || {})[p.pin.toUpperCase()];
    const fns = p.functions || [];
    const roles = [['gpio', '+ GPIO']];
    for (const [rk, lbl] of [['uart_tx','UART TX'],['uart_rx','UART RX'],['i2c_sda','I2C SDA'],['i2c_scl','I2C SCL'],['spi_sck','SPI SCK'],['spi_mosi','SPI MOSI'],['spi_miso','SPI MISO'],['spi_cs','SPI CS'],['pwm','PWM'],['adc','ADC']]) {
      if (fns.some(ROLE_RE[rk])) roles.push([rk, lbl]);
    }
    el.innerHTML =
      '<div class="pin-drawer-head">' +
        '<div><strong>' + esc(p.pin) + '</strong> <span class="muted">(' + esc(p.port) + ' bit ' + p.bit + ' · ' + esc(p.base) + ')</span>' +
        (u ? ' <span class="pill ok">' + esc(u.owners.join(', ')) + '</span>' : '') + '</div>' +
        '<span class="muted">' + esc(fns.join(' · ')) + '</span>' +
      '</div>' +
      '<div class="quick-btns">' +
        roles.map(([rk, lbl]) => '<button class="qbtn" data-qrole="' + rk + '">' + lbl + '</button>').join('') +
        (u ? '<button class="qbtn unassign" data-qrole="unassign">Unassign</button>' : '') +
      '</div>';
    el.querySelectorAll('[data-qrole]').forEach((btn) => {
      btn.onclick = () => mutate({ kind: 'assignCatalogPin', pin: p.pin, role: btn.dataset.qrole, logicalName: p.pin });
    });
  }

  function renderHeader() {
    const map = data.map;
    const v = data.validation;
    document.getElementById('hdrTitle').textContent = map.name || 'board.map.json';
    const flash = map.memory?.flash_kb || data.catalog?.flash_kb || '?';
    const ram = map.memory?.ram_kb || data.catalog?.ram_kb || '?';
    const mhz = map.clock?.sysclk_hz ? Math.round(map.clock.sysclk_hz / 1e6) + 'MHz' : (map.cpu || map.target || '');
    document.getElementById('hdrSpec').textContent = (data.catalog?.mcu || map.cpu || 'MCU') + ' · ' + flash + 'K/' + ram + 'K · ' + mhz;

    const st = document.getElementById('hdrStatus');
    if (v.errorCount > 0) {
      st.className = 'pill err';
      st.textContent = v.errorCount + ' Err' + (v.warningCount ? ' · ' + v.warningCount + ' Warn' : '');
      st.onclick = () => { ui.activeTab = 'issues'; saveUi(); renderInspector(); };
    } else if (v.warningCount > 0) {
      st.className = 'pill warn';
      st.textContent = v.warningCount + ' Warn';
      st.onclick = () => { ui.activeTab = 'issues'; saveUi(); renderInspector(); };
    } else {
      st.className = 'pill ok';
      st.textContent = 'Valid · 0B Unused';
      st.onclick = null;
    }

    document.getElementById('btnAutoFix').style.display = v.fixableCount > 0 ? 'inline-flex' : 'none';
    const issuesBtn = document.getElementById('tabIssues');
    const totalIssues = v.errorCount + v.warningCount + v.infoCount;
    issuesBtn.textContent = totalIssues ? ('Issues (' + totalIssues + ')') : 'Issues';
  }

  function renderInspector() {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === ui.activeTab));
    const body = document.getElementById('tabBody');
    const map = data.map;
    const xSvg = '<svg viewBox="0 0 16 16"><path d="M4.6 3.6L8 7l3.4-3.4 1 1L9 8l3.4 3.4-1 1L8 9l-3.4 3.4-1-1L7 8 3.6 4.6l1-1z"/></svg>';

    if (ui.activeTab === 'gpio') {
      const rows = Object.entries(map.pins || {}).map(([n, p]) =>
        '<tr>' +
          '<td><strong>' + esc(n) + '</strong></td>' +
          '<td>' + pinSelectHtml('data-pin="' + esc(n) + '" data-f="pin"', p.pin, 'gpio') + '</td>' +
          '<td><select data-pin="' + esc(n) + '" data-f="mode"><option value="mmio"' + (p.mode !== 'c_hal' ? ' selected' : '') + '>mmio</option><option value="c_hal"' + (p.mode === 'c_hal' ? ' selected' : '') + '>c_hal</option></select></td>' +
          '<td><input data-pin="' + esc(n) + '" data-f="bit" type="number" min="0" max="31" value="' + (p.bit ?? 0) + '" style="width:46px" /></td>' +
          '<td><select data-pin="' + esc(n) + '" data-f="active_low"><option value="false"' + (!p.active_low ? ' selected' : '') + '>hi</option><option value="true"' + (p.active_low ? ' selected' : '') + '>low</option></select></td>' +
          '<td><button class="icon-btn danger" data-del-pin="' + esc(n) + '" title="Remove pin">' + xSvg + '</button></td>' +
        '</tr>'
      ).join('');
      body.innerHTML =
        '<div class="sec"><div class="sec-head"><h3>GPIO Pins (<code>Pin("NAME")</code>)</h3>' +
        '<div class="add-row"><input id="addPinName" placeholder="Name (LED)" style="width:90px" />' +
        pinSelectHtml('id="addPinPhys" style="width:86px"', '', 'gpio') +
        '<button class="qbtn" id="btnAddPin" title="Add GPIO Pin">+</button></div></div>' +
        '<table><thead><tr><th>Name</th><th>Pin</th><th>Mode</th><th>Bit</th><th>Active</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="6" class="muted">No GPIO pins mapped</td></tr>') + '</tbody></table></div>';
    } else if (ui.activeTab === 'buses') {
      const busCard = (title, sec, cols) => {
        const rows = Object.entries(map[sec] || {}).map(([n, b]) =>
          '<tr><td><strong>' + esc(n) + '</strong></td>' +
          cols.map(([f, role, isNum]) => '<td>' + (role
            ? pinSelectHtml('data-sec="' + sec + '" data-n="' + esc(n) + '" data-f="' + f + '"', b[f], role)
            : '<input data-sec="' + sec + '" data-n="' + esc(n) + '" data-f="' + f + '"' + (isNum ? ' type="number"' : '') + ' value="' + esc(b[f] ?? '') + '" />') + '</td>'
          ).join('') +
          '<td><button class="icon-btn danger" data-del-sec="' + sec + '" data-del-n="' + esc(n) + '" title="Remove">' + xSvg + '</button></td></tr>'
        ).join('');
        return '<div class="sec"><div class="sec-head"><h3>' + title + '</h3>' +
          '<div class="add-row"><input id="add_' + sec + '" placeholder="Name" style="width:96px" /><button class="qbtn" data-add-sec="' + sec + '">+</button></div></div>' +
          '<table><thead><tr><th>Name</th>' + cols.map((c) => '<th>' + c[0] + '</th>').join('') + '<th></th></tr></thead><tbody>' +
          (rows || '<tr><td colspan="' + (cols.length + 2) + '" class="muted">None</td></tr>') + '</tbody></table></div>';
      };
      body.innerHTML =
        busCard('UART Serial', 'uarts', [['tx_pin','uart_tx'],['rx_pin','uart_rx'],['baud',null,true]]) +
        busCard('I2C Buses', 'i2cs', [['sda_pin','i2c_sda'],['scl_pin','i2c_scl'],['freq_hz',null,true]]) +
        busCard('SPI Buses', 'spis', [['sck_pin','spi_sck'],['mosi_pin','spi_mosi'],['miso_pin','spi_miso'],['cs_pin','spi_cs']]);
    } else if (ui.activeTab === 'analog') {
      const d = map.delay || { mode: 'busy_wait', cpu_hz: 16000000 };
      const simpleCard = (title, sec, role, extraField) => {
        const rows = Object.entries(map[sec] || {}).map(([n, b]) =>
          '<tr><td><strong>' + esc(n) + '</strong></td>' +
          '<td>' + pinSelectHtml('data-sec="' + sec + '" data-n="' + esc(n) + '" data-f="pin"', b.pin, role) + '</td>' +
          '<td><input data-sec="' + sec + '" data-n="' + esc(n) + '" data-f="' + extraField + '" type="number" value="' + esc(b[extraField] ?? '') + '" /></td>' +
          '<td><button class="icon-btn danger" data-del-sec="' + sec + '" data-del-n="' + esc(n) + '">' + xSvg + '</button></td></tr>'
        ).join('');
        return '<div class="sec"><div class="sec-head"><h3>' + title + '</h3>' +
          '<div class="add-row"><input id="add_' + sec + '" placeholder="Name" style="width:96px" /><button class="qbtn" data-add-sec="' + sec + '">+</button></div></div>' +
          '<table><thead><tr><th>Name</th><th>Pin</th><th>' + extraField + '</th><th></th></tr></thead><tbody>' +
          (rows || '<tr><td colspan="4" class="muted">None</td></tr>') + '</tbody></table></div>';
      };
      body.innerHTML =
        simpleCard('PWM Channels', 'pwms', 'pwm', 'freq_hz') +
        simpleCard('ADC Inputs', 'adcs', 'adc', 'bits') +
        '<div class="sec"><div class="sec-head"><h3>Delay &amp; Timers</h3></div><div class="grid">' +
          '<label>Delay Mode<select data-field="delay.mode"><option value="busy_wait"' + (d.mode !== 'c_hal' ? ' selected' : '') + '>busy_wait</option><option value="c_hal"' + (d.mode === 'c_hal' ? ' selected' : '') + '>c_hal</option></select></label>' +
          '<label>CPU Hz<input type="number" data-field="delay.cpu_hz" value="' + (d.cpu_hz || 16000000) + '" /></label>' +
        '</div></div>';
    } else if (ui.activeTab === 'radio') {
      const rtos = map.rtos || { mode: 'bare_metal', tick_hz: 1000, heap_bytes: 0 };
      const usb = map.usb || { enabled: false, stack: 'tinyusb', dp_pin: '', dm_pin: '' };
      const wifi = map.wifi || { enabled: false, stack: 'none', mode: 'sta' };
      const ble = map.ble || { enabled: false, stack: 'none', role: 'peripheral' };
      const wdt = map.watchdog || { enabled: false, timeout_ms: 2000 };
      body.innerHTML =
        '<div class="sec"><div class="sec-head"><h3>RTOS</h3></div><div class="grid">' +
          '<label>Mode<select data-field="rtos.mode"><option value="bare_metal"' + (rtos.mode === 'bare_metal' ? ' selected' : '') + '>bare_metal</option><option value="freertos"' + (rtos.mode === 'freertos' ? ' selected' : '') + '>freertos</option><option value="zephyr"' + (rtos.mode === 'zephyr' ? ' selected' : '') + '>zephyr</option></select></label>' +
          '<label>Tick (Hz)<input type="number" data-field="rtos.tick_hz" value="' + (rtos.tick_hz || 1000) + '" /></label>' +
          '<label>Heap (B)<input type="number" data-field="rtos.heap_bytes" value="' + (rtos.heap_bytes || 0) + '" /></label>' +
        '</div></div>' +
        '<div class="sec"><div class="sec-head"><h3>USB (TinyUSB / Native)</h3></div><div class="grid">' +
          '<label>Enabled<select data-bool="usb.enabled"><option value="false"' + (!usb.enabled ? ' selected' : '') + '>false</option><option value="true"' + (usb.enabled ? ' selected' : '') + '>true</option></select></label>' +
          '<label>Stack<select data-field="usb.stack"><option value="tinyusb"' + (usb.stack === 'tinyusb' ? ' selected' : '') + '>tinyusb</option><option value="vendor"' + (usb.stack === 'vendor' ? ' selected' : '') + '>vendor</option><option value="none"' + (usb.stack === 'none' ? ' selected' : '') + '>none</option></select></label>' +
          '<label>D+ Pin' + pinSelectHtml('data-field="usb.dp_pin"', usb.dp_pin, 'usb_dp') + '</label>' +
          '<label>D- Pin' + pinSelectHtml('data-field="usb.dm_pin"', usb.dm_pin, 'usb_dm') + '</label>' +
        '</div></div>' +
        '<div class="sec"><div class="sec-head"><h3>Wi-Fi, BLE &amp; Watchdog</h3></div><div class="grid">' +
          '<label>Wi-Fi<select data-bool="wifi.enabled"><option value="false"' + (!wifi.enabled ? ' selected' : '') + '>off</option><option value="true"' + (wifi.enabled ? ' selected' : '') + '>on</option></select></label>' +
          '<label>Wi-Fi Stack<select data-field="wifi.stack"><option value="none"' + (wifi.stack === 'none' ? ' selected' : '') + '>none</option><option value="esp_idf"' + (wifi.stack === 'esp_idf' ? ' selected' : '') + '>esp_idf</option><option value="cyw43"' + (wifi.stack === 'cyw43' ? ' selected' : '') + '>cyw43</option><option value="zephyr"' + (wifi.stack === 'zephyr' ? ' selected' : '') + '>zephyr</option></select></label>' +
          '<label>BLE<select data-bool="ble.enabled"><option value="false"' + (!ble.enabled ? ' selected' : '') + '>off</option><option value="true"' + (ble.enabled ? ' selected' : '') + '>on</option></select></label>' +
          '<label>BLE Stack<select data-field="ble.stack"><option value="none"' + (ble.stack === 'none' ? ' selected' : '') + '>none</option><option value="nimble"' + (ble.stack === 'nimble' ? ' selected' : '') + '>nimble</option><option value="zephyr"' + (ble.stack === 'zephyr' ? ' selected' : '') + '>zephyr</option><option value="softdevice"' + (ble.stack === 'softdevice' ? ' selected' : '') + '>softdevice</option></select></label>' +
          '<label>Watchdog<select data-bool="watchdog.enabled"><option value="false"' + (!wdt.enabled ? ' selected' : '') + '>off</option><option value="true"' + (wdt.enabled ? ' selected' : '') + '>on</option></select></label>' +
          '<label>WDT (ms)<input type="number" data-field="watchdog.timeout_ms" value="' + (wdt.timeout_ms || 2000) + '" /></label>' +
        '</div></div>';
    } else if (ui.activeTab === 'build') {
      const mem = map.memory || {};
      const fl = map.flash || {};
      const extRows = (map.extern_symbols || []).map((s, idx) =>
        '<tr><td><code>' + esc(s.name) + '</code></td><td>' + esc((s.params || []).join(', ')) + '</td><td>' + esc(s.ret || 'void') + '</td>' +
        '<td><button class="icon-btn danger" data-del-ext="' + idx + '">' + xSvg + '</button></td></tr>'
      ).join('');
      body.innerHTML =
        '<div class="sec"><div class="sec-head"><h3>Target, Memory &amp; Flasher</h3></div><div class="grid">' +
          '<label>Name<input data-field="name" value="' + esc(map.name || '') + '" /></label>' +
          '<label>Target<input data-field="target" value="' + esc(map.target || '') + '" /></label>' +
          '<label>CPU<input data-field="cpu" value="' + esc(map.cpu || '') + '" /></label>' +
          '<label>Optimize<select data-field="optimize"><option value="ReleaseSmall"' + (map.optimize !== 'ReleaseFast' ? ' selected' : '') + '>ReleaseSmall</option><option value="ReleaseFast"' + (map.optimize === 'ReleaseFast' ? ' selected' : '') + '>ReleaseFast</option></select></label>' +
          '<label>Linker (.ld)<input data-field="linker_script" value="' + esc(map.linker_script || '') + '" /></label>' +
          '<label>Entry Sym<input data-field="entry_symbol" value="' + esc(map.entry_symbol || '') + '" /></label>' +
          '<label>Flash KB<input type="number" data-field="memory.flash_kb" value="' + (mem.flash_kb || 0) + '" /></label>' +
          '<label>RAM KB<input type="number" data-field="memory.ram_kb" value="' + (mem.ram_kb || 0) + '" /></label>' +
          '<label>Flash Tool<input data-field="flash.tool" value="' + esc(fl.tool || '') + '" /></label>' +
        '</div></div>' +
        '<div class="sec"><div class="sec-head"><h3>Extern C-ABI Symbols</h3>' +
        '<div class="add-row"><input id="extName" placeholder="fn_name" style="width:92px" /><input id="extParams" placeholder="u8,u32" style="width:74px" /><input id="extRet" placeholder="void" style="width:52px" /><button class="qbtn" id="btnAddExt">+</button></div></div>' +
        '<table><thead><tr><th>Symbol</th><th>Params</th><th>Ret</th><th></th></tr></thead><tbody>' +
        (extRows || '<tr><td colspan="4" class="muted">None</td></tr>') + '</tbody></table></div>';
    } else if (ui.activeTab === 'issues') {
      const list = data.validation.diagnostics || [];
      body.innerHTML = list.length
        ? list.map((d) =>
            '<div class="diag ' + esc(d.severity) + '"><div><strong>[' + esc(d.code) + ']</strong> ' + esc(d.message) + '</div>' +
            (d.fixable ? '<button class="qbtn" data-autofix="1">Fix</button>' : '') + '</div>'
          ).join('')
        : '<div class="diag info">All checks passed with zero errors and zero warnings.</div>';
    }

    bindInspector();
  }

  function bindInspector() {
    document.querySelectorAll('[data-field]').forEach((el) => {
      el.onchange = () => mutate({ kind: 'setField', path: el.dataset.field, value: el.type === 'number' ? Number(el.value || 0) : el.value });
    });
    document.querySelectorAll('[data-bool]').forEach((el) => {
      el.onchange = () => mutate({ kind: 'setField', path: el.dataset.bool, value: el.value === 'true' });
    });
    document.querySelectorAll('[data-pin]').forEach((el) => {
      el.onchange = () => {
        const f = el.dataset.f;
        const v = f === 'bit' ? Number(el.value || 0) : (f === 'active_low' ? el.value === 'true' : el.value);
        mutate({ kind: 'updatePin', name: el.dataset.pin, field: f, value: v });
      };
    });
    document.querySelectorAll('[data-del-pin]').forEach((b) => {
      b.onclick = () => mutate({ kind: 'deletePin', name: b.dataset.delPin });
    });
    const addPin = document.getElementById('btnAddPin');
    if (addPin) {
      addPin.onclick = () => {
        const name = (document.getElementById('addPinName').value || '').trim();
        const pin = (document.getElementById('addPinPhys').value || '').trim();
        if (name) mutate({ kind: 'addPin', name, pin });
      };
    }
    document.querySelectorAll('[data-add-sec]').forEach((b) => {
      b.onclick = () => {
        const sec = b.dataset.addSec;
        const inp = document.getElementById('add_' + sec);
        const name = (inp && inp.value || '').trim();
        if (name) mutate({ kind: 'addPeripheral', section: sec, name });
      };
    });
    document.querySelectorAll('[data-sec]').forEach((el) => {
      el.onchange = () => mutate({
        kind: 'updatePeripheral',
        section: el.dataset.sec,
        name: el.dataset.n,
        field: el.dataset.f,
        value: el.type === 'number' ? Number(el.value || 0) : el.value,
      });
    });
    document.querySelectorAll('[data-del-sec]').forEach((b) => {
      b.onclick = () => mutate({ kind: 'deletePeripheral', section: b.dataset.delSec, name: b.dataset.delN });
    });
    const addExt = document.getElementById('btnAddExt');
    if (addExt) {
      addExt.onclick = () => {
        const name = (document.getElementById('extName').value || '').trim();
        const params = (document.getElementById('extParams').value || '').trim();
        const ret = (document.getElementById('extRet').value || 'void').trim();
        if (name) mutate({ kind: 'addExtern', name, params, ret });
      };
    }
    document.querySelectorAll('[data-del-ext]').forEach((b) => {
      b.onclick = () => mutate({ kind: 'deleteExtern', index: Number(b.dataset.delExt) });
    });
    document.querySelectorAll('[data-autofix]').forEach((b) => {
      b.onclick = () => mutate({ kind: 'autoFixPinRegs' });
    });
  }

  function renderAll() {
    renderHeader();
    renderChipSvg();
    renderInspector();
  }

  document.querySelectorAll('.tab').forEach((t) => {
    t.onclick = () => { ui.activeTab = t.dataset.tab; saveUi(); renderInspector(); };
  });
  document.getElementById('pinSearch').value = ui.pinQuery;
  document.getElementById('pinSearch').oninput = (e) => {
    ui.pinQuery = e.target.value || '';
    saveUi();
    renderChipSvg();
  };
  document.getElementById('btnRaw').onclick = () => vscode.postMessage({ type: 'openRaw' });
  document.getElementById('btnBuild').onclick = () => vscode.postMessage({ type: 'buildFirmware' });
  document.getElementById('btnCatalog').onclick = () => vscode.postMessage({ type: 'linkCatalog' });
  document.getElementById('btnLinkCatInline').onclick = () => vscode.postMessage({ type: 'linkCatalog' });
  document.getElementById('btnAutoFix').onclick = () => mutate({ kind: 'autoFixPinRegs' });

  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'sync') {
      data = event.data.payload;
      renderAll();
    }
  });

  renderAll();
</script>
</body>
</html>`;
}

module.exports = { escapeHtml, renderBoardMapHtml };
