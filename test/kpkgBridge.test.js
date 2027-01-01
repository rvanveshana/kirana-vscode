const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const kpkg = require('../src/kpkgBridge');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('getKpkgHome honors KPKG_HOME override and OS defaults', () => {
  assert.equal(kpkg.getKpkgHome({ KPKG_HOME: '/custom/kpkg' }, 'linux'), '/custom/kpkg');
  assert.equal(
    kpkg.getKpkgHome({ LOCALAPPDATA: 'C:\\Users\\Demo\\AppData\\Local' }, 'win32'),
    path.join('C:\\Users\\Demo\\AppData\\Local', 'kirana')
  );
  assert.equal(
    kpkg.getKpkgHome({ XDG_DATA_HOME: '/home/demo/.local/share' }, 'linux'),
    path.join('/home/demo/.local/share', 'kirana')
  );
});

test('resolveManagedToolBinary prefers bundled binary next to kirana CLI then global bin', () => {
  const tmp = makeTempDir('kirana-vscode-kpkg-bin-');
  try {
    const cliDir = path.join(tmp, 'toolchain');
    const kpkgHome = path.join(tmp, 'kpkg_home');
    const globalBin = path.join(kpkgHome, 'bin');
    fs.mkdirSync(cliDir, { recursive: true });
    fs.mkdirSync(globalBin, { recursive: true });

    const fname = kpkg.exeName('kpkg', process.platform);
    const globalExe = path.join(globalBin, fname);
    fs.writeFileSync(globalExe, 'global-stub');

    // Only global exists -> resolves global bin
    assert.equal(
      kpkg.resolveKpkgBinary(path.join(cliDir, kpkg.exeName('kirana', process.platform)), { KPKG_HOME: kpkgHome, PATH: '' }, process.platform),
      globalExe
    );

    // Bundled next to kirana CLI -> takes priority over global bin
    const bundledExe = path.join(cliDir, fname);
    fs.writeFileSync(bundledExe, 'bundled-stub');
    assert.equal(
      kpkg.resolveKpkgBinary(path.join(cliDir, kpkg.exeName('kirana', process.platform)), { KPKG_HOME: kpkgHome, PATH: '' }, process.platform),
      bundledExe
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('discoverBoardMaps finds project .kirana/deps/kirana-embedded and global SDK boards', () => {
  const tmp = makeTempDir('kirana-vscode-boards-');
  try {
    const projRoot = path.join(tmp, 'my-firmware');
    const projBoardDir = path.join(projRoot, '.kirana', 'deps', 'kirana-embedded', 'boards', 'stm32f411_blackpill');
    fs.mkdirSync(projBoardDir, { recursive: true });
    fs.writeFileSync(
      path.join(projBoardDir, 'board.map.json'),
      JSON.stringify({ schema_version: 1, board: 'STM32F411 BlackPill', target: 'thumb-freestanding-eabi' })
    );

    const kpkgHome = path.join(tmp, 'kpkg_home');
    const sdkRoot = path.join(kpkgHome, 'global', 'kirana-embedded', 'v0.1.0');
    const globalBoardDir = path.join(sdkRoot, 'boards', 'rp2040_pico');
    fs.mkdirSync(globalBoardDir, { recursive: true });
    fs.writeFileSync(
      path.join(globalBoardDir, 'board.map.json'),
      JSON.stringify({ schema_version: 1, board: 'Raspberry Pi Pico', target: 'thumb-freestanding-eabi' })
    );
    fs.writeFileSync(
      path.join(kpkgHome, 'global', 'installed.json'),
      JSON.stringify({ 'kirana-embedded': { version: 'v0.1.0', path: sdkRoot } })
    );

    const boards = kpkg.discoverBoardMaps(projRoot, { KPKG_HOME: kpkgHome }, process.platform);
    assert.equal(boards.length, 2);
    assert.equal(boards[0].board, 'STM32F411 BlackPill');
    assert.equal(boards[0].source, 'project-dep');
    assert.equal(boards[1].board, 'Raspberry Pi Pico');
    assert.match(boards[1].source, /global/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('parseKpkgJsonOutput and formatDiagnosticSummary surface kpkg error codes and hints', () => {
  const sample = JSON.stringify({
    ok: false,
    command: 'add',
    version: '0.1.0',
    data: {},
    diagnostics: {
      errors: 1,
      warnings: 0,
      infos: 0,
      items: [
        {
          level: 'error',
          code: 'E_UNKNOWN_PACKAGE',
          message: "Package 'kirnalint' was not found in the registry.",
          hint: "Did you mean 'kiranalint'?",
        },
      ],
    },
  });
  const parsed = kpkg.parseKpkgJsonOutput(`noise before json\n${sample}`);
  assert.ok(parsed);
  assert.equal(parsed.ok, false);
  const summary = kpkg.formatDiagnosticSummary(parsed);
  assert.match(summary, /E_UNKNOWN_PACKAGE/);
  assert.match(summary, /Did you mean 'kiranalint'/);
});
