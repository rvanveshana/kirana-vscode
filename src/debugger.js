// Modular KiranaLang VS Code Debugger & PyCharm-style Inline Values Provider.
// Inline values execute ONLY while paused at a breakpoint/step (zero runtime overhead).

const path = require('path');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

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
 * Strips comments, single-line string literals, and triple-quoted multiline string
 * literals from a source line while preserving exact character column offsets so
 * InlineValue ranges align accurately.
 *
 * @param {string} line
 * @param {string|null} initialTripleQuote - `"""`, `'''`, or `null`
 * @returns {{ masked: string, multilineQuote: string|null }}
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
 * Pure helper that collects inline variable lookup descriptors across `lines`
 * for lines in `[startLine, endLine]`, tracking multiline string state from line 0.
 *
 * @param {string[]} lines
 * @param {number} startLine
 * @param {number} endLine
 * @returns {Array<{ line: number, startCol: number, endCol: number, name: string }>}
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

class KiranaInlineValuesProvider {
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
