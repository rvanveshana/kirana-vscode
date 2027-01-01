// Modular KiranaLang VS Code Debugger & PyCharm-style Inline Values Provider.
// Inline values execute ONLY while paused at a breakpoint/step (zero runtime overhead).

const path = require('path');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

/**
 * Reserved keywords, visibility modifiers, primitive types, and builtin names
 * across all three KiranaLang profiles (`en`, `kn`, and `knu`).
 *
 * Used by {@link collectInlineVariables} to exclude non-variable tokens when
 * computing inline variable previews while paused in the DAP debugger.
 *
 * @type {Set<string>}
 */
const KIRANA_KEYWORDS = new Set([
  // English
  'def', 'fn', 'lambda', 'class', 'public', 'private', 'protected', 'internal',
  'if', 'elif', 'else', 'for', 'in', 'while', 'break', 'continue', 'pass',
  'return', 'yield', 'try', 'except', 'finally', 'raise', 'with', 'as',
  'import', 'from', 'and', 'or', 'not', 'is', 'global', 'async', 'await',
  'true', 'false', 'none', 'enum', 'match', 'case', 'assert', 'print',
  'int', 'integer', 'float', 'str', 'string', 'bool', 'boolean', 'list',
  'tuple', 'set', 'dict', 'any', 'dynamic', 'never', 'range', 'type',
  'sleep', 'len', 'Exception', 'BaseException',
  // Kanglish (kn)
  'kriya', 'roopa', 'saarva', 'swanta', 'vansha', 'olage', 'adre', 'inadre',
  'illa', 'prati', 'alli', 'vargu', 'nillu', 'munde', 'bidu', 'kodu', 'taru',
  'nodu', 'tappu', 'kone', 'yese', 'jote', 'aagi', 'tago', 'inda', 'mattu',
  'athva', 'alla', 'ide', 'ella', 'asama', 'kaayu', 'houdu', 'sullu', 'shunya',
  'sankhye', 'dashamsha', 'padya', 'tarka', 'patti', 'gumpu', 'dinamika',
  'mudrisu', 'vidha', 'malagu', 'shreni', 'guru',
  // Kannada Unicode (knu)
  'ಕ್ರಿಯೆ', 'ರೂಪ', 'ಸಾರ್ವ', 'ಸ್ವಂತ', 'ವಂಶ', 'ಒಳಗೆ', 'ಆದರೆ', 'ಇಲ್ಲದಿದ್ದರೆ',
  'ಇಲ್ಲ', 'ಪ್ರತಿ', 'ಅಲ್ಲಿ', 'ವರೆಗೆ', 'ನಿಲ್ಲು', 'ಮುಂದೆ', 'ಬಿಡು', 'ಕೊಡು', 'ತರು',
  'ನೋಡು', 'ತಪ್ಪು', 'ಕೊನೆ', 'ಎಸೆ', 'ಜೊತೆ', 'ಆಗಿ', 'ತಗೋ', 'ಇಂದ', 'ಮತ್ತು',
  'ಅಥವಾ', 'ಅಲ್ಲ', 'ಇದೆ', 'ಎಲ್ಲ', 'ಅಸಮ', 'ಕಾಯು', 'ಸರಿ', 'ಸುಳ್ಳು', 'ಶೂನ್ಯ',
  'ಸಂಖ್ಯೆ', 'ದಶಾಂಶ', 'ಪಠ್ಯ', 'ತರ್ಕ', 'ಪಟ್ಟಿ', 'ಗುಂಪು', 'ಮುದ್ರಿಸು', 'ವಿಧ',
  'ಮಲಗು', 'ಶ್ರೇಣಿ', 'ಗುರು',
]);

const VISIBILITY_PREFIX_RE = /^(?:(?:public|private|protected|internal|saarva|swanta|vansha|olage|ಸಾರ್ವ|ಸ್ವಂತ|ವಂಶ|ಒಳಗೆ)(?![\p{L}\p{N}_\u0C80-\u0CFF])\s+)+/u;
const DECL_PREFIX_RE = /^(?:def|fn|class|kriya|roopa|ಕ್ರಿಯೆ|ರೂಪ)(?![\p{L}\p{N}_\u0C80-\u0CFF])/u;
const IMPORT_PREFIX_RE = /^(?:import|from|tago|inda|ತಗೋ|ಇಂದ)(?![\p{L}\p{N}_\u0C80-\u0CFF])/u;
const PARAM_IDENT_RE = /(?<![\p{L}\p{N}_\u0C80-\u0CFF])([\p{L}_\u0C80-\u0CFF][\p{L}\p{N}_\u0C80-\u0CFF]*)(?![\p{L}\p{N}_\u0C80-\u0CFF])/gu;
const EXPR_IDENT_RE = /(?<![.\p{L}\p{N}_\u0C80-\u0CFF])([\p{L}_\u0C80-\u0CFF][\p{L}\p{N}_\u0C80-\u0CFF]*)(?![\p{L}\p{N}_\u0C80-\u0CFF])/gu;

/**
 * Masks comments, single-line string literals, and triple-quoted multiline
 * string literals in a source line with spaces while preserving exact column
 * indices so VS Code `InlineValue` ranges align with the original document.
 *
 * Tracks whether the line ends inside an open `"""` or `'''` block so callers
 * scanning sequential lines can propagate multiline string state accurately.
 *
 * @param {string} line - Single line of KiranaLang source code.
 * @param {'"""' | "'''" | null} [initialTripleQuote=null] - Active triple-quote delimiter inherited from the previous line, or `null`.
 * @returns {{ masked: string, multilineQuote: '"""' | "'''" | null }}
 *   Space-masked line text and the multiline string delimiter still open at end-of-line (if any).
 *
 * @example
 * // Comments and string contents are masked while keeping identifier offsets intact
 * maskStringsAndComments('msg = "hello" # comment');
 * // => { masked: 'msg =         ', multilineQuote: null }
 *
 * @example
 * // Tracking triple-quoted strings across multiple lines
 * const l1 = maskStringsAndComments('doc = """start', null);
 * // l1.multilineQuote === '"""'
 * const l2 = maskStringsAndComments('ignored_var = 42', l1.multilineQuote);
 * // l2.masked === '                ' && l2.multilineQuote === '"""'
 * const l3 = maskStringsAndComments('end"""', l2.multilineQuote);
 * // l3.multilineQuote === null
 */
function maskStringsAndComments(line, initialTripleQuote = null) {
  let out = '';
  let tripleQuote = initialTripleQuote;
  let quote = null;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (tripleQuote) {
      if (ch === '\\' && i + 1 < line.length) {
        out += '  ';
        i++;
      } else if (line.startsWith(tripleQuote, i)) {
        out += '   ';
        tripleQuote = null;
        i += 2;
      } else {
        out += ' ';
      }
      continue;
    }

    if (quote) {
      if (ch === '\\' && i + 1 < line.length) {
        out += '  ';
        i++;
      } else if (ch === quote) {
        quote = null;
        out += ' ';
      } else {
        out += ' ';
      }
      continue;
    }

    if (ch === '#') {
      return { masked: out, multilineQuote: null };
    }
    if (line.startsWith('"""', i) || line.startsWith("'''", i)) {
      tripleQuote = line.slice(i, i + 3);
      out += '   ';
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ' ';
      continue;
    }
    out += ch;
  }

  return { masked: out, multilineQuote: tripleQuote };
}

/**
 * Collects inline variable lookup descriptors across `lines` for the inclusive
 * line range `[startLine, endLine]` while tracking multiline string state from
 * line 0.
 *
 * Supports English (`en`), Kanglish (`kn`), and Kannada Unicode (`knu`)
 * identifiers and visibility modifiers (`public`, `saarva`, `ಸಾರ್ವ`, etc.).
 * Skips comments, import statements, keywords/builtins, type annotations
 * (`x: int`), and direct function call targets (`helper(...)`), while still
 * exposing function parameters on declaration headers when paused inside the
 * function body.
 *
 * @param {string[]} lines - All source lines from line 0 through at least `endLine`.
 * @param {number} startLine - Inclusive 0-based first viewport line to collect.
 * @param {number} endLine - Inclusive 0-based last line to collect (typically the stopped line).
 * @returns {Array<{ line: number, startCol: number, endCol: number, name: string }>}
 *   Ordered variable descriptors with exact 0-based column ranges.
 *
 * @example
 * // English function with visibility modifier and helper call (helper is excluded)
 * collectInlineVariables([
 *   'public def add(a: int, b: int) -> int:',
 *   '    total = a + helper(b)',
 *   '    return total',
 * ], 0, 2);
 * // => 0:a, 0:b, 1:total, 1:a, 1:b, 2:total
 *
 * @example
 * // Viewport starting mid-multiline string still ignores identifiers inside the string
 * collectInlineVariables(['doc = """', 'fake = 1', '"""', 'real = 2'], 1, 3);
 * // => [{ line: 3, startCol: 0, endCol: 4, name: 'real' }]
 *
 * @example
 * // Kannada Unicode identifiers and visibility modifiers
 * collectInlineVariables(['ಸಾರ್ವ ಕ್ರಿಯೆ ಕೂಡಿಸು(ಎ: ಸಂಖ್ಯೆ):', '    ಕೊಡು ಎ'], 0, 1);
 * // => 0:ಎ, 1:ಎ
 */
function collectInlineVariables(lines, startLine, endLine) {
  const results = [];
  const clampedStart = Math.max(0, startLine);
  const clampedEnd = Math.min(lines.length - 1, endLine);
  let multilineQuote = null;

  for (let lineNo = 0; lineNo <= clampedEnd; lineNo++) {
    const rawLine = lines[lineNo];
    const startedInMultiline = multilineQuote !== null;
    const { masked, multilineQuote: nextMultiline } = maskStringsAndComments(rawLine, multilineQuote);
    multilineQuote = nextMultiline;

    if (lineNo < clampedStart) continue;

    if (!startedInMultiline) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#') || IMPORT_PREFIX_RE.test(trimmed)) {
        continue;
      }

      const strippedDecl = trimmed.replace(VISIBILITY_PREFIX_RE, '');
      if (DECL_PREFIX_RE.test(strippedDecl)) {
        // Allow parameter names inside function declarations when paused inside the function
        const parenOpen = masked.indexOf('(');
        const parenClose = masked.lastIndexOf(')');
        if (parenOpen >= 0 && parenClose > parenOpen) {
          const paramsSlice = masked.slice(parenOpen + 1, parenClose);
          PARAM_IDENT_RE.lastIndex = 0;
          let m;
          const seen = new Set();
          while ((m = PARAM_IDENT_RE.exec(paramsSlice)) !== null) {
            const name = m[1];
            const before = paramsSlice.slice(0, m.index).trimEnd();
            if (before.endsWith(':') || KIRANA_KEYWORDS.has(name) || seen.has(name)) continue;
            seen.add(name);
            const col = parenOpen + 1 + m.index;
            results.push({ line: lineNo, startCol: col, endCol: col + name.length, name });
          }
        }
        continue;
      }
    }

    const seenOnLine = new Set();
    EXPR_IDENT_RE.lastIndex = 0;
    let match;
    while ((match = EXPR_IDENT_RE.exec(masked)) !== null) {
      const name = match[1];
      if (KIRANA_KEYWORDS.has(name) || seenOnLine.has(name)) continue;
      // Skip direct function call targets `foo(...)` so only data variables display inline
      const after = masked.slice(match.index + name.length).trimStart();
      if (after.startsWith('(')) continue;
      // Skip type annotations `x: int`
      const before = masked.slice(0, match.index).trimEnd();
      if (before.endsWith(':')) continue;

      seenOnLine.add(name);
      results.push({
        line: lineNo,
        startCol: match.index,
        endCol: match.index + name.length,
        name,
      });
    }
  }

  return results;
}

/**
 * VS Code `InlineValuesProvider` that displays live variable values beside
 * executed KiranaLang lines while paused at a breakpoint or step.
 *
 * Runs only while the DAP debugger is stopped (zero runtime overhead during
 * normal execution) and stops scanning at `context.stoppedLocation` so lines
 * not yet executed are not evaluated prematurely.
 *
 * @example
 * vscode.languages.registerInlineValuesProvider(
 *   { language: 'kirana' },
 *   new KiranaInlineValuesProvider()
 * );
 */
class KiranaInlineValuesProvider {
  /**
   * Computes `InlineValueVariableLookup` items for the visible viewport up to
   * the debugger's current stopped line.
   *
   * @param {import('vscode').TextDocument} document - Paused `.krn` document.
   * @param {import('vscode').Range} viewPort - Visible editor line range.
   * @param {import('vscode').InlineValueContext} context - Debugger pause context containing `stoppedLocation`.
   * @returns {import('vscode').InlineValueVariableLookup[]} Inline variable lookup descriptors.
   */
  provideInlineValues(document, viewPort, context) {
    const stoppedLine = context.stoppedLocation ? context.stoppedLocation.end.line : viewPort.end.line;
    const startLine = Math.max(0, viewPort.start.line);
    const endLine = Math.min(document.lineCount - 1, stoppedLine);

    const lines = [];
    for (let i = 0; i <= endLine; i++) {
      lines.push(document.lineAt(i).text);
    }

    return collectInlineVariables(lines, startLine, endLine).map(
      (item) => new vscode.InlineValueVariableLookup(
        new vscode.Range(item.line, item.startCol, item.line, item.endCol),
        item.name,
        false
      )
    );
  }
}

/**
 * Registers KiranaLang's native Debug Adapter Protocol (DAP) integration in VS Code.
 *
 * Wires up four debugger capabilities:
 * 1. {@link KiranaInlineValuesProvider} for live inline variable previews.
 * 2. The `kirana.debugFile` command (auto-saving dirty `.krn` files and launching
 *    a `kirana` debug session with `stopOnEntry: true`).
 * 3. `DebugAdapterDescriptorFactory` spawning `<kirana> dap`.
 * 4. `DebugConfigurationProvider` providing a zero-config `F5` launch profile
 *    when `.vscode/launch.json` is absent.
 *
 * @param {import('vscode').ExtensionContext} context - Extension lifecycle context.
 * @param {() => Promise<string>} getCliPath - Async resolver returning the active `kirana` binary path.
 * @returns {void}
 *
 * @example
 * // Called during Desktop extension activation in src/extension.js
 * registerDebugger(context, getCliPath);
 */
function registerDebugger(context, getCliPath) {
  context.subscriptions.push(
    vscode.languages.registerInlineValuesProvider({ language: 'kirana' }, new KiranaInlineValuesProvider()),
    vscode.commands.registerCommand('kirana.debugFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'kirana') {
        vscode.window.showWarningMessage('KiranaLang: Open a .krn file to debug.');
        return;
      }
      if (editor.document.isUntitled) {
        vscode.window.showWarningMessage('KiranaLang: Save the .krn file before debugging.');
        return;
      }
      if (editor.document.isDirty) {
        const saved = await editor.document.save();
        if (!saved) return;
      }
      const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
      await vscode.debug.startDebugging(folder, {
        type: 'kirana',
        name: `Debug ${path.basename(editor.document.fileName)}`,
        request: 'launch',
        program: editor.document.fileName,
        stopOnEntry: true,
      });
    }),
    vscode.debug.registerDebugAdapterDescriptorFactory('kirana', {
      async createDebugAdapterDescriptor() {
        const cli = await getCliPath();
        return new vscode.DebugAdapterExecutable(cli, ['dap']);
      },
    }),
    vscode.debug.registerDebugConfigurationProvider('kirana', {
      resolveDebugConfiguration(_folder, config) {
        if (!config.type && !config.request && !config.name) {
          const editor = vscode.window.activeTextEditor;
          if (editor && editor.document.languageId === 'kirana') {
            config.type = 'kirana';
            config.name = 'Debug KiranaLang File';
            config.request = 'launch';
            config.program = '${file}';
            config.stopOnEntry = true;
          }
        }
        return config;
      },
    })
  );
}

module.exports = {
  registerDebugger,
  KiranaInlineValuesProvider,
  KIRANA_KEYWORDS,
  maskStringsAndComments,
  collectInlineVariables,
};
