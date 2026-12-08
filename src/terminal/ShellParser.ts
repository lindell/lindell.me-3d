export interface ParsedStage {
  command: string;
  args: string[];
}

export interface OutputRedirect {
  mode: 'write' | 'append';
  target: string;
}

export type ParseResult =
  | {
      ok: true;
      stages: ParsedStage[];
      redirect?: OutputRedirect;
    }
  | {
      ok: false;
      error: string;
    };

type RawToken =
  | { kind: 'word'; value: string }
  | { kind: 'pipe' }
  | { kind: 'redirect'; mode: 'write' | 'append' };

function tokenize(input: string): { ok: true; tokens: RawToken[] } | { ok: false; error: string } {
  const tokens: RawToken[] = [];
  let buf = '';
  let hasWord = false;
  let quote: "'" | '"' | null = null;

  const flushWord = (): void => {
    if (hasWord) {
      tokens.push({ kind: 'word', value: buf });
      buf = '';
      hasWord = false;
    }
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        buf += ch;
      }
      continue;
    }

    if (quote === '"') {
      if (ch === '"') {
        quote = null;
      } else if (ch === '\\') {
        if (i + 1 >= input.length) {
          return { ok: false, error: 'Syntax error: trailing backslash inside double quote' };
        }
        const next = input[i + 1];
        if (next === '"' || next === '\\' || next === '$') {
          buf += next;
          i++;
        } else if (next === 'n') {
          buf += '\n';
          i++;
        } else {
          buf += '\\' + next;
          i++;
        }
      } else {
        buf += ch;
      }
      continue;
    }

    // Unquoted state
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      flushWord();
      continue;
    }

    if (ch === "'") {
      quote = "'";
      hasWord = true;
      continue;
    }

    if (ch === '"') {
      quote = '"';
      hasWord = true;
      continue;
    }

    if (ch === '\\') {
      if (i + 1 >= input.length) {
        return { ok: false, error: 'Syntax error: trailing escape character' };
      }
      buf += input[i + 1];
      hasWord = true;
      i++;
      continue;
    }

    if (ch === '|') {
      flushWord();
      tokens.push({ kind: 'pipe' });
      continue;
    }

    if (ch === '>') {
      flushWord();
      if (input[i + 1] === '>') {
        tokens.push({ kind: 'redirect', mode: 'append' });
        i++;
      } else {
        tokens.push({ kind: 'redirect', mode: 'write' });
      }
      continue;
    }

    buf += ch;
    hasWord = true;
  }

  if (quote !== null) {
    return { ok: false, error: `Syntax error: unterminated ${quote === "'" ? 'single' : 'double'} quote` };
  }

  flushWord();
  return { ok: true, tokens };
}

/**
 * Parses a POSIX-style command line with quotes, escapes, pipes (`|`), and redirects (`>`, `>>`).
 */
export function parseShellLine(input: string): ParseResult {
  const lexed = tokenize(input);
  if (!lexed.ok) {
    return lexed;
  }

  const tokens = lexed.tokens;
  if (tokens.length === 0) {
    return { ok: true, stages: [] };
  }

  const stages: ParsedStage[] = [];
  let currentWords: string[] = [];
  let redirect: OutputRedirect | undefined;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    if (tok.kind === 'pipe') {
      if (redirect) {
        return { ok: false, error: "Syntax error: pipe '|' cannot follow output redirection" };
      }
      if (currentWords.length === 0) {
        return { ok: false, error: "Syntax error: unexpected token '|'" };
      }
      stages.push({ command: currentWords[0], args: currentWords.slice(1) });
      currentWords = [];
      continue;
    }

    if (tok.kind === 'redirect') {
      if (currentWords.length === 0) {
        return {
          ok: false,
          error: `Syntax error: unexpected token '${tok.mode === 'append' ? '>>' : '>'}'`,
        };
      }
      const next = tokens[i + 1];
      if (!next || next.kind !== 'word') {
        return { ok: false, error: 'Syntax error: missing redirect target file' };
      }
      if (redirect) {
        return { ok: false, error: 'Syntax error: multiple output redirects are not supported' };
      }
      redirect = { mode: tok.mode, target: next.value };
      i++;
      continue;
    }

    if (redirect) {
      return { ok: false, error: `Syntax error: unexpected argument '${tok.value}' after redirect` };
    }

    currentWords.push(tok.value);
  }

  if (currentWords.length === 0) {
    return { ok: false, error: "Syntax error: expected command after '|'" };
  }

  stages.push({ command: currentWords[0], args: currentWords.slice(1) });

  return { ok: true, stages, redirect };
}
