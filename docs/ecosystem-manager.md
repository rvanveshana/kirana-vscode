# Kirana Ecosystem Manager (`kpkg`)

The **Kirana Ecosystem** Activity Bar view brings the entire KiranaLang package ecosystem into VS Code with one-click installation, updates, and board discovery — powered directly by `kpkg` (`rvanveshana/kiranapkg`).

## What You Can Manage From the Sidebar

Open the **KiranaLang** icon in the VS Code Activity Bar to see three focused sections:

1. **Tools & CLI**: Install or remove `kiranapkg` (`kpkg`), `kiranalint`, `kiranadoc`, and `kiranareport` globally into your shared Kirana LocalData directory (`%LOCALAPPDATA%\kirana\bin` on Windows, `~/.local/kirana/bin` on Linux/macOS).
2. **Embedded SDK & Boards**: Install `kirana-embedded` (globally or as a standard project dependency in `.kirana/deps/kirana-embedded`) and click any discovered MCU board (`STM32F411`, `RP2040 Pico`, `ESP32-C3`, etc.) to open it directly in the **Visual Pin-Mux Board Map Editor**.
3. **Project Libraries**: View and manage `dependencies` and `devDependencies` from `kirana.json`, install official libraries (`kiranaui`, `kiranadb`, `kiranaimg`, `kiranaonnx`, `kiranavec`), or click **Add Package (Registry / Git / URL / Path)…** to install any third-party Kirana package from:
   - Official / custom registries (`kiranavec@^0.1.1`)
   - GitHub repositories (`github:owner/repo@v1.0.0`)
   - Any Git server (`git+https://gitlab.com/org/lib.git#main`)
   - Direct HTTPS archives (`https://releases.example.com/pkg.tar.gz`)
   - Local folders (`path:../shared-lib`)

## Automatic Tool & Board Integration

You do not need to manually edit paths after installing packages through `kpkg`:

- **KiranaLint**: Live KEP-001/002 diagnostics automatically discover globally installed `kiranalint` from `kpkg` even if `kiranalint` is not yet on your shell `PATH`.
- **KiranaDoc & KiranaReport**: Run `KiranaLang: Build Docs (KiranaDoc)` or `KiranaLang: Generate Test Report (KiranaReport)` from the Command Palette — if the tool is missing, VS Code offers a one-click install via `kpkg`.
- **Embedded Board Maps**: `KiranaLang: Select Embedded Board Map` automatically lists workspace `.map.json` files, project `.kirana/deps/kirana-embedded/boards/`, and globally installed `kirana-embedded` boards.

## Security & Workspace Trust

- `kpkg` verifies `SHA256SUMS.txt`, blocks Zip-Slip path traversal before extraction, rejects plain `http://` URLs, and validates that every archive is a genuine Kirana package.
- Modifying project dependencies (`kpkg add`, `kpkg sync`, `kpkg remove`) is restricted to **Trusted Workspaces**.
