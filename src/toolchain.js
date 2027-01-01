const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { execFile } = require('child_process');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

const REPO = 'rvanveshana/kiranalang';
const IS_WIN = process.platform === 'win32';
const EXE_EXT = IS_WIN ? '.exe' : '';
const VERSION_TAG_RE = /^v?\d+\.\d+(\.\d+)?(-[0-9A-Za-z.-]+)?$/;
const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 30000;

function kiranaHomeDir() {
  if (IS_WIN) {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'kirana');
  }
  return path.join(os.homedir(), '.local', 'kirana');
}

function versionsDir() {
  return path.join(kiranaHomeDir(), 'versions');
}

function defaultBinDir() {
  return kiranaHomeDir();
}

function isValidVersionTag(ver) {
  const s = String(ver || '').trim();
  if (!s || s.length > 64) return false;
  if (s.includes('..') || s.includes('/') || s.includes('\\') || s.includes('\0')) return false;
  return VERSION_TAG_RE.test(s);
}

function normalizeTag(ver) {
  const s = String(ver || '').trim();
  if (!isValidVersionTag(s)) return '';
  return s.startsWith('v') ? s : `v${s}`;
}

function resolveVersionDir(tag, baseDir = versionsDir()) {
  const normTag = normalizeTag(tag);
  if (!normTag) {
    throw new Error(`Invalid KiranaLang version tag: "${tag}"`);
  }
  const resolvedBase = path.resolve(baseDir);
  const targetDir = path.resolve(resolvedBase, normTag);
  const rel = path.relative(resolvedBase, targetDir);
  if (!rel || rel === '.' || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) {
    throw new Error(`Unsafe version target directory for tag "${tag}"`);
  }
  return targetDir;
}

function isPathInsideDir(candidatePath, baseDir) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const rel = path.relative(resolvedBase, resolvedCandidate);
  return Boolean(rel) && rel !== '.' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function isDefaultCliName(value) {
  const v = String(value || '').trim().toLowerCase();
  return !v || v === 'kirana' || v === 'kirana.exe';
}

function isDefaultLspName(value) {
  const v = String(value || '').trim().toLowerCase();
  return !v || v === 'kirana-lsp' || v === 'kirana-lsp.exe';
}

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 15000, windowsHide: true, ...opts }, (err, stdout, stderr) => {
      if (err) reject(Object.assign(err, { stdout: String(stdout || ''), stderr: String(stderr || '') }));
      else resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

async function probeBinaryVersion(binPath) {
  try {
    const { stdout, stderr } = await execFileAsync(binPath, ['--version'], { timeout: 4000 });
    const text = (stdout + '\n' + stderr).trim();
    const m = text.match(/kirana\s+([^\s]+)/i);
    return m ? m[1] : (text.split(/\r?\n/)[0] || 'unknown');
  } catch (_) {
    return null;
  }
}

function readProjectConfig(projectRoot) {
  if (!projectRoot) return null;
  const manifestPath = path.join(projectRoot, 'kirana.json');
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return { path: manifestPath, data: JSON.parse(fs.readFileSync(manifestPath, 'utf8')) };
  } catch (_) {
    return null;
  }
}

function candidateLspForCli(cliPath) {
  if (isDefaultCliName(cliPath)) return `kirana-lsp${EXE_EXT}`;
  const sibling = path.join(path.dirname(cliPath), `kirana-lsp${EXE_EXT}`);
  return fs.existsSync(sibling) ? sibling : `kirana-lsp${EXE_EXT}`;
}

function listInstalledVersions(baseVersionsDir = versionsDir(), baseGlobalDir = defaultBinDir()) {
  const results = [];
  const seen = new Set();

  const add = (label, cliPath, source) => {
    const norm = path.resolve(cliPath);
    if (seen.has(norm) || !fs.existsSync(norm)) return;
    seen.add(norm);
    results.push({ label, cliPath: norm, lspPath: candidateLspForCli(norm), source });
  };

  const vDir = baseVersionsDir;
  if (fs.existsSync(vDir)) {
    const entries = fs.readdirSync(vDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && isValidVersionTag(d.name))
      .map((d) => d.name)
      .sort()
      .reverse();
    for (const tag of entries) {
      try {
        const dir = resolveVersionDir(tag, vDir);
        add(tag, path.join(dir, `kirana${EXE_EXT}`), 'managed');
      } catch (_) {}
    }
  }

  add(
    IS_WIN ? 'global (%LOCALAPPDATA%\\kirana)' : 'global (~/.local/kirana)',
    path.join(baseGlobalDir, `kirana${EXE_EXT}`),
    'global'
  );

  return results;
}

function getScopedConfiguration(folderUri) {
  if (!vscode || !vscode.workspace) return null;
  return vscode.workspace.getConfiguration('kirana', folderUri || undefined);
}

// Resolve active KiranaLang toolchain for a project.
// In untrusted workspaces, kirana.json pins, workspace-scoped cliPath/lspPath,
// and repo-local zig-out/bin binaries are strictly ignored.
async function resolveToolchain(projectRoot, options = {}) {
  const vs = options.vscode || vscode;
  const isTrusted = options.isTrusted !== undefined
    ? Boolean(options.isTrusted)
    : Boolean(vs?.workspace?.isTrusted);
  const probe = options.probeBinaryVersion || probeBinaryVersion;
  const vDir = options.versionsDir || versionsDir();
  const gDir = options.defaultBinDir || defaultBinDir();

  let folderUri = options.folderUri || null;
  if (!folderUri && projectRoot && vs?.workspace?.getWorkspaceFolder && vs?.Uri?.file) {
    const folder = vs.workspace.getWorkspaceFolder(vs.Uri.file(projectRoot));
    if (folder) folderUri = folder.uri;
  }

  const cfg = options.config || (vs?.workspace?.getConfiguration ? vs.workspace.getConfiguration('kirana', folderUri || undefined) : null);
  const cliInspect = cfg?.inspect ? cfg.inspect('cliPath') : null;
  const lspInspect = cfg?.inspect ? cfg.inspect('lspPath') : null;

  const globalCli = String(cliInspect?.globalValue || '').trim();
  const globalLsp = String(lspInspect?.globalValue || '').trim();
  const workspaceCli = isTrusted
    ? String(cliInspect?.workspaceFolderValue || cliInspect?.workspaceValue || '').trim()
    : '';
  const workspaceLsp = isTrusted
    ? String(lspInspect?.workspaceFolderValue || lspInspect?.workspaceValue || '').trim()
    : '';

  const configuredCli = isTrusted
    ? String((cfg?.get ? cfg.get('cliPath', '') : '') || '').trim()
    : globalCli;
  const configuredLsp = isTrusted
    ? String((cfg?.get ? cfg.get('lspPath', '') : '') || '').trim()
    : globalLsp;

  const candidates = [];
  let pinnedTag = null;

  const proj = isTrusted ? readProjectConfig(projectRoot) : null;
  const rawPinnedVersion = proj?.data?.kiranaVersion;
  if (rawPinnedVersion) {
    const normTag = normalizeTag(rawPinnedVersion);
    if (normTag) {
      pinnedTag = normTag;
    }
  }

  // 1. Explicit workspace/folder custom binary (when not pointing into managed versionsDir)
  // takes precedence over kirana.json so selecting a custom binary always works.
  if (isTrusted && !isDefaultCliName(workspaceCli) && !isPathInsideDir(workspaceCli, vDir)) {
    candidates.push({
      cliPath: workspaceCli,
      lspPath: !isDefaultLspName(workspaceLsp) ? workspaceLsp : candidateLspForCli(workspaceCli),
      source: 'setting (kirana.cliPath)',
    });
  }

  // 2. Project-pinned version in kirana.json (trusted workspaces only, validated tag)
  if (pinnedTag) {
    try {
      const pinnedDir = resolveVersionDir(pinnedTag, vDir);
      const pinnedPath = path.join(pinnedDir, `kirana${EXE_EXT}`);
      candidates.push({
        cliPath: pinnedPath,
        lspPath: candidateLspForCli(pinnedPath),
        source: `kirana.json (${pinnedTag})`,
        pinnedTag,
      });
    } catch (_) {}
  }

  // 3. Explicit VS Code setting (global or workspace-managed path)
  if (!isDefaultCliName(configuredCli)) {
    candidates.push({
      cliPath: configuredCli,
      lspPath: !isDefaultLspName(configuredLsp) ? configuredLsp : candidateLspForCli(configuredCli),
      source: 'setting (kirana.cliPath)',
    });
  }

  // 4. System PATH
  candidates.push({ cliPath: `kirana${EXE_EXT}`, lspPath: `kirana-lsp${EXE_EXT}`, source: 'PATH' });

  // 5. Default LocalData installation (%LOCALAPPDATA%\kirana or ~/.local/kirana)
  const homeBin = path.join(gDir, `kirana${EXE_EXT}`);
  candidates.push({
    cliPath: homeBin,
    lspPath: candidateLspForCli(homeBin),
    source: IS_WIN ? '%LOCALAPPDATA%\\kirana' : '~/.local/kirana',
  });

  // 6. Local repo build (trusted workspaces only)
  if (isTrusted && projectRoot) {
    const devBin = path.join(projectRoot, 'zig-out', 'bin', `kirana${EXE_EXT}`);
    candidates.push({ cliPath: devBin, lspPath: candidateLspForCli(devBin), source: 'zig-out/bin' });
  }

  const seenPaths = new Set();
  for (const c of candidates) {
    const dedupKey = IS_WIN ? c.cliPath.toLowerCase() : c.cliPath;
    if (seenPaths.has(dedupKey)) continue;
    seenPaths.add(dedupKey);
    if (path.isAbsolute(c.cliPath) && !fs.existsSync(c.cliPath)) continue;
    const version = await probe(c.cliPath);
    if (version) {
      return { installed: true, version, ...c };
    }
  }

  return {
    installed: false,
    version: null,
    cliPath: !isDefaultCliName(configuredCli) ? configuredCli : `kirana${EXE_EXT}`,
    lspPath: !isDefaultLspName(configuredLsp) ? configuredLsp : `kirana-lsp${EXE_EXT}`,
    source: 'not found',
    pinnedTag,
  };
}

function platformAssetName() {
  if (process.platform === 'win32') return { name: 'kirana-windows-x86_64.zip', ext: 'zip' };
  if (process.platform === 'linux') {
    return {
      name: process.arch === 'arm64' ? 'kirana-linux-aarch64.tar.gz' : 'kirana-linux-x86_64.tar.gz',
      ext: 'tar.gz',
    };
  }
  if (process.platform === 'darwin') {
    return {
      name: process.arch === 'arm64' ? 'kirana-macos-aarch64.tar.gz' : 'kirana-macos-x86_64.tar.gz',
      ext: 'tar.gz',
    };
  }
  return null;
}

function assertHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (_) {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`Refusing non-HTTPS URL: ${parsed.protocol}`);
  }
  return parsed;
}

function httpsGetText(url, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = assertHttpsUrl(url);
    } catch (err) {
      return reject(err);
    }

    const req = https.get(parsed, { headers: { 'User-Agent': 'kiranalang-vscode' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) {
          return reject(new Error(`Too many redirects fetching ${url}`));
        }
        let nextUrl;
        try {
          nextUrl = new URL(res.headers.location, parsed).toString();
          assertHttpsUrl(nextUrl);
        } catch (err) {
          return reject(err);
        }
        return httpsGetText(nextUrl, redirectsLeft - 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        const err = new Error(`HTTP ${res.statusCode} fetching ${url}`);
        err.statusCode = res.statusCode;
        return reject(err);
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { body += d; });
      res.on('end', () => resolve(body));
      res.on('error', reject);
    });
    req.setTimeout(REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error(`Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s: ${url}`));
    });
    req.on('error', reject);
  });
}

async function fetchJson(url) {
  const body = await httpsGetText(url);
  return JSON.parse(body);
}

function downloadFile(url, destPath, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = assertHttpsUrl(url);
    } catch (err) {
      return reject(err);
    }

    const req = https.get(parsed, { headers: { 'User-Agent': 'kiranalang-vscode' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) {
          return reject(new Error(`Too many redirects downloading ${url}`));
        }
        let nextUrl;
        try {
          nextUrl = new URL(res.headers.location, parsed).toString();
          assertHttpsUrl(nextUrl);
        } catch (err) {
          return reject(err);
        }
        return downloadFile(nextUrl, destPath, redirectsLeft - 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        const err = new Error(`HTTP ${res.statusCode} downloading ${url}`);
        err.statusCode = res.statusCode;
        return reject(err);
      }
      const out = fs.createWriteStream(destPath);
      const cleanupAndReject = (err) => {
        out.destroy();
        try { fs.rmSync(destPath, { force: true }); } catch (_) {}
        reject(err);
      };
      res.on('error', cleanupAndReject);
      out.on('error', cleanupAndReject);
      out.on('finish', () => out.close((closeErr) => (closeErr ? reject(closeErr) : resolve())));
      res.pipe(out);
    });
    req.setTimeout(REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error(`Download timed out after ${REQUEST_TIMEOUT_MS / 1000}s: ${url}`));
    });
    req.on('error', (err) => {
      try { fs.rmSync(destPath, { force: true }); } catch (_) {}
      reject(err);
    });
  });
}

function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

function parseSha256Sums(text, assetName) {
  if (!text || !assetName) return null;
  const target = String(assetName).trim();
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([0-9a-fA-F]{64})\s+[*]?(.+)$/);
    if (!m) continue;
    const expectedHash = m[1].toLowerCase();
    const rawFile = m[2].trim().replace(/^\.\//, '').replace(/^\.\\/, '');
    if (rawFile === target || path.posix.basename(rawFile.replace(/\\/g, '/')) === target) {
      return expectedHash;
    }
  }
  return null;
}

function validateArchiveEntryPaths(entries) {
  for (const rawEntry of entries) {
    const entry = String(rawEntry || '');
    if (!entry) continue;
    if (entry.includes('\0')) {
      throw new Error(`Archive contains NUL byte in entry path`);
    }
    if (/^[A-Za-z]:/.test(entry) || entry.startsWith('/') || entry.startsWith('\\')) {
      throw new Error(`Archive contains unsafe absolute path: "${entry}"`);
    }
    const normalized = entry.replace(/\\/g, '/');
    const parts = normalized.split('/');
    for (const seg of parts) {
      if (seg === '..') {
        throw new Error(`Archive contains path traversal entry: "${entry}"`);
      }
    }
  }
}

function assertNoSymlinksAndContained(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) {
        throw new Error(`Archive contains forbidden symbolic link: "${entry.name}"`);
      }
      if (!isPathInsideDir(full, resolvedRoot)) {
        throw new Error(`Extracted file escapes staging directory: "${full}"`);
      }
      if (stat.isDirectory()) {
        walk(full);
      }
    }
  };
  walk(resolvedRoot);
}

async function inspectAndExtractZip(archivePath, stagingDir) {
  // Inspect entries using .NET ZipFile via environment variable (zero string interpolation)
  const inspectScript = [
    'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
    '$zip = [System.IO.Compression.ZipFile]::OpenRead($env:KIRANA_ZIP_SRC);',
    'try {',
    '  foreach ($e in $zip.Entries) {',
    '    $unixMode = ($e.ExternalAttributes -shr 16) -band 0xF000;',
    '    $isLink = if ($unixMode -eq 0xA000) { "L" } else { "F" };',
    '    Write-Output "$isLink`t$($e.FullName)"',
    '  }',
    '} finally { $zip.Dispose() }',
  ].join(' ');

  const { stdout } = await execFileAsync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-Command', inspectScript],
    {
      timeout: 30000,
      env: { ...process.env, KIRANA_ZIP_SRC: archivePath },
    }
  );

  const entryPaths = [];
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const tabIdx = line.indexOf('\t');
    if (tabIdx < 0) continue;
    const kind = line.slice(0, tabIdx).trim();
    const entryPath = line.slice(tabIdx + 1);
    if (kind === 'L') {
      throw new Error(`ZIP archive contains forbidden symbolic link: "${entryPath}"`);
    }
    entryPaths.push(entryPath);
  }
  validateArchiveEntryPaths(entryPaths);

  await execFileAsync(
    'powershell',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      'Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory($env:KIRANA_ZIP_SRC, $env:KIRANA_ZIP_DST)',
    ],
    {
      timeout: 60000,
      env: { ...process.env, KIRANA_ZIP_SRC: archivePath, KIRANA_ZIP_DST: stagingDir },
    }
  );
}

async function inspectAndExtractTarGz(archivePath, stagingDir) {
  const { stdout: listOut } = await execFileAsync('tar', ['-tzf', archivePath], { timeout: 30000 });
  const entryPaths = listOut.split(/\r?\n/).filter((l) => l.length > 0);
  validateArchiveEntryPaths(entryPaths);

  const { stdout: verboseOut } = await execFileAsync('tar', ['-tvzf', archivePath], { timeout: 30000 });
  for (const line of verboseOut.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const typeChar = trimmed[0];
    if (typeChar === 'l' || typeChar === 'h' || typeChar === 'c' || typeChar === 'b') {
      throw new Error(`TAR archive contains forbidden link/device entry: "${trimmed}"`);
    }
  }

  await execFileAsync('tar', ['-xzf', archivePath, '-C', stagingDir], { timeout: 60000 });
}

async function verifyOptionalChecksum(normTag, assetName, archivePath, outputChannel) {
  const sumsUrl = `https://github.com/${REPO}/releases/download/${normTag}/SHA256SUMS`;
  let sumsText;
  try {
    sumsText = await httpsGetText(sumsUrl);
  } catch (err) {
    if (err && err.statusCode === 404) {
      outputChannel?.appendLine(`[toolchain] No SHA256SUMS asset published for ${normTag}; skipping checksum verification.`);
      return { verified: false, reason: 'missing' };
    }
    throw new Error(`Failed to fetch SHA256SUMS for ${normTag}: ${err?.message || err}`);
  }

  const expected = parseSha256Sums(sumsText, assetName);
  if (!expected) {
    outputChannel?.appendLine(`[toolchain] SHA256SUMS for ${normTag} does not list ${assetName}; skipping checksum verification.`);
    return { verified: false, reason: 'unlisted' };
  }

  const actual = await computeFileSha256(archivePath);
  if (actual !== expected) {
    throw new Error(`SHA-256 checksum mismatch for ${assetName}: expected ${expected}, got ${actual}`);
  }
  outputChannel?.appendLine(`[toolchain] Verified SHA-256 checksum for ${assetName}: ${actual}`);
  return { verified: true, sha256: actual };
}

async function fetchReleases() {
  const list = await fetchJson(`https://api.github.com/repos/${REPO}/releases?per_page=15`);
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && !r.draft && r.tag_name && isValidVersionTag(r.tag_name))
    .map((r) => ({
      tag: r.tag_name,
      name: r.name || r.tag_name,
      prerelease: Boolean(r.prerelease),
      assets: Array.isArray(r.assets) ? r.assets : [],
    }));
}

async function installReleaseVersion(tag, alsoSetGlobal = false, outputChannel = null) {
  const assetSpec = platformAssetName();
  if (!assetSpec) {
    throw new Error(`Unsupported platform: ${process.platform}/${process.arch}`);
  }
  const normTag = normalizeTag(tag);
  if (!normTag) {
    throw new Error(`Invalid KiranaLang version tag: "${tag}"`);
  }
  const targetDir = resolveVersionDir(normTag);
  const url = `https://github.com/${REPO}/releases/download/${normTag}/${assetSpec.name}`;
  const nonce = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const tmpArchive = path.join(os.tmpdir(), `kirana-${normTag}-${nonce}.${assetSpec.ext}`);
  const stagingDir = path.join(os.tmpdir(), `kirana-stage-${normTag}-${nonce}`);

  const runInstall = async (progress) => {
    try {
      progress?.report({ message: `Downloading ${assetSpec.name}…` });
      await downloadFile(url, tmpArchive);

      progress?.report({ message: 'Verifying download checksum…' });
      await verifyOptionalChecksum(normTag, assetSpec.name, tmpArchive, outputChannel);

      progress?.report({ message: 'Validating and extracting archive…' });
      fs.mkdirSync(stagingDir, { recursive: true });
      if (assetSpec.ext === 'zip') {
        await inspectAndExtractZip(tmpArchive, stagingDir);
      } else {
        await inspectAndExtractTarGz(tmpArchive, stagingDir);
      }
      assertNoSymlinksAndContained(stagingDir);

      const stagedCli = path.join(stagingDir, `kirana${EXE_EXT}`);
      if (!fs.existsSync(stagedCli)) {
        throw new Error(`Downloaded archive did not contain kirana${EXE_EXT}`);
      }

      progress?.report({ message: `Installing to ${targetDir}…` });
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.mkdirSync(targetDir, { recursive: true });
      for (const entry of fs.readdirSync(stagingDir, { withFileTypes: true })) {
        fs.cpSync(path.join(stagingDir, entry.name), path.join(targetDir, entry.name), {
          recursive: true,
          force: true,
        });
      }

      if (!IS_WIN) {
        for (const name of ['kirana', 'kirana-lsp']) {
          const p = path.join(targetDir, name);
          if (fs.existsSync(p)) fs.chmodSync(p, 0o755);
        }
      }

      if (alsoSetGlobal) {
        progress?.report({ message: `Updating ${defaultBinDir()}…` });
        const gDir = defaultBinDir();
        fs.mkdirSync(gDir, { recursive: true });
        for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
          fs.cpSync(path.join(targetDir, entry.name), path.join(gDir, entry.name), {
            recursive: true,
            force: true,
          });
        }
      }

      const cliPath = path.join(targetDir, `kirana${EXE_EXT}`);
      return { tag: normTag, cliPath, lspPath: candidateLspForCli(cliPath) };
    } finally {
      try { fs.rmSync(tmpArchive, { force: true }); } catch (_) {}
      try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
    }
  };

  if (vscode?.window?.withProgress) {
    return vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `KiranaLang: Installing ${normTag}…`,
        cancellable: false,
      },
      runInstall
    );
  }
  return runInstall(null);
}

async function pinProjectVersion(projectRoot, tag, cliPath, lspPath, options = {}) {
  const { folderUri = null, clearPinnedVersion = false } = options;
  const isTrusted = Boolean(vscode?.workspace?.isTrusted);

  let folder = null;
  if (folderUri && vscode?.workspace?.getWorkspaceFolder) {
    folder = vscode.workspace.getWorkspaceFolder(folderUri) || null;
  } else if (projectRoot && vscode?.workspace?.getWorkspaceFolder && vscode?.Uri?.file) {
    folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(projectRoot)) || null;
  }

  const cfg = getScopedConfiguration(folder ? folder.uri : undefined);
  if (cfg) {
    const target = isTrusted && folder
      ? vscode.ConfigurationTarget.WorkspaceFolder
      : (isTrusted && vscode.workspace.workspaceFolders?.length
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global);
    await cfg.update('cliPath', cliPath, target);
    await cfg.update('lspPath', lspPath, target);
  }

  if (isTrusted && projectRoot) {
    const manifestPath = path.join(projectRoot, 'kirana.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (tag) {
          const normTag = normalizeTag(tag);
          if (normTag) {
            data.kiranaVersion = normTag;
            fs.writeFileSync(manifestPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
          }
        } else if (clearPinnedVersion && Object.prototype.hasOwnProperty.call(data, 'kiranaVersion')) {
          delete data.kiranaVersion;
          fs.writeFileSync(manifestPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
        }
      } catch (_) {}
    }
  }
}

module.exports = {
  resolveToolchain,
  listInstalledVersions,
  fetchReleases,
  installReleaseVersion,
  pinProjectVersion,
  normalizeTag,
  isValidVersionTag,
  resolveVersionDir,
  validateArchiveEntryPaths,
  assertNoSymlinksAndContained,
  inspectAndExtractZip,
  parseSha256Sums,
  computeFileSha256,
  assertHttpsUrl,
  candidateLspForCli,
  versionsDir,
  defaultBinDir,
};
