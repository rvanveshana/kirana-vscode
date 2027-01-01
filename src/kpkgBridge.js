const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const toolchain = require('./toolchain');

const KPKG_REPO = 'rvanveshana/kiranapkg';
const KPKG_TIMEOUT_MS = 120000;

function exeName(stem, platform = process.platform) {
  return platform === 'win32' ? `${stem}.exe` : stem;
}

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

function getGlobalBinDir(env = process.env, platform = process.platform) {
  return path.join(getKpkgHome(env, platform), 'bin');
}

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

function resolveKpkgBinary(cliPath = '', env = process.env, platform = process.platform) {
  return resolveManagedToolBinary('kpkg', cliPath, env, platform);
}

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
