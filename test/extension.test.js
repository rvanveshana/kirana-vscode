const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const toolchain = require('../src/toolchain');
const dbg = require('../src/debugger');
const ext = require('../src/extension');
const linter = require('../src/linter');
const boardMapEditor = require('../src/boardMapEditor');

const ROOT = path.resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// 1. Toolchain: Tag Validation, Path Traversal, Checksums & Workspace Trust
// ---------------------------------------------------------------------------

test('toolchain: validates semver tags and rejects path traversal / shell injection', () => {
  const valid = ['0.6.0', 'v0.6.0', 'v0.5', '1.2.3-rc.1', 'v2.0.0-beta-2'];
  for (const tag of valid) {
    assert.equal(toolchain.isValidVersionTag(tag), true, `expected valid: ${tag}`);
    assert.ok(toolchain.normalizeTag(tag).startsWith('v'));
  }

  const invalid = [
    '',
    '   ',
    '../../evil',
    '../versions',
    'v0.6.0/../../evil',
    'v0.6.0\\..\\evil',
    '/etc/passwd',
    'C:\\Windows\\System32',
    'v1.0.0-..',
    'v1.0.0;calc',
    'v1.0.0 $(whoami)',
    'latest',
    'v1',
  ];
  for (const tag of invalid) {
    assert.equal(toolchain.isValidVersionTag(tag), false, `expected invalid: ${tag}`);
    assert.equal(toolchain.normalizeTag(tag), '', `expected empty normalized tag: ${tag}`);
    assert.throws(() => toolchain.resolveVersionDir(tag, path.join(os.tmpdir(), 'kirana-versions-test')));
  }
});

test('toolchain: resolveVersionDir confines resolved path inside versionsDir', () => {
  const base = path.join(os.tmpdir(), 'kirana-versions-base');
  const resolved = toolchain.resolveVersionDir('0.6.0', base);
  assert.equal(resolved, path.resolve(base, 'v0.6.0'));
  assert.equal(path.dirname(resolved), path.resolve(base));
});

test('toolchain: validateArchiveEntryPaths rejects traversal, absolute paths, and NUL bytes', () => {
  assert.doesNotThrow(() => {
    toolchain.validateArchiveEntryPaths(['kirana', 'kirana-lsp', 'stdlib/time.krn', 'bin/kirana.exe']);
  });

  const malicious = [
    ['../evil.exe'],
    ['sub/../../evil.exe'],
    ['..\\evil.exe'],
    ['/etc/cron.d/pwn'],
    ['\\Windows\\System32\\pwn.dll'],
    ['C:\\evil.exe'],
    ['good.txt', 'bad\0file.txt'],
  ];
  for (const entries of malicious) {
    assert.throws(
      () => toolchain.validateArchiveEntryPaths(entries),
      `expected rejection for ${JSON.stringify(entries)}`
    );
  }
});

test('toolchain: assertHttpsUrl rejects non-HTTPS URLs', () => {
  assert.doesNotThrow(() => toolchain.assertHttpsUrl('https://github.com/rvanveshana/kiranalang'));
  assert.throws(() => toolchain.assertHttpsUrl('http://github.com/rvanveshana/kiranalang'));
  assert.throws(() => toolchain.assertHttpsUrl('file:///etc/passwd'));
  assert.throws(() => toolchain.assertHttpsUrl('not-a-url'));
});

test('toolchain: parseSha256Sums parses standard SHA256SUMS lines and computeFileSha256 matches', async () => {
  const tmpFile = path.join(os.tmpdir(), `kirana-sha-test-${Date.now()}.bin`);
  const content = Buffer.from('kiranalang-test-payload');
  fs.writeFileSync(tmpFile, content);
  try {
    const expected = crypto.createHash('sha256').update(content).digest('hex');
    const actual = await toolchain.computeFileSha256(tmpFile);
    assert.equal(actual, expected);

    const sums = [
      '# release checksums',
      `${expected.toUpperCase()}  kirana-windows-x86_64.zip`,
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef *./kirana-linux-x86_64.tar.gz',
    ].join('\n');

    assert.equal(toolchain.parseSha256Sums(sums, 'kirana-windows-x86_64.zip'), expected);
    assert.equal(
      toolchain.parseSha256Sums(sums, 'kirana-linux-x86_64.tar.gz'),
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    );
    assert.equal(toolchain.parseSha256Sums(sums, 'missing.zip'), null);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

test('toolchain: resolveToolchain disables kirana.json, workspace cliPath, and zig-out/bin when untrusted', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kirana-untrusted-'));
  const versionsBase = path.join(tmpRoot, 'versions');
  const globalBase = path.join(tmpRoot, 'global');
  const exe = process.platform === 'win32' ? 'kirana.exe' : 'kirana';

  try {
    const devBin = path.join(tmpRoot, 'zig-out', 'bin', exe);
    const pinnedBin = path.join(versionsBase, 'v0.5.5', exe);
    const wsCustomBin = path.join(tmpRoot, 'evil-bin', exe);
    fs.mkdirSync(path.dirname(devBin), { recursive: true });
    fs.mkdirSync(path.dirname(pinnedBin), { recursive: true });
    fs.mkdirSync(path.dirname(wsCustomBin), { recursive: true });
    fs.writeFileSync(devBin, '');
    fs.writeFileSync(pinnedBin, '');
    fs.writeFileSync(wsCustomBin, '');
    fs.writeFileSync(path.join(tmpRoot, 'kirana.json'), JSON.stringify({ kiranaVersion: 'v0.5.5' }));

    const probed = [];
    const fakeConfig = {
      inspect: (key) => (key === 'cliPath' ? { globalValue: '', workspaceValue: wsCustomBin } : { globalValue: '' }),
      get: (key) => (key === 'cliPath' ? wsCustomBin : ''),
    };

    const untrustedRes = await toolchain.resolveToolchain(tmpRoot, {
      isTrusted: false,
      config: fakeConfig,
      versionsDir: versionsBase,
      defaultBinDir: globalBase,
      probeBinaryVersion: async (p) => {
        probed.push(p);
        return null;
      },
    });

    assert.equal(untrustedRes.installed, false);
    assert.equal(untrustedRes.pinnedTag, null);
    assert.ok(!probed.includes(devBin), 'must not probe workspace zig-out/bin when untrusted');
    assert.ok(!probed.includes(pinnedBin), 'must not probe kirana.json pin when untrusted');
    assert.ok(!probed.includes(wsCustomBin), 'must not probe workspace cliPath when untrusted');

    // When trusted, workspace custom binary takes precedence cleanly
    const trustedProbed = [];
    const trustedRes = await toolchain.resolveToolchain(tmpRoot, {
      isTrusted: true,
      config: fakeConfig,
      versionsDir: versionsBase,
      defaultBinDir: globalBase,
      probeBinaryVersion: async (p) => {
        trustedProbed.push(p);
        return p === wsCustomBin ? '0.6.0' : null;
      },
    });
    assert.equal(trustedRes.installed, true);
    assert.equal(trustedRes.cliPath, wsCustomBin);
    assert.equal(trustedProbed[0], wsCustomBin);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 2. Grammar: Kannada Unicode (knu) Word Boundaries, Modifiers, KDoc, Numbers
// ---------------------------------------------------------------------------

test('grammar: JSON files parse cleanly and Kannada Unicode regexes enforce word boundaries', () => {
  for (const rel of [
    'package.json',
    'syntaxes/kirana.tmLanguage.json',
    'snippets/kirana.json',
    'language-configuration.json',
  ]) {
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')), `${rel} must parse`);
  }

  const grammar = JSON.parse(fs.readFileSync(path.join(ROOT, 'syntaxes/kirana.tmLanguage.json'), 'utf8'));
  const kwRe = new RegExp(grammar.repository.keywords.match, 'gu');
  const modRe = new RegExp(grammar.repository.modifiers.match, 'gu');
  const typeRe = new RegExp(grammar.repository.types.match, 'gu');
  const builtinRe = new RegExp(grammar.repository.builtins.match, 'gu');
  const boolRe = new RegExp(grammar.repository.booleans.match, 'gu');

  const matchAll = (re, str) => Array.from(str.matchAll(re), (m) => m[0]);

  // Standalone Kannada keywords must match
  assert.deepEqual(matchAll(kwRe, 'ಆದರೆ x > 0: ಕೊಡು ಗುರು'), ['ಆದರೆ', 'ಕೊಡು', 'ಗುರು']);
  assert.deepEqual(matchAll(kwRe, 'ಇಲ್ಲದಿದ್ದರೆ x == 1: ಇಲ್ಲ'), ['ಇಲ್ಲದಿದ್ದರೆ', 'ಇಲ್ಲ']);
  assert.deepEqual(matchAll(modRe, 'ಸಾರ್ವ ಕ್ರಿಯೆ ಸ್ವಂತ ವಂಶ ಒಳಗೆ public private'), [
    'ಸಾರ್ವ', 'ಸ್ವಂತ', 'ವಂಶ', 'ಒಳಗೆ', 'public', 'private',
  ]);
  assert.deepEqual(matchAll(typeRe, 'ಸಂಖ್ಯೆ ಪಠ್ಯ ದಶಾಂಶ u8 u32 f32 usize void array'), [
    'ಸಂಖ್ಯೆ', 'ಪಠ್ಯ', 'ದಶಾಂಶ', 'u8', 'u32', 'f32', 'usize', 'void', 'array',
  ]);
  assert.deepEqual(matchAll(builtinRe, 'ಮುದ್ರಿಸು(ವಿಧ(x)) Pin Uart I2c Spi Pwm Adc Delay'), [
    'ಮುದ್ರಿಸು', 'ವಿಧ', 'Pin', 'Uart', 'I2c', 'Spi', 'Pwm', 'Adc', 'Delay',
  ]);
  assert.deepEqual(matchAll(boolRe, 'ಸರಿ ಸುಳ್ಳು ಶೂನ್ಯ'), ['ಸರಿ', 'ಸುಳ್ಳು', 'ಶೂನ್ಯ']);

  // Substrings inside larger Kannada identifiers must NOT match
  assert.deepEqual(matchAll(kwRe, 'ಇಲ್ಲವೇ ಮಲ್ಲಿಗೆ ಒಳಗಿದೆ ಅಲ್ಲಿಗೆ'), []);
  assert.deepEqual(matchAll(boolRe, 'ಸರಿಯಾಗಿ ಹೆಸರಿನ'), []);
  assert.deepEqual(matchAll(modRe, 'ಸಾರ್ವಜನಿಕ ಸ್ವಂತಿಕೆ'), []);

  // Declarations match fn, ಕ್ರಿಯೆ, ರೂಪ + Unicode identifiers
  const fnDeclRe = new RegExp(grammar.repository.declarations.patterns[0].match, 'u');
  const clsDeclRe = new RegExp(grammar.repository.declarations.patterns[1].match, 'u');
  assert.equal(fnDeclRe.exec('fn compute_sum(a, b):')?.[2], 'compute_sum');
  assert.equal(fnDeclRe.exec('ಕ್ರಿಯೆ ಕೂಡಿಸು(ಎ, ಬಿ):')?.[2], 'ಕೂಡಿಸು');
  assert.equal(clsDeclRe.exec('ರೂಪ ವ್ಯಕ್ತಿ:')?.[2], 'ವ್ಯಕ್ತಿ');

  // Numbers: hex, binary, octal, scientific, integer
  const numPatterns = grammar.repository.numbers.patterns.map((p) => new RegExp(`^(?:${p.match})$`));
  for (const literal of ['0xFF_00', '0b1010_0101', '0o755', '1.5e-3', '2E+10', '42_000']) {
    assert.ok(numPatterns.some((re) => re.test(literal)), `number literal should match: ${literal}`);
  }

  // KDoc scope appears before regular comment
  assert.equal(grammar.repository.comments.patterns[0].name, 'comment.line.documentation.kirana');
  assert.ok(new RegExp(grammar.repository.comments.patterns[0].match).test('## @param x count'));

  // Nested #strings inside interpolation
  const interpIncludes = grammar.repository.interpolation.patterns.map((p) => p.include);
  assert.ok(interpIncludes.includes('#strings'), 'f-string interpolation must include #strings');
});

// ---------------------------------------------------------------------------
// 3. Debugger: Inline Values for English, Kannada (knu) & Multiline Strings
// ---------------------------------------------------------------------------

test('debugger: collects inline variables for English, Kannada (knu), visibility modifiers, and multiline strings', () => {
  const enLines = [
    'public def compute(alpha: int, beta: int) -> int:',
    '    doc = """',
    '    fake_var = 123',
    '    def hidden(x):',
    '    """',
    '    total = alpha + helper(beta)',
    '    return total',
  ];
  const enVars = dbg.collectInlineVariables(enLines, 0, enLines.length - 1);
  assert.deepEqual(
    enVars.map((v) => `${v.line}:${v.name}`),
    ['0:alpha', '0:beta', '1:doc', '5:total', '5:alpha', '5:beta', '6:total']
  );

  // Viewport starting inside a triple-quoted string must still ignore text inside it
  const midViewportVars = dbg.collectInlineVariables(enLines, 2, 6);
  assert.deepEqual(
    midViewportVars.map((v) => `${v.line}:${v.name}`),
    ['5:total', '5:alpha', '5:beta', '6:total']
  );

  // Kannada Unicode (knu) with visibility modifier, types, builtins, keywords, and multiline '''
  const knuLines = [
    'ಸಾರ್ವ ಕ್ರಿಯೆ ಕೂಡಿಸು(ಮೊದಲ: ಸಂಖ್ಯೆ, ಎರಡನೇ: ಸಂಖ್ಯೆ) -> ಸಂಖ್ಯೆ:',
    "    ಟಿಪ್ಪಣಿ = '''",
    '    ಸುಳ್ಳು_ಚರ = 99',
    "    '''",
    '    ಮೊತ್ತ = ಮೊದಲ + ಎರಡನೇ',
    '    ಆದರೆ ಮೊತ್ತ > 0:',
    '        ಮುದ್ರಿಸು(ಮೊತ್ತ)',
    '    ಕೊಡು ಮೊತ್ತ',
  ];
  const knuVars = dbg.collectInlineVariables(knuLines, 0, knuLines.length - 1);
  assert.deepEqual(
    knuVars.map((v) => `${v.line}:${v.name}`),
    [
      '0:ಮೊದಲ',
      '0:ಎರಡನೇ',
      '1:ಟಿಪ್ಪಣಿ',
      '4:ಮೊತ್ತ',
      '4:ಮೊದಲ',
      '4:ಎರಡನೇ',
      '5:ಮೊತ್ತ',
      '6:ಮೊತ್ತ',
      '7:ಮೊತ್ತ',
    ]
  );
});

// ---------------------------------------------------------------------------
// 4. Extension: BOM & Shebang (#!) Profile Detection and Switching
// ---------------------------------------------------------------------------

test('extension: detectProfileFromLines and planProfileSwitch handle UTF-8 BOM and #! shebang', () => {
  assert.equal(ext.detectProfileFromLines(['# kirana: language=knu']), 'knu');
  assert.equal(ext.detectProfileFromLines(['\uFEFF# kirana: language=kn']), 'kn');
  assert.equal(ext.detectProfileFromLines(['#!/usr/bin/env kirana', '# kirana: language=knu']), 'knu');
  assert.equal(ext.detectProfileFromLines(['\uFEFF#!/usr/bin/env kirana', '# kirana: language=kn']), 'kn');
  assert.equal(ext.detectProfileFromLines(['print("hello")']), 'en');

  // Switching profile preserves BOM on line 0
  assert.deepEqual(
    ext.planProfileSwitch(['\uFEFF# kirana: language=en', 'x = 1'], 'knu'),
    { action: 'replaceLine', line: 0, text: '\uFEFF# kirana: language=knu' }
  );
  assert.deepEqual(
    ext.planProfileSwitch(['\uFEFFx = 1'], 'kn'),
    { action: 'insertAt', line: 0, col: 1, text: '# kirana: language=kn\n' }
  );

  // Switching profile preserves #! shebang on line 0
  assert.deepEqual(
    ext.planProfileSwitch(['#!/usr/bin/env kirana', '# kirana: language=en', 'x = 1'], 'knu'),
    { action: 'replaceLine', line: 1, text: '# kirana: language=knu' }
  );
  assert.deepEqual(
    ext.planProfileSwitch(['#!/usr/bin/env kirana', 'x = 1'], 'kn'),
    { action: 'insertAt', line: 1, col: 0, text: '# kirana: language=kn\n' }
  );
  assert.deepEqual(
    ext.planProfileSwitch(['#!/usr/bin/env kirana'], 'knu'),
    { action: 'insertAt', line: 0, col: 21, text: '\n# kirana: language=knu' }
  );
});

// ---------------------------------------------------------------------------
// 5. Linter: Relative Path Resolution, Platform Case Key & Range Clamping
// ---------------------------------------------------------------------------

test('linter: resolves relative finding paths against cwd, normalizes case only on win32, and clamps columns', () => {
  const cwd = path.resolve(os.tmpdir(), 'kirana-ws-proj');
  assert.equal(
    linter.resolveDiagnosticPath(path.join('src', 'app.krn'), cwd, null),
    path.resolve(cwd, 'src', 'app.krn')
  );

  const absTarget = path.resolve(cwd, 'lib', 'mod.krn');
  assert.equal(linter.resolveDiagnosticPath(absTarget, cwd, null), absTarget);

  assert.equal(linter.pathKey('C:\\Proj\\App.krn', 'win32'), path.normalize('C:\\Proj\\App.krn').toLowerCase());
  assert.equal(linter.pathKey('/Proj/App.krn', 'linux'), path.normalize('/Proj/App.krn'));
  assert.notEqual(linter.pathKey('/Proj/App.krn', 'linux'), linter.pathKey('/Proj/app.krn', 'linux'));

  // Column clamping to line length
  assert.deepEqual(linter.computeDiagnosticRange(3, 5, 10), { line: 2, startCol: 4, endCol: 10 });
  assert.deepEqual(linter.computeDiagnosticRange(1, 1, 0), { line: 0, startCol: 0, endCol: 0 });
  assert.deepEqual(linter.computeDiagnosticRange(2, 3, 40, 8), { line: 1, startCol: 2, endCol: 7 });
});

// ---------------------------------------------------------------------------
// 6. Packaging & Command Parity: All contributed commands registered in Desktop & Web
// ---------------------------------------------------------------------------

test('commands: every contributed command in package.json is registered in both desktop and web entrypoints', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const contributed = pkg.contributes.commands.map((c) => c.command);

  const desktopSrc = [
    fs.readFileSync(path.join(ROOT, 'src/extension.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src/debugger.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src/linter.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src/ecosystemView.js'), 'utf8'),
  ].join('\n');
  const webSrc = fs.readFileSync(path.join(ROOT, 'src/webExtension.js'), 'utf8');

  for (const cmd of contributed) {
    assert.ok(desktopSrc.includes(`'${cmd}'`), `Desktop extension missing command registration: ${cmd}`);
    assert.ok(webSrc.includes(`'${cmd}'`), `Web extension missing command registration: ${cmd}`);
  }
});

// ---------------------------------------------------------------------------
// 7. Embedded Board Map Schema, Pin Conflict Detection & Visual Editor HTML
// ---------------------------------------------------------------------------

test('embedded: schemas parse cleanly, detectPinConflicts catches duplicates, and HTML escapes untrusted text', () => {
  for (const rel of ['schemas/board.map.schema.json', 'schemas/kirana.schema.json']) {
    const schema = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    assert.ok(schema.$schema, `${rel} must declare $schema`);
  }

  const cleanMap = {
    schema_version: 1,
    name: 'stm32f4',
    target: 'thumb-freestanding-eabi',
    pins: { LED: { pin: 'PC13' }, BTN: { pin: 'PA0' } },
    uarts: { CONSOLE: { tx_pin: 'PA9', rx_pin: 'PA10' } },
  };
  assert.deepEqual(boardMapEditor.detectPinConflicts(cleanMap), []);

  const conflictMap = {
    schema_version: 1,
    name: 'bad_board<script>alert(1)</script>',
    target: 'thumb-freestanding-eabi',
    pins: { LED: { pin: 'PA5' } },
    spis: { FLASH: { sck_pin: 'pa5', mosi_pin: 'PA7' } },
  };
  const conflicts = boardMapEditor.detectPinConflicts(conflictMap);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].pin, 'PA5');
  assert.deepEqual(conflicts[0].owners, ['Pin.LED', 'Spi.FLASH.sck']);

  const html = boardMapEditor.renderBoardMapHtml('nonce123', conflictMap, null, conflicts);
  assert.ok(html.includes("script-src 'nonce-nonce123'"));
  assert.ok(!html.includes('<script>alert(1)</script>'), 'untrusted map name must be HTML/JSON escaped');
});

test('toolchain: Windows ZIP inspection and extraction via env vars works cleanly', { skip: process.platform !== 'win32' }, async () => {
  const { execFileSync } = require('node:child_process');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kirana-zip-test-'));
  const srcDir = path.join(tmpRoot, 'src');
  const stageDir = path.join(tmpRoot, 'stage');
  const zipPath = path.join(tmpRoot, "sample'quote.zip");
  try {
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(stageDir, { recursive: true });
    fs.writeFileSync(path.join(srcDir, 'kirana.exe'), 'dummy-binary');
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory($env:ZSRC, $env:ZDST)',
      ],
      { env: { ...process.env, ZSRC: srcDir, ZDST: zipPath }, windowsHide: true }
    );
    await toolchain.inspectAndExtractZip(zipPath, stageDir);
    toolchain.assertNoSymlinksAndContained(stageDir);
    assert.equal(fs.readFileSync(path.join(stageDir, 'kirana.exe'), 'utf8'), 'dummy-binary');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
