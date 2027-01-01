# How to Configure Toolchains, Offline Installs, and Workspace Security

Pin per-project KiranaLang versions, point VS Code at custom or air-gapped binaries, understand SHA-256 archive verification, and troubleshoot `PATH` and Workspace Trust issues.

---

## Toolchain Resolution Precedence

When you open a `.krn` file on Desktop VS Code, `resolveToolchain()` in `src/toolchain.js` probes candidates in strict priority order and picks the first executable that responds to `--version`:

| Priority | Source | Active in Trusted Workspace | Active in Restricted Mode |
| :---: | :--- | :---: | :---: |
| 1 | Workspace/folder `kirana.cliPath` pointing outside managed `versions/` | Yes | **No** |
| 2 | `kiranaVersion` pinned in `<projectRoot>/kirana.json` (`versions/<tag>/kirana`) | Yes | **No** |
| 3 | Configured `kirana.cliPath` (User setting, or managed workspace path) | Yes | User setting only |
| 4 | System `PATH` (`kirana` / `kirana.exe`) | Yes | Yes |
| 5 | Default LocalData install (`%LOCALAPPDATA%\kirana` or `~/.local/kirana`) | Yes | Yes |
| 6 | Repo-local build (`<projectRoot>/zig-out/bin/kirana`) | Yes | **No** |

For any custom `kirana` binary, `candidateLspForCli()` automatically looks for a sibling `kirana-lsp` executable in the same directory before falling back to `kirana-lsp` on `PATH` (or an explicit `kirana.lspPath`).

---

## Pin a Specific Version Per Project

1. Click the **Kirana version badge** in the bottom-right status bar (or run **`KiranaLang: Select / Manage Version for Project`**).
2. Choose **`Install Specific Version (Per-Project)…`** (or run **`KiranaLang: Install Specific Version`** directly).
3. Select a release tag (for example `v0.7.0`) from the Quick Pick list.

What happens next:
- The release archive downloads into `<versionsDir>/<tag>/` outside your Git repository.
- In a trusted workspace with an existing `kirana.json`, `pinProjectVersion()` writes `"kiranaVersion": "v0.7.0"` into `kirana.json` and updates workspace-folder `kirana.cliPath` and `kirana.lspPath`.
- The toolchain cache clears and `kirana-lsp` restarts against the newly selected version.

When another developer opens that repository and trusts the workspace, if the pinned tag is not yet installed locally, VS Code shows a warning banner with a one-click **`Install <tag>`** button.

---

## Point a Workspace at a Local Compiler Build or Custom Binary

If you build KiranaLang from source (for example `zig-out/bin/kirana`) or maintain a custom install path:

1. Run **`KiranaLang: Select / Manage Version for Project`** → **`Browse for Local kirana Binary…`**.
2. Pick your `kirana` (`kirana.exe` on Windows) executable.
3. The extension:
   - Updates `kirana.cliPath` and sibling `kirana.lspPath` scoped to the active workspace folder.
   - Removes any conflicting `kiranaVersion` pin in `kirana.json` (`clearPinnedVersion: true`) so your local binary always wins.
   - Restarts `kirana-lsp`.

You can also configure global paths manually in User Settings (`settings.json`):

```json
{
  "kirana.cliPath": "C:\\Tools\\kirana\\kirana.exe",
  "kirana.lspPath": "C:\\Tools\\kirana\\kirana-lsp.exe",
  "kirana.lint.executablePath": "C:\\Tools\\kirana\\kiranalint.exe"
}
```

---

## Air-Gapped and Offline Installations

In environments without internet access to `api.github.com` or `github.com`:

1. Transfer the `.vsix` extension file and the matching platform release archive from [KiranaLang Releases](https://github.com/rvanveshana/kiranalang/releases):
   - Windows x64: `kirana-windows-x86_64.zip`
   - Linux x64 / arm64: `kirana-linux-x86_64.tar.gz` / `kirana-linux-aarch64.tar.gz`
   - macOS x64 / arm64: `kirana-macos-x86_64.tar.gz` / `kirana-macos-aarch64.tar.gz`
2. Verify the archive locally against the release's `SHA256SUMS` file.
3. Extract `kirana` and `kirana-lsp` into your standard LocalData folder (or any directory of your choice):
   - **Windows:** `%LOCALAPPDATA%\kirana\versions\v0.7.0\` (or `%LOCALAPPDATA%\kirana\`)
   - **Linux / macOS:** `~/.local/kirana/versions/v0.7.0/` (or `~/.local/kirana/`), and `chmod +x kirana kirana-lsp`.
4. Install the extension offline via `code --install-extension kiranalang-0.7.1.vsix`.
5. If you extracted outside the default LocalData path, set `kirana.cliPath` and `kirana.lspPath` in User Settings.

Offline JSON Schema IntelliSense for `kirana.json` and `*.map.json` is bundled directly inside `schemas/` and requires no network access.

---

## Download Verification and Archive Safety Guarantees

Every managed download performed by `src/toolchain.js` (and `src/kpkgBridge.js`) enforces:

- **Strict semver tag validation:** `isValidVersionTag()` matches `^v?\d+\.\d+(\.\d+)?(-[0-9A-Za-z.-]+)?$`, caps length at 64 characters, and rejects `..`, `/`, `\`, and NUL bytes before building any URL or path.
- **Confined installation directory:** `resolveVersionDir()` verifies the target folder is a direct child inside `versionsDir()`.
- **HTTPS-only transport:** `assertHttpsUrl()` rejects non-`https:` schemes on initial requests and every redirect hop (maximum **5 redirects**, **30-second** request/download timeout).
- **SHA-256 verification:** Downloads the release `SHA256SUMS` (or `SHA256SUMS.txt` for `kpkg`), parses the digest for the platform archive, and aborts on any hash mismatch.
- **Pre-extraction archive audit:**
  - `validateArchiveEntryPaths()` blocks `..` traversal, absolute POSIX/Windows paths, drive letters (`C:\...`), and NUL bytes.
  - Windows ZIP archives are inspected and extracted via .NET `System.IO.Compression.ZipFile` using environment variables (`KIRANA_ZIP_SRC`, `KIRANA_ZIP_DST`) with zero shell string interpolation, rejecting Unix symlink attributes (`0xA000`).
  - POSIX `.tar.gz` archives are audited with `tar -tzf` and `tar -tvzf`, rejecting symlinks (`l`), hard links (`h`), and device nodes (`c`, `b`).
  - `assertNoSymlinksAndContained()` walks the isolated staging directory after extraction to confirm zero symlinks and strict containment before copying into `versions/<tag>/`.

---

## Workspace Trust (Restricted Mode)

`package.json` declares `"untrustedWorkspaces": { "supported": "limited" }` and marks four executable/runtime settings as `"restricted": true`:

- `kirana.cliPath`
- `kirana.lspPath`
- `kirana.lint.executablePath`
- `kirana.wasmUrl`

In an untrusted workspace:
- Opening a cloned repository never executes `<repo>/zig-out/bin/kirana`, never honors `kirana.json` `kiranaVersion` pins, and ignores workspace-scoped overrides of those four settings.
- Project-scoped `kpkg` mutations (`add`, `remove`, `sync`) are blocked.
- As soon as you grant trust (`onDidGrantWorkspaceTrust`), the extension clears its toolchain cache, re-resolves the workspace toolchain, and restarts `kirana-lsp` automatically.

---

## Troubleshooting

- **`kirana.json` version pin is ignored:** Check whether the workspace is in Restricted Mode (**Workspaces: Manage Workspace Trust**), and confirm `kiranaVersion` is a valid semver tag such as `"v0.7.0"` (strings like `"latest"` are intentionally rejected).
- **Stale binary still used after editing `kirana.cliPath`:** Run **`KiranaLang: Restart Language Server`** to force cache invalidation and restart `kirana-lsp`.
- **`kirana` works in terminal but VS Code cannot find it:** GUI launches on macOS/Linux sometimes do not inherit shell `PATH` additions from `.zshrc`/`.bashrc`. Set `kirana.cliPath` explicitly in User Settings or install into `~/.local/kirana/`.

---

## Related Guides

- [Settings Reference](../reference/settings.md)
- [Extension Architecture](../topics/extension-architecture.md)
- [Tutorial 1: Setup and First Run](../tutorials/01-setup-and-first-run.md)
