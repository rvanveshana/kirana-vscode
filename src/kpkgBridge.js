const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const toolchain = require('./toolchain');

/**
 * GitHub `owner/repo` slug for official `kpkg` (`kiranapkg`) releases.
 *
 * @type {string}
 */
const KPKG_REPO = 'rvanveshana/kiranapkg';
const KPKG_TIMEOUT_MS = 120000;

/**
 * Appends `.exe` to a binary stem on Windows (`win32`) and leaves it unchanged
 * on POSIX platforms.
 *
 * @param {string} stem - Base executable name without extension (e.g. `'kpkg'`, `'kiranalint'`).
 * @param {string} [platform=process.platform] - Node platform identifier.
 * @returns {string} Platform-appropriate executable filename.
 *
 * @example
 * exeName('kpkg', 'win32');  // => 'kpkg.exe'
 * exeName('kpkg', 'linux');  // => 'kpkg'
 */
function exeName(stem, platform = process.platform) {
  return platform === 'win32' ? `${stem}.exe` : stem;
}

/**
 * Resolves the root directory where `kpkg` stores global binaries, caches, and
 * installed package indices.
 *
 * Resolution precedence:
 * 1. `env.KPKG_HOME` when non-empty.
 * 2. Windows: `<LOCALAPPDATA>\kirana` (falling back to `~/AppData/Local/kirana`).
 * 3. POSIX: `<XDG_DATA_HOME>/kirana` (falling back to `~/.local/kirana`).
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment map to inspect.
 * @param {string} [platform=process.platform] - Target OS platform.
 * @returns {string} Absolute path to the `kpkg` home directory.
 *
 * @example
 * // Custom KPKG_HOME override (useful in CI or isolated test runs)
 * getKpkgHome({ KPKG_HOME: '/opt/kirana-cache' }, 'linux');
 * // => '/opt/kirana-cache'
 *
 * @example
 * // Default Windows LocalData location
 * getKpkgHome({ LOCALAPPDATA: 'C:\\Users\\Dev\\AppData\\Local' }, 'win32');
 * // => 'C:\\Users\\Dev\\AppData\\Local\\kirana'
 */
function getKpkgHome(env = process.env, platform = process.platform) {
  if (env.KPKG_HOME && String(env.KPKG_HOME).trim()) {
    return String(env.KPKG_HOME).trim();
  }
  if (platform === 'win32') {
    const base = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'kirana');
  }
  const xdg = env.XDG_DATA_HOME || path.join(os.homedir(), '.local');
  return path.join(xdg, 'kirana');
}

/**
 * Returns the directory containing globally installed Kirana ecosystem tool
 * binaries (`<KPKG_HOME>/bin`).
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment map forwarded to {@link getKpkgHome}.
 * @param {string} [platform=process.platform] - Target OS platform.
 * @returns {string} Absolute path to the global `bin` directory.
 *
 * @example
 * getGlobalBinDir({ KPKG_HOME: '/srv/kirana' }, 'linux');
 * // => '/srv/kirana/bin'
 */
function getGlobalBinDir(env = process.env, platform = process.platform) {
  return path.join(getKpkgHome(env, platform), 'bin');
}

/**
 * Locates a managed Kirana ecosystem binary (`kpkg`, `kiranalint`, `kiranadoc`,
 * `kiranareport`) without requiring the user to edit shell `PATH`.
 *
 * Search order:
 * 1. Sibling binary in the same directory as `cliPath` (bundled toolchain).
 * 2. Globally installed binary under `<KPKG_HOME>/bin`.
 * 3. Every directory listed in `env.PATH` / `env.Path` (stripping surrounding quotes).
 *
 * @param {string} toolStem - Executable stem without `.exe` (e.g. `'kiranalint'`, `'kiranadoc'`).
 * @param {string} [cliPath=''] - Optional path to the active `kirana` CLI executable.
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment map for `KPKG_HOME` and `PATH`.
 * @param {string} [platform=process.platform] - Target OS platform.
 * @returns {string | null} First existing executable path, or `null` if not found.
 *
 * @example
 * // Preferring a sibling binary next to the active kirana CLI
 * const lintBin = resolveManagedToolBinary('kiranalint', '/home/dev/.local/kirana/versions/v0.7.0/kirana');
 *
 * @example
 * // Falling back to <KPKG_HOME>/bin or PATH when cliPath is omitted
 * const docBin = resolveManagedToolBinary('kiranadoc');
 * // => '/home/dev/.local/kirana/bin/kiranadoc' or null
 */
function resolveManagedToolBinary(toolStem, cliPath = '', env = process.env, platform = process.platform) {
  const fname = exeName(toolStem, platform);
  const candidates = [];
  if (cliPath) {
    candidates.push(path.join(path.dirname(cliPath), fname));
  }
  candidates.push(path.join(getGlobalBinDir(env, platform), fname));
  for (const cand of candidates) {
    if (cand && fs.existsSync(cand)) {
      return cand;
    }
  }
  const pathEnv = String(env.PATH || env.Path || '');
  const sep = platform === 'win32' ? ';' : ':';
  for (const dir of pathEnv.split(sep)) {
    const clean = dir.trim().replace(/^"|"$/g, '');
    if (!clean) continue;
    const cand = path.join(clean, fname);
    if (fs.existsSync(cand)) return cand;
  }
  return null;
}

/**
 * Resolves the `kpkg` executable path using {@link resolveManagedToolBinary}.
 *
 * Checks next to `cliPath`, then `<KPKG_HOME>/bin`, then system `PATH`.
 *
 * @param {string} [cliPath=''] - Optional path to the active `kirana` CLI executable.
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment map.
 * @param {string} [platform=process.platform] - Target OS platform.
 * @returns {string | null} Path to `kpkg` / `kpkg.exe`, or `null` if not installed.
 *
 * @example
 * const kpkgPath = resolveKpkgBinary('/path/to/kirana');
 */
function resolveKpkgBinary(cliPath = '', env = process.env, platform = process.platform) {
  return resolveManagedToolBinary('kpkg', cliPath, env, platform);
}

/**
 * Reads the global `kpkg` installation registry (`<KPKG_HOME>/global/installed.json`).
 *
 * Returns an empty object when the file does not exist or contains invalid JSON,
 * so UI callers never fail when `kpkg` has not been used yet.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment map.
 * @param {string} [platform=process.platform] - Target OS platform.
 * @returns {Record<string, { version?: string, path?: string }>} Map of globally installed package names to metadata.
 *
 * @example
 * const installed = readGlobalIndex();
 * if (installed.kiranalint) {
 *   console.log('kiranalint version:', installed.kiranalint.version);
 * }
 */
function readGlobalIndex(env = process.env, platform = process.platform) {
  const idxPath = path.join(getKpkgHome(env, platform), 'global', 'installed.json');
  if (!fs.existsSync(idxPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

/**
 * Reads and parses `kirana.json` from a project root directory.
 *
 * Returns `null` when `projectRoot` is empty, `kirana.json` is absent, or the
 * file cannot be parsed as JSON.
 *
 * @param {string | null | undefined} projectRoot - Absolute path to the project directory.
 * @returns {object | null} Parsed manifest object, or `null` if unavailable.
 *
 * @example
 * const manifest = readProjectManifest('/workspace/my-app');
 * const deps = manifest?.dependencies || {};
 */
function readProjectManifest(projectRoot) {
  if (!projectRoot) return null;
  const manifestPath = path.join(projectRoot, 'kirana.json');
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (_) {
    return null;
  }
}

function scanBoardsDir(boardsDir, sourceLabel) {
  const results = [];
  if (!boardsDir || !fs.existsSync(boardsDir)) return results;
  let entries = [];
  try {
    entries = fs.readdirSync(boardsDir, { withFileTypes: true });
  } catch (_) {
    return results;
  }
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const mapPath = path.join(boardsDir, ent.name, 'board.map.json');
    if (!fs.existsSync(mapPath)) continue;
    let boardTitle = ent.name;
    let target = '';
    try {
      const parsed = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
      if (parsed.board) boardTitle = String(parsed.board);
      if (parsed.target) target = String(parsed.target);
    } catch (_) {}
    results.push({
      id: ent.name,
      board: boardTitle,
      target,
      mapPath,
      source: sourceLabel,
    });
  }
  return results;
}

/**
 * Discovers installed embedded MCU board maps (`board.map.json`) from both the
 * active project and global `kirana-embedded` SDK installations.
 *
 * Scans in priority order:
 * 1. Project dependency: `<projectRoot>/.kirana/deps/kirana-embedded/boards/*\/board.map.json` (source `'project-dep'`).
 * 2. Global SDK path from `<KPKG_HOME>/global/installed.json` (`kirana-embedded.path`), or the latest version directory under `<KPKG_HOME>/global/kirana-embedded/`.
 *
 * Deduplicates entries by `(source, mapPath)` and reads optional `board` and
 * `target` labels from each JSON file.
 *
 * @param {string} [projectRoot=''] - Active workspace/project root directory.
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment map for `KPKG_HOME`.
 * @param {string} [platform=process.platform] - Target OS platform.
 * @returns {Array<{ id: string, board: string, target: string, mapPath: string, source: string }>}
 *   Discovered board map descriptors ready for quick picks and the Ecosystem sidebar.
 *
 * @example
 * const boards = discoverBoardMaps('/workspace/sensor-node');
 * // => [
 * //   { id: 'stm32f411_blackpill', board: 'STM32F411 BlackPill', target: 'thumb-freestanding-eabi', mapPath: '...', source: 'project-dep' },
 * //   { id: 'rp2040_pico', board: 'Raspberry Pi Pico', target: 'thumb-freestanding-eabi', mapPath: '...', source: 'global (v0.1.0)' }
 * // ]
 *
 * @example
 * // Global-only discovery when no project folder is open
 * const globalBoards = discoverBoardMaps('');
 */
function discoverBoardMaps(projectRoot = '', env = process.env, platform = process.platform) {
  const found = [];
  const seenIds = new Set();
  const pushUnique = (list) => {
    for (const item of list) {
      const key = `${item.source}:${item.mapPath}`;
      if (!seenIds.has(key)) {
        seenIds.add(key);
        found.push(item);
      }
    }
  };

  // 1. Project library (.kirana/deps/kirana-embedded/boards/) — standardized library layout!
  if (projectRoot) {
    const projSdkBoards = path.join(projectRoot, '.kirana', 'deps', 'kirana-embedded', 'boards');
    pushUnique(scanBoardsDir(projSdkBoards, 'project-dep'));
  }

  // 2. Global SDK (<KPKG_HOME>/global/kirana-embedded/<ver>/boards/)
  const gIdx = readGlobalIndex(env, platform);
  const gEmb = gIdx['kirana-embedded'];
  if (gEmb && gEmb.path) {
    pushUnique(scanBoardsDir(path.join(gEmb.path, 'boards'), `global (${gEmb.version || 'sdk'})`));
  } else {
    const gBase = path.join(getKpkgHome(env, platform), 'global', 'kirana-embedded');
    if (fs.existsSync(gBase)) {
      try {
        const vers = fs.readdirSync(gBase).sort().reverse();
        if (vers.length > 0) {
          pushUnique(scanBoardsDir(path.join(gBase, vers[0], 'boards'), `global (${vers[0]})`));
        }
      } catch (_) {}
    }
  }
  return found;
}

/**
 * Extracts and parses the JSON envelope emitted by `kpkg ... --json`.
 *
 * Tolerates non-JSON preamble text written before the opening `{` (such as
 * progress notices or shell banners). Returns `null` when no JSON object is
 * present or parsing fails.
 *
 * @param {string | null | undefined} stdout - Raw standard output captured from `kpkg`.
 * @returns {object | null} Parsed `kpkg` response payload, or `null` if invalid.
 *
 * @example
 * parseKpkgJsonOutput('notice: syncing\n{"ok":true,"data":{"installed":["kiranavec"]}}');
 * // => { ok: true, data: { installed: ['kiranavec'] } }
 *
 * @example
 * // Non-JSON output returns null cleanly
 * parseKpkgJsonOutput('fatal error without json');
 * // => null
 */
function parseKpkgJsonOutput(stdout) {
  const text = String(stdout || '').trim();
  const idx = text.indexOf('{');
  if (idx < 0) return null;
  try {
    return JSON.parse(text.slice(idx));
  } catch (_) {
    return null;
  }
}

/**
 * Formats the primary diagnostic from a `kpkg --json` response into a concise
 * single-line string suitable for VS Code notification banners.
 *
 * Prefers the first `'error'` diagnostic if present; otherwise falls back to
 * the last diagnostic item. Appends `Hint: <hint>` when provided by `kpkg`.
 * Returns `''` if `payload.diagnostics.items` is absent or empty.
 *
 * @param {object | null | undefined} payload - Parsed `kpkg --json` payload.
 * @returns {string} Formatted `[code] message Hint: ...` summary or `''`.
 *
 * @example
 * formatDiagnosticSummary({
 *   diagnostics: {
 *     items: [{
 *       level: 'error',
 *       code: 'E_UNKNOWN_PACKAGE',
 *       message: "Package 'kirnalint' was not found.",
 *       hint: "Did you mean 'kiranalint'?",
 *     }],
 *   },
 * });
 * // => "[E_UNKNOWN_PACKAGE] Package 'kirnalint' was not found. Hint: Did you mean 'kiranalint'?"
 *
 * @example
 * // Empty or missing diagnostics return an empty string
 * formatDiagnosticSummary({ ok: true });
 * // => ''
 */
function formatDiagnosticSummary(payload) {
  if (!payload || !payload.diagnostics || !Array.isArray(payload.diagnostics.items)) {
    return '';
  }
  const items = payload.diagnostics.items;
  const errs = items.filter((d) => d.level === 'error');
  const chosen = errs.length > 0 ? errs[0] : items[items.length - 1];
  if (!chosen) return '';
  const hint = chosen.hint ? ` Hint: ${chosen.hint}` : '';
  return `[${chosen.code || chosen.level}] ${chosen.message}${hint}`;
}

/**
 * Downloads and installs the latest non-draft `kpkg` binary from GitHub
 * Releases (`rvanveshana/kiranapkg`) into `<KPKG_HOME>/bin`.
 *
 * Verifies the archive against `SHA256SUMS.txt` when published, extracts inside
 * an isolated staging folder under `<KPKG_HOME>/staging/`, marks the binary
 * executable (`0o755`) on POSIX systems, and always removes staging files in a
 * `finally` block.
 *
 * @param {import('vscode').OutputChannel | null} [outputChannel=null] - Optional output channel for progress logs.
 * @returns {Promise<string>} Absolute path to the installed `kpkg` executable.
 * @throws {Error} When the current platform/arch is unsupported, no release or matching asset exists, SHA-256 verification fails, or extraction omits the `kpkg` binary.
 *
 * @example
 * const kpkgPath = await installKpkgBinary(outputChannel);
 * console.log('Installed kpkg at:', kpkgPath);
 */
async function installKpkgBinary(outputChannel = null) {
  const target = toolchain.detectPlatformTarget();
  if (!target) {
    throw new Error(`Unsupported platform/arch for kpkg auto-install: ${process.platform}/${process.arch}`);
  }
  const apiUrl = `https://api.github.com/repos/${KPKG_REPO}/releases?per_page=10`;
  const raw = await toolchain.httpsGetBuffer(apiUrl);
  const releases = JSON.parse(raw.toString('utf8'));
  if (!Array.isArray(releases) || releases.length === 0) {
    throw new Error('No kiranapkg releases found on GitHub.');
  }
  const rel = releases.find((r) => !r.draft) || releases[0];
  const assetName = `kiranapkg-${target.name}.${target.ext}`;
  const asset = (rel.assets || []).find((a) => a.name === assetName);
  if (!asset) {
    throw new Error(`No kpkg binary asset '${assetName}' found in release ${rel.tag_name}.`);
  }
  const shaAsset = (rel.assets || []).find((a) => a.name === 'SHA256SUMS.txt');
  const binDir = getGlobalBinDir();
  const tmpDir = path.join(getKpkgHome(), 'staging', `kpkg-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(binDir, { recursive: true });
  const arcPath = path.join(tmpDir, assetName);
  try {
    outputChannel?.appendLine(`[kpkg] Downloading ${assetName} (${rel.tag_name})...`);
    await toolchain.httpsDownloadToFile(asset.browser_download_url, arcPath);
    if (shaAsset) {
      const sumsText = (await toolchain.httpsGetBuffer(shaAsset.browser_download_url)).toString('utf8');
      const expected = toolchain.parseSha256Sums(sumsText).get(assetName);
      if (expected) {
        const actual = toolchain.computeFileSha256(arcPath);
        if (actual !== expected) {
          throw new Error(`SHA-256 mismatch for ${assetName}: expected ${expected}, got ${actual}`);
        }
        outputChannel?.appendLine(`[kpkg] Verified SHA-256 (${actual.slice(0, 12)}...).`);
      }
    }
    const extractDir = path.join(tmpDir, 'out');
    fs.mkdirSync(extractDir, { recursive: true });
    await toolchain.extractArchiveSafe(arcPath, extractDir, target.ext);
    const binFile = exeName('kpkg');
    const srcBin = path.join(extractDir, binFile);
    if (!fs.existsSync(srcBin)) {
      throw new Error(`Extracted kpkg archive did not contain ${binFile}.`);
    }
    const dstBin = path.join(binDir, binFile);
    fs.copyFileSync(srcBin, dstBin);
    if (process.platform !== 'win32') {
      fs.chmodSync(dstBin, 0o755);
    }
    outputChannel?.appendLine(`[kpkg] Installed kpkg ${rel.tag_name} to ${dstBin}`);
    return dstBin;
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  }
}

/**
 * Executes `kpkg` with `--json` appended and returns the parsed structured
 * response envelope.
 *
 * Automatically bootstraps `kpkg` when `options.autoInstall` is `true` and no
 * binary is currently installed. If `kpkg` is still unavailable, returns a
 * structured error object with `missingBinary: true` and diagnostic code
 * `E_KPKG_MISSING` rather than rejecting. Enforces a 120-second timeout and an
 * 8 MiB output buffer limit.
 *
 * @param {string[]} args - `kpkg` subcommand and arguments (excluding `--json`, which is added automatically).
 * @param {{
 *   cwd?: string,
 *   cliPath?: string,
 *   autoInstall?: boolean,
 *   outputChannel?: import('vscode').OutputChannel | null
 * }} [options={}] - Execution options.
 * @returns {Promise<{ ok: boolean, missingBinary?: boolean, data?: object, error?: string, diagnostics?: object }>}
 *   Parsed `kpkg` JSON payload or structured fallback error envelope.
 *
 * @example
 * // Syncing dependencies for the active project
 * const res = await runKpkgJson(['sync'], { cwd: projectRoot, cliPath, autoInstall: true });
 * if (!res.ok) {
 *   console.error(formatDiagnosticSummary(res) || res.error);
 * }
 *
 * @example
 * // Installing a package globally without modifying project manifest
 * const res = await runKpkgJson(['add', 'kiranalint', '-g'], { autoInstall: true, outputChannel });
 */
async function runKpkgJson(args, options = {}) {
  const { cwd = process.cwd(), cliPath = '', autoInstall = false, outputChannel = null } = options;
  let kpkgBin = resolveKpkgBinary(cliPath);
  if (!kpkgBin && autoInstall) {
    kpkgBin = await installKpkgBinary(outputChannel);
  }
  if (!kpkgBin) {
    return {
      ok: false,
      missingBinary: true,
      error: 'kpkg executable not found.',
      diagnostics: {
        errors: 1,
        warnings: 0,
        infos: 0,
        items: [{
          level: 'error',
          code: 'E_KPKG_MISSING',
          message: 'kpkg package manager is not installed yet.',
          hint: 'Click "Install kpkg" in the Kirana Ecosystem view or update KiranaLang.'
        }],
      },
    };
  }
  const fullArgs = [...args, '--json'];
  return new Promise((resolve) => {
    execFile(
      kpkgBin,
      fullArgs,
      { cwd, timeout: KPKG_TIMEOUT_MS, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const parsed = parseKpkgJsonOutput(stdout);
        if (parsed) {
          resolve(parsed);
          return;
        }
        resolve({
          ok: false,
          error: String(stderr || err?.message || 'kpkg exited with non-JSON output').trim(),
          diagnostics: { errors: 1, warnings: 0, infos: 0, items: [] },
        });
      }
    );
  });
}

module.exports = {
  KPKG_REPO,
  exeName,
  getKpkgHome,
  getGlobalBinDir,
  resolveManagedToolBinary,
  resolveKpkgBinary,
  readGlobalIndex,
  readProjectManifest,
  discoverBoardMaps,
  parseKpkgJsonOutput,
  formatDiagnosticSummary,
  installKpkgBinary,
  runKpkgJson,
};
