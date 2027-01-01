const path = require('path');
const kpkg = require('./kpkgBridge');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

const TOOL_CATALOG = [
  { name: 'kiranapkg', desc: 'Package Manager (kpkg)', scope: 'global' },
  { name: 'kiranalint', desc: 'KEP-001/002 Linter', scope: 'global' },
  { name: 'kiranadoc', desc: 'Static Docs Generator', scope: 'global' },
  { name: 'kiranareport', desc: 'HTML/JUnit Test Reporters', scope: 'global' },
];

const LIB_CATALOG = [
  { name: 'kiranaui', desc: 'Native GPU Desktop UI' },
  { name: 'kiranadb', desc: 'Async SQLite ORM & BlobCache' },
  { name: 'kiranaimg', desc: 'RAW/EXIF & Color Grading' },
  { name: 'kiranaonnx', desc: 'Local GPU/CPU ONNX Bridge' },
  { name: 'kiranavec', desc: 'Vector Search & pHash' },
  { name: 'kirana-embedded', desc: 'Embedded MCU SDK (Project Library)' },
];

/**
 * VS Code `TreeDataProvider` powering the **Kirana Ecosystem** Activity Bar
 * view (`kirana.ecosystemView`).
 *
 * Displays three top-level sections:
 * - **Tools & CLI**: global tools (`kiranapkg`, `kiranalint`, `kiranadoc`, `kiranareport`) with install/remove inline actions.
 * - **Embedded SDK & Boards**: `kirana-embedded` status plus clickable board maps discovered from project `.kirana/deps/kirana-embedded/boards/` and global SDK installs.
 * - **Project Libraries**: `dependencies` and `devDependencies` from `kirana.json`, official catalog libraries (`kiranaui`, `kiranadb`, `kiranaimg`, `kiranaonnx`, `kiranavec`, `kirana-embedded`), and a custom package prompt.
 *
 * @example
 * const provider = new EcosystemTreeProvider(() => ({
 *   root: getActiveProjectRoot(),
 *   cliPath: activeToolchain?.cliPath || '',
 * }));
 * vscode.window.registerTreeDataProvider('kirana.ecosystemView', provider);
 */
class EcosystemTreeProvider {
  /**
   * Creates a new Ecosystem sidebar tree provider.
   *
   * @param {() => { root: string | null, cliPath: string }} getContextFn - Callback returning the active project root and cached `kirana` CLI path.
   */
  constructor(getContextFn) {
    this._getContext = getContextFn;
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;
  }

  /**
   * Triggers a full refresh of the Ecosystem tree view.
   *
   * @returns {void}
   */
  refresh() {
    this._onDidChangeTreeData.fire();
  }

  /**
   * Returns the VS Code `TreeItem` representation for a node.
   *
   * @param {import('vscode').TreeItem} element - Tree element produced by {@link getChildren}.
   * @returns {import('vscode').TreeItem} The item as-is.
   */
  getTreeItem(element) {
    return element;
  }

  /**
   * Resolves top-level sections (when `element` is falsy) or child items for
   * `'tools'`, `'embedded'`, and `'project'` sections.
   *
   * @param {import('vscode').TreeItem & { sectionId?: string }} [element] - Parent section node, or `undefined` for root.
   * @returns {Promise<import('vscode').TreeItem[]>} Child tree items for the requested level.
   */
  async getChildren(element) {
    const ctx = this._getContext();
    const projectRoot = ctx.root || '';
    const cliPath = ctx.cliPath || '';
    const globalIdx = kpkg.readGlobalIndex();
    const manifest = kpkg.readProjectManifest(projectRoot);
    const boards = kpkg.discoverBoardMaps(projectRoot);

    if (!element) {
      return [
        this._makeSection('tools', 'Tools & CLI', 'tools', vscode.TreeItemCollapsibleState.Expanded),
        this._makeSection('embedded', `Embedded SDK & Boards (${boards.length})`, 'circuit-board', vscode.TreeItemCollapsibleState.Expanded),
        this._makeSection('project', 'Project Libraries', 'package', vscode.TreeItemCollapsibleState.Expanded),
      ];
    }

    if (element.sectionId === 'tools') {
      const items = [];
      const kpkgBin = kpkg.resolveKpkgBinary(cliPath);
      for (const tool of TOOL_CATALOG) {
        const installed = tool.name === 'kiranapkg'
          ? Boolean(kpkgBin)
          : Boolean(globalIdx[tool.name] || kpkg.resolveManagedToolBinary(tool.name, cliPath));
        const ver = globalIdx[tool.name]?.version || (installed ? 'installed' : 'not installed');
        const item = new vscode.TreeItem(tool.name, vscode.TreeItemCollapsibleState.None);
        item.description = `${ver} · ${tool.desc}`;
        item.iconPath = new vscode.ThemeIcon(installed ? 'pass-filled' : 'cloud-download');
        item.contextValue = installed ? 'kiranaGlobalInstalled' : 'kiranaGlobalAvailable';
        item.pkgName = tool.name;
        item.pkgScope = 'global';
        item.tooltip = `${tool.name} (${ver})\n${tool.desc}`;
        items.push(item);
      }
      return items;
    }

    if (element.sectionId === 'embedded') {
      const items = [];
      const embGlobal = globalIdx['kirana-embedded'];
      const embItem = new vscode.TreeItem(
        'kirana-embedded',
        vscode.TreeItemCollapsibleState.None
      );
      embItem.description = embGlobal
        ? `${embGlobal.version} (global)`
        : (boards.length > 0 ? 'project library' : 'not installed');
      embItem.iconPath = new vscode.ThemeIcon(
        embGlobal || boards.length > 0 ? 'pass-filled' : 'cloud-download'
      );
      embItem.contextValue = embGlobal ? 'kiranaGlobalInstalled' : 'kiranaGlobalAvailable';
      embItem.pkgName = 'kirana-embedded';
      embItem.pkgScope = 'global';
      items.push(embItem);

      for (const b of boards) {
        const bItem = new vscode.TreeItem(b.board, vscode.TreeItemCollapsibleState.None);
        bItem.description = b.target ? `${b.target} · ${b.source}` : b.source;
        bItem.iconPath = new vscode.ThemeIcon('chip');
        bItem.tooltip = `${b.mapPath}\nClick to open in Visual Pin-Mux Board Map Editor`;
        bItem.command = {
          command: 'vscode.openWith',
          title: 'Open Visual Board Map Editor',
          arguments: [vscode.Uri.file(b.mapPath), 'kirana.boardMapEditor'],
        };
        items.push(bItem);
      }
      return items;
    }

    if (element.sectionId === 'project') {
      const items = [];
      const deps = manifest?.dependencies || {};
      const devDeps = manifest?.devDependencies || {};
      const declaredKeys = new Set([...Object.keys(deps), ...Object.keys(devDeps)]);

      const addCustom = new vscode.TreeItem('Add Package (Registry / Git / URL / Path)…', vscode.TreeItemCollapsibleState.None);
      addCustom.iconPath = new vscode.ThemeIcon('add');
      addCustom.command = { command: 'kirana.addPackage', title: 'Add Package' };
      items.push(addCustom);

      for (const name of Object.keys(deps)) {
        const item = new vscode.TreeItem(name, vscode.TreeItemCollapsibleState.None);
        item.description = `${deps[name]} (dep)`;
        item.iconPath = new vscode.ThemeIcon('library');
        item.contextValue = 'kiranaProjectInstalled';
        item.pkgName = name;
        item.pkgScope = 'project';
        items.push(item);
      }
      for (const name of Object.keys(devDeps)) {
        const item = new vscode.TreeItem(name, vscode.TreeItemCollapsibleState.None);
        item.description = `${devDeps[name]} (dev)`;
        item.iconPath = new vscode.ThemeIcon('beaker');
        item.contextValue = 'kiranaProjectInstalled';
        item.pkgName = name;
        item.pkgScope = 'project';
        items.push(item);
      }
      for (const lib of LIB_CATALOG) {
        if (declaredKeys.has(lib.name)) continue;
        const item = new vscode.TreeItem(lib.name, vscode.TreeItemCollapsibleState.None);
        item.description = lib.desc;
        item.iconPath = new vscode.ThemeIcon('cloud-download');
        item.contextValue = 'kiranaProjectAvailable';
        item.pkgName = lib.name;
        item.pkgScope = 'project';
        items.push(item);
      }
      return items;
    }

    return [];
  }

  _makeSection(sectionId, label, icon, state) {
    const item = new vscode.TreeItem(label, state);
    item.sectionId = sectionId;
    item.iconPath = new vscode.ThemeIcon(icon);
    item.contextValue = `kiranaSection_${sectionId}`;
    return item;
  }
}

/**
 * Registers the Kirana Ecosystem Activity Bar sidebar and its `kpkg`-backed
 * commands (`kirana.refreshEcosystem`, `kirana.addPackage`, `kirana.removePackage`,
 * `kirana.syncPackages`, `kirana.buildDocs`, and `kirana.generateReport`).
 *
 * Project-scoped mutations (`add`, `remove`, `sync` for non-global scopes)
 * require a trusted workspace; global tool installations remain available.
 * Automatically bootstraps `kpkg` via {@link installKpkgBinary} when invoked
 * for the first time, and offers one-click installation when `kiranadoc` or
 * `kiranareport` is missing.
 *
 * @param {import('vscode').ExtensionContext} context - Extension lifecycle context.
 * @param {{
 *   getProjectRoot: () => string | null,
 *   getCliPath: () => Promise<string>,
 *   getCachedCliPath?: () => string,
 *   outputChannel?: import('vscode').OutputChannel
 * }} deps - Dependency callbacks from the Desktop extension entrypoint.
 * @returns {EcosystemTreeProvider} Registered tree provider instance (usable for manifest watcher refreshes).
 *
 * @example
 * const ecosystemProvider = registerEcosystemView(context, {
 *   getProjectRoot: getActiveProjectRoot,
 *   getCliPath,
 *   getCachedCliPath: () => activeToolchain?.cliPath || '',
 *   outputChannel,
 * });
 * manifestWatcher.onDidChange(() => ecosystemProvider.refresh());
 */
function registerEcosystemView(context, deps) {
  const { getProjectRoot, getCliPath, outputChannel } = deps;
  const provider = new EcosystemTreeProvider(() => ({
    root: getProjectRoot(),
    cliPath: deps.getCachedCliPath ? deps.getCachedCliPath() : '',
  }));

  const runKpkgWithProgress = async (title, args, requireTrust = false) => {
    if (requireTrust && !vscode.workspace.isTrusted) {
      vscode.window.showWarningMessage('KiranaLang: Trust this workspace to modify project packages.');
      return null;
    }
    const root = getProjectRoot() || process.cwd();
    const cliPath = await getCliPath();
    return vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title },
      async () => {
        const res = await kpkg.runKpkgJson(args, {
          cwd: root,
          cliPath,
          autoInstall: true,
          outputChannel,
        });
        provider.refresh();
        if (!res.ok) {
          const detail = kpkg.formatDiagnosticSummary(res) || res.error || 'Operation failed.';
          vscode.window.showErrorMessage(`kpkg: ${detail}`);
        } else {
          const warnItem = (res.diagnostics?.items || []).find((d) => d.level === 'warn');
          if (warnItem) {
            vscode.window.showWarningMessage(`kpkg: ${warnItem.message} ${warnItem.hint || ''}`.trim());
          }
        }
        return res;
      }
    );
  };

  const addPackageCommand = async (treeItem) => {
    let spec = treeItem?.pkgName || '';
    let scope = treeItem?.pkgScope || '';
    if (!spec) {
      spec = await vscode.window.showInputBox({
        prompt: 'Enter a Kirana package name, GitHub repo, Git URL, HTTPS archive, or path:',
        placeHolder: 'kiranavec | kiranalint | github:owner/repo@v1.0.0 | git+https://... | path:../lib',
      });
      if (!spec) return;
      const scopePick = await vscode.window.showQuickPick(
        [
          { label: 'Project (.kirana/deps)', value: 'project' },
          { label: 'Project Dev (-D, .kirana/dev_deps)', value: 'dev' },
          { label: 'Global (-g, shared across projects)', value: 'global' },
        ],
        { placeHolder: `Install '${spec}' into which scope?` }
      );
      if (!scopePick) return;
      scope = scopePick.value;
    }

    if (spec === 'kiranapkg' && scope === 'global') {
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Installing kpkg…' },
        async () => {
          try {
            const bin = await kpkg.installKpkgBinary(outputChannel);
            provider.refresh();
            vscode.window.showInformationMessage(`Installed kpkg at ${bin}`);
          } catch (err) {
            vscode.window.showErrorMessage(`Failed to install kpkg: ${err?.message || err}`);
          }
        }
      );
      return;
    }

    const args = ['add', spec];
    if (scope === 'global') args.push('-g');
    if (scope === 'dev') args.push('-D');
    const res = await runKpkgWithProgress(`kpkg: Installing ${spec}…`, args, scope !== 'global');
    if (res?.ok) {
      vscode.window.showInformationMessage(`Installed ${res.data?.name || spec} (${scope || 'project'}).`);
    }
  };

  const removePackageCommand = async (treeItem) => {
    const name = treeItem?.pkgName;
    const scope = treeItem?.pkgScope || 'project';
    if (!name) return;
    const args = ['remove', name];
    if (scope === 'global') args.push('-g');
    const res = await runKpkgWithProgress(`kpkg: Removing ${name}…`, args, scope !== 'global');
    if (res?.ok) {
      vscode.window.showInformationMessage(`Removed ${name} (${scope}).`);
    }
  };

  const syncPackagesCommand = async () => {
    const res = await runKpkgWithProgress('kpkg: Syncing project dependencies…', ['sync'], true);
    if (res?.ok) {
      const count = (res.data?.installed || []).length;
      vscode.window.showInformationMessage(`KiranaPkg: Synced ${count} project package(s).`);
    }
  };

  const runManagedToolTask = async (toolStem, args, title) => {
    const cliPath = await getCliPath();
    let bin = kpkg.resolveManagedToolBinary(toolStem, cliPath);
    if (!bin) {
      const pick = await vscode.window.showInformationMessage(
        `${toolStem} is not installed yet. Install it globally with kpkg now?`,
        `Install ${toolStem}`
      );
      if (pick !== `Install ${toolStem}`) return;
      const res = await runKpkgWithProgress(`kpkg: Installing ${toolStem}…`, ['add', '-g', toolStem], false);
      if (!res?.ok) return;
      bin = kpkg.resolveManagedToolBinary(toolStem, cliPath);
    }
    if (!bin) return;
    const cwd = getProjectRoot() || process.cwd();
    const execution = new vscode.ProcessExecution(bin, args, { cwd });
    const task = new vscode.Task(
      { type: 'kirana', command: toolStem },
      vscode.TaskScope.Workspace,
      title,
      'KiranaLang',
      execution
    );
    task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Dedicated, clear: true };
    await vscode.tasks.executeTask(task);
  };

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('kirana.ecosystemView', provider),
    vscode.commands.registerCommand('kirana.refreshEcosystem', () => provider.refresh()),
    vscode.commands.registerCommand('kirana.addPackage', addPackageCommand),
    vscode.commands.registerCommand('kirana.removePackage', removePackageCommand),
    vscode.commands.registerCommand('kirana.syncPackages', syncPackagesCommand),
    vscode.commands.registerCommand('kirana.buildDocs', () =>
      runManagedToolTask('kiranadoc', ['--config', 'kiranadoc.json', '--out', 'site'], 'KiranaDoc: Build Docs')
    ),
    vscode.commands.registerCommand('kirana.generateReport', () =>
      runManagedToolTask('kiranareport', ['.kirana/artifacts/results.json'], 'KiranaReport: Generate Test Report')
    )
  );

  return provider;
}

module.exports = {
  EcosystemTreeProvider,
  registerEcosystemView,
};
