# Toolchain Management & Workspace Trust Security

## 1. Per-Project Version Pinning (`kirana.json`)

Click the **Kirana version indicator** in the bottom-right status bar (or run **`KiranaLang: Select / Manage Version for Project`**) to:

- **Update to the Latest Release** (downloads from GitHub Releases and updates global + project binaries).
- **Install a Specific Version** (e.g., `v0.6.1`) and pin `"kiranaVersion": "v0.6.1"` inside your project's `kirana.json`.
- **Browse for a Local Binary** (for compiler contributors building from source in `zig-out/bin/`).

All managed toolchains live outside your repository in your user LocalData folder (`%LOCALAPPDATA%\kirana\versions\` on Windows, `~/.local/kirana/versions/` on Linux/macOS).

## 2. Security & Workspace Trust

`kirana-vscode` enforces strict security guarantees:

- **HTTPS-only downloads & SHA-256 checksum verification** against official `SHA256SUMS` before extracting any toolchain archive.
- **Archive path-traversal & symlink rejection** (`../`, absolute paths, NUL bytes, and symlink escapes are blocked prior to extraction).
- **VS Code Restricted Mode (`untrustedWorkspaces: "limited"`)**: In untrusted workspaces, workspace-local `kirana.json` toolchain pins, custom workspace `cliPath`/`lspPath`/`kirana.lint.executablePath` overrides, and local `zig-out/bin/` binaries are strictly disabled so opening an unknown repository can never execute untrusted local binaries.
