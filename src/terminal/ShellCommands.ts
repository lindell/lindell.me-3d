import { FileAction } from './PortfolioContent';
import { ParsedStage, parseShellLine } from './ShellParser';
import { FsNode, VirtualFs } from './VirtualFs';

export type TerminalColorRole = 'text' | 'prompt' | 'header' | 'dir' | 'error' | 'muted';

export interface StyledSegment {
  text: string;
  color: TerminalColorRole;
}

export type StyledLine = StyledSegment[];

export type ShellEvent =
  | { type: 'open_cv' }
  | { type: 'open_url'; url: string; label?: string }
  | { type: 'mode_change'; mode: 'ORBIT' | 'TERMINAL' }
  | { type: 'palette'; palette?: string }
  | { type: 'crt'; preset?: string }
  | { type: 'reboot' }
  | { type: 'clear' }
  | { type: 'secrets_trap' };

export interface ShellExecutionContext {
  fs: VirtualFs;
  history: readonly string[];
  palette: string;
  crtPreset: string;
  columns: number;
  emitEvent(event: ShellEvent): void;
}

export interface ShellExecutionResult {
  lines: StyledLine[];
  plainText: string;
  hadError: boolean;
  cleared: boolean;
}

export const BUILTIN_COMMANDS: readonly string[] = [
  'ls',
  'cd',
  'pwd',
  'cat',
  'open',
  'xdg-open',
  'cv',
  'tree',
  'grep',
  'find',
  'echo',
  'mkdir',
  'touch',
  'rm',
  'clear',
  'whoami',
  'uname',
  'history',
  'help',
  'man',
  'neofetch',
  'look',
  'orbit',
  'palette',
  'crt',
  'reboot',
];

const VALID_PALETTES = ['vaporwave', 'midnight', 'sunset'] as const;
const VALID_CRT_PRESETS = ['low', 'mid', 'high'] as const;

const MAN_PAGES: Record<string, { summary: string; usage: string; details: string[] }> = {
  ls: {
    summary: 'list directory contents',
    usage: 'ls [-la] [path...]',
    details: [
      'Lists files and directories.',
      '  -a  include hidden entries (., ..)',
      '  -l  use long listing format',
    ],
  },
  cd: {
    summary: 'change working directory',
    usage: 'cd [dir | ~ | .. | -]',
    details: [
      'Changes current working directory.',
      'No args returns to /home/johan (~).',
      "Use 'cd -' for previous directory.",
    ],
  },
  pwd: {
    summary: 'print working directory',
    usage: 'pwd',
    details: ['Prints full path of current dir.'],
  },
  cat: {
    summary: 'print file contents or trigger view',
    usage: 'cat [--raw] [file...]',
    details: [
      'Displays file text. Action files',
      '(cv.html, *.url) trigger actions',
      'unless piped or passed --raw.',
    ],
  },
  open: {
    summary: 'open file, project URL, or CV',
    usage: 'open <path>',
    details: [
      'Opens CV view, project repository,',
      'external link, or displays file.',
      'Alias: xdg-open',
    ],
  },
  'xdg-open': {
    summary: 'alias for open',
    usage: 'xdg-open <path>',
    details: ['Opens file or external resource.'],
  },
  cv: {
    summary: 'open interactive floating CV',
    usage: 'cv',
    details: ['Shortcut for open ~/cv.html.'],
  },
  tree: {
    summary: 'list directory hierarchy',
    usage: 'tree [path]',
    details: ['Prints ASCII directory tree.'],
  },
  grep: {
    summary: 'search lines matching a pattern',
    usage: 'grep [-in] <pattern> [file...]',
    details: [
      'Filters stdin or files by regex.',
      '  -i  case-insensitive match',
      '  -n  prefix matching line numbers',
    ],
  },
  find: {
    summary: 'search for files in directory tree',
    usage: 'find [path] [-name glob]',
    details: [
      'Recursively lists matching paths.',
      'Supports * and ? wildcards.',
    ],
  },
  echo: {
    summary: 'display a line of text',
    usage: 'echo [args...]',
    details: ['Prints args; works with > and >>.'],
  },
  mkdir: {
    summary: 'make directories',
    usage: 'mkdir [-p] <dir...>',
    details: ['Creates directories (-p parents).'],
  },
  touch: {
    summary: 'create empty file or update time',
    usage: 'touch <file...>',
    details: ['Creates file if missing.'],
  },
  rm: {
    summary: 'remove files or directories',
    usage: 'rm [-rf] <path...>',
    details: [
      'Removes files; -r removes dirs.',
      'Safely refuses removing root /.',
    ],
  },
  clear: {
    summary: 'clear the terminal screen',
    usage: 'clear',
    details: ['Clears visible output (Ctrl+L).'],
  },
  whoami: {
    summary: 'print effective user name',
    usage: 'whoami',
    details: ['Prints johan.'],
  },
  uname: {
    summary: 'print system information',
    usage: 'uname [-a]',
    details: ['Prints LindellOS kernel/host info.'],
  },
  history: {
    summary: 'show command history',
    usage: 'history',
    details: ['Lists previously entered commands.'],
  },
  help: {
    summary: 'show available commands',
    usage: 'help',
    details: ['Prints quick command reference.'],
  },
  man: {
    summary: 'display command manual page',
    usage: 'man <command>',
    details: ['Shows usage and options for cmd.'],
  },
  neofetch: {
    summary: 'display system & profile card',
    usage: 'neofetch',
    details: ['Shows RetroCRT-88 & bio summary.'],
  },
  look: {
    summary: 'switch to 3D look-around orbit',
    usage: 'look',
    details: ['Enters ORBIT inspection camera.'],
  },
  orbit: {
    summary: 'alias for look',
    usage: 'orbit',
    details: ['Enters ORBIT inspection camera.'],
  },
  palette: {
    summary: 'select vaporwave color palette',
    usage: 'palette [vaporwave|midnight|sunset]',
    details: ['Shows or sets active theme.'],
  },
  crt: {
    summary: 'select CRT pixel resolution',
    usage: 'crt [low|mid|high]',
    details: ['Shows or sets pixelation preset.'],
  },
  reboot: {
    summary: 'replay far-horizon intro swoop',
    usage: 'reboot',
    details: ['Triggers system camera reboot.'],
  },
};

function seg(text: string, color: TerminalColorRole = 'text'): StyledSegment {
  return { text, color };
}

function line(text: string, color: TerminalColorRole = 'text'): StyledLine {
  return [seg(text, color)];
}

function linesToPlainText(lines: StyledLine[]): string {
  return lines.map((l) => l.map((s) => s.text).join('')).join('\n');
}

function globToRegExp(glob: string): RegExp {
  let regex = '^';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') regex += '.*';
    else if (ch === '?') regex += '.';
    else regex += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  regex += '$';
  return new RegExp(regex);
}

interface StageRunOutput {
  lines: StyledLine[];
  hadError: boolean;
  cleared: boolean;
}

function triggerFileAction(
  action: FileAction,
  ctx: ShellExecutionContext
): StyledLine[] {
  if (action.type === 'open_cv') {
    ctx.emitEvent({ type: 'open_cv' });
    return [line('[CV] Opening floating live CV...', 'header')];
  }
  if (action.type === 'trigger_secrets_trap') {
    ctx.emitEvent({ type: 'secrets_trap' });
    return [line('[ACCESSING /tmp/secrets.txt...]', 'error')];
  }
  ctx.emitEvent({ type: 'open_url', url: action.url, label: action.label });
  return [
    [seg('[OPENING] ', 'prompt'), seg(action.url, 'text')],
    line('Allow popups if tab did not open.', 'muted'),
  ];
}

function formatShortListing(
  entries: Array<{ name: string; isDir: boolean }>,
  columns: number
): StyledLine[] {
  if (entries.length === 0) return [];
  const rows: StyledLine[] = [];
  let currentRow: StyledLine = [];
  let currentCol = 0;

  for (const entry of entries) {
    const label = entry.isDir ? `${entry.name}/` : entry.name;
    const gap = currentRow.length > 0 ? 2 : 0;
    if (currentRow.length > 0 && currentCol + gap + label.length > columns) {
      rows.push(currentRow);
      currentRow = [];
      currentCol = 0;
    }
    if (currentRow.length > 0) {
      currentRow.push(seg('  ', 'text'));
      currentCol += 2;
    }
    currentRow.push(seg(label, entry.isDir ? 'dir' : 'text'));
    currentCol += label.length;
  }

  if (currentRow.length > 0) {
    rows.push(currentRow);
  }
  return rows;
}

function runLs(args: string[], ctx: ShellExecutionContext): StageRunOutput {
  let showAll = false;
  let longFmt = false;
  const targets: string[] = [];

  for (const arg of args) {
    if (arg.startsWith('-') && arg.length > 1) {
      for (let i = 1; i < arg.length; i++) {
        const flag = arg[i];
        if (flag === 'a') showAll = true;
        else if (flag === 'l') longFmt = true;
        else {
          return {
            lines: [line(`ls: invalid option -- '${flag}'`, 'error')],
            hadError: true,
            cleared: false,
          };
        }
      }
    } else {
      targets.push(arg);
    }
  }

  const paths = targets.length > 0 ? targets : ['.'];
  const out: StyledLine[] = [];
  let hadError = false;

  for (let pIdx = 0; pIdx < paths.length; pIdx++) {
    const target = paths[pIdx];
    const node = ctx.fs.stat(target);
    if (!node) {
      out.push(line(`ls: cannot access '${target}': No such file or directory`, 'error'));
      hadError = true;
      continue;
    }

    if (node.type === 'file') {
      if (longFmt) {
        const sizeStr = String(node.content.length).padStart(5);
        out.push([seg(`-rw-r--r-- ${sizeStr} `, 'muted'), seg(node.name, 'text')]);
      } else {
        out.push([seg(node.name, 'text')]);
      }
      continue;
    }

    if (paths.length > 1) {
      if (pIdx > 0) out.push([]);
      out.push([seg(`${target}:`, 'header')]);
    }

    const dirRes = ctx.fs.readDir(target, showAll);
    if (!dirRes.ok || !dirRes.value) {
      out.push(line(`ls: ${dirRes.error ?? 'error'}`, 'error'));
      hadError = true;
      continue;
    }

    const items: Array<{ name: string; isDir: boolean; size: number }> = [];
    if (showAll) {
      items.push({ name: '.', isDir: true, size: 0 });
      items.push({ name: '..', isDir: true, size: 0 });
    }
    for (const child of dirRes.value) {
      items.push({
        name: child.name,
        isDir: child.type === 'dir',
        size: child.type === 'file' ? child.content.length : 0,
      });
    }

    if (longFmt) {
      for (const item of items) {
        const perm = item.isDir ? 'drwxr-xr-x' : '-rw-r--r--';
        const sizeStr = (item.isDir ? '-' : String(item.size)).padStart(5);
        const displayName = item.isDir ? `${item.name}/` : item.name;
        out.push([
          seg(`${perm} ${sizeStr} `, 'muted'),
          seg(displayName, item.isDir ? 'dir' : 'text'),
        ]);
      }
    } else {
      out.push(...formatShortListing(items, ctx.columns));
    }
  }

  return { lines: out, hadError, cleared: false };
}

function runCat(
  args: string[],
  stdinText: string | null,
  isStreamedOut: boolean,
  ctx: ShellExecutionContext
): StageRunOutput {
  let rawMode = false;
  const targets: string[] = [];

  for (const arg of args) {
    if (arg === '--raw') {
      rawMode = true;
    } else if (arg.startsWith('-') && arg.length > 1) {
      return {
        lines: [line(`cat: invalid option '${arg}'`, 'error')],
        hadError: true,
        cleared: false,
      };
    } else {
      targets.push(arg);
    }
  }

  if (targets.length === 0) {
    if (stdinText !== null) {
      const split = stdinText === '' ? [] : stdinText.split('\n');
      return { lines: split.map((l) => line(l, 'text')), hadError: false, cleared: false };
    }
    return {
      lines: [line('cat: missing file operand', 'error')],
      hadError: true,
      cleared: false,
    };
  }

  const out: StyledLine[] = [];
  let hadError = false;

  for (const target of targets) {
    if (target === '-' && stdinText !== null) {
      const split = stdinText === '' ? [] : stdinText.split('\n');
      for (const l of split) out.push(line(l, 'text'));
      continue;
    }

    const res = ctx.fs.readFile(target);
    if (!res.ok || !res.value) {
      out.push(line(`cat: ${res.error ?? 'error'}`, 'error'));
      hadError = true;
      continue;
    }

    const file = res.value;
    if (!isStreamedOut && !rawMode && file.action) {
      out.push(...triggerFileAction(file.action, ctx));
      continue;
    }

    const fileLines = file.content.split('\n');
    for (const l of fileLines) {
      out.push(line(l, 'text'));
    }
  }

  return { lines: out, hadError, cleared: false };
}

function runOpen(args: string[], ctx: ShellExecutionContext): StageRunOutput {
  if (args.length === 0) {
    return {
      lines: [line('Usage: open <file|dir>', 'error')],
      hadError: true,
      cleared: false,
    };
  }

  const target = args[0];
  const node = ctx.fs.stat(target);
  if (!node) {
    return {
      lines: [line(`open: ${target}: No such file or directory`, 'error')],
      hadError: true,
      cleared: false,
    };
  }

  if (node.type === 'dir') {
    return runLs([target], ctx);
  }

  const chosenAction = node.action ?? node.openAction;
  if (chosenAction) {
    return {
      lines: triggerFileAction(chosenAction, ctx),
      hadError: false,
      cleared: false,
    };
  }

  return {
    lines: node.content.split('\n').map((l) => line(l, 'text')),
    hadError: false,
    cleared: false,
  };
}

function runTree(args: string[], ctx: ShellExecutionContext): StageRunOutput {
  const target = args[0] ?? '.';
  const rootNode = ctx.fs.stat(target);
  if (!rootNode) {
    return {
      lines: [line(`tree: '${target}': No such file or directory`, 'error')],
      hadError: true,
      cleared: false,
    };
  }

  const out: StyledLine[] = [line(target, rootNode.type === 'dir' ? 'dir' : 'text')];
  if (rootNode.type === 'file') {
    return { lines: out, hadError: false, cleared: false };
  }

  let dirCount = 0;
  let fileCount = 0;

  const walk = (node: FsNode, prefix: string): void => {
    if (node.type !== 'dir') return;
    const children = [...node.children.values()]
      .filter((c) => !c.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name));

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const isLast = i === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const isDir = child.type === 'dir';
      if (isDir) dirCount++;
      else fileCount++;

      out.push([
        seg(prefix + connector, 'muted'),
        seg(isDir ? `${child.name}/` : child.name, isDir ? 'dir' : 'text'),
      ]);

      if (isDir) {
        walk(child, prefix + (isLast ? '    ' : '│   '));
      }
    }
  };

  walk(rootNode, '');
  out.push(line(`${dirCount} dirs, ${fileCount} files`, 'muted'));
  return { lines: out, hadError: false, cleared: false };
}

function runGrep(
  args: string[],
  stdinText: string | null,
  ctx: ShellExecutionContext
): StageRunOutput {
  let caseInsensitive = false;
  let showLineNumbers = false;
  const positional: string[] = [];

  for (const arg of args) {
    if (arg.startsWith('-') && arg.length > 1) {
      for (let i = 1; i < arg.length; i++) {
        if (arg[i] === 'i') caseInsensitive = true;
        else if (arg[i] === 'n') showLineNumbers = true;
        else {
          return {
            lines: [line(`grep: invalid option -- '${arg[i]}'`, 'error')],
            hadError: true,
            cleared: false,
          };
        }
      }
    } else {
      positional.push(arg);
    }
  }

  if (positional.length === 0) {
    return {
      lines: [line('Usage: grep [-in] <pattern> [file...]', 'error')],
      hadError: true,
      cleared: false,
    };
  }

  const pattern = positional[0];
  const fileArgs = positional.slice(1);

  let matcher: (text: string) => boolean;
  try {
    const re = new RegExp(pattern, caseInsensitive ? 'i' : '');
    matcher = (text: string) => re.test(text);
  } catch {
    const needle = caseInsensitive ? pattern.toLowerCase() : pattern;
    matcher = (text: string) =>
      (caseInsensitive ? text.toLowerCase() : text).includes(needle);
  }

  const out: StyledLine[] = [];
  let hadError = false;

  const scanLines = (lines: string[], prefixLabel?: string): void => {
    for (let i = 0; i < lines.length; i++) {
      if (matcher(lines[i])) {
        const segs: StyledLine = [];
        if (prefixLabel) segs.push(seg(`${prefixLabel}:`, 'dir'));
        if (showLineNumbers) segs.push(seg(`${i + 1}:`, 'prompt'));
        segs.push(seg(lines[i], 'text'));
        out.push(segs);
      }
    }
  };

  if (fileArgs.length === 0) {
    if (stdinText !== null) {
      scanLines(stdinText === '' ? [] : stdinText.split('\n'));
    } else {
      return {
        lines: [line('grep: missing file or stdin pipe', 'error')],
        hadError: true,
        cleared: false,
      };
    }
  } else {
    for (const fileArg of fileArgs) {
      const res = ctx.fs.readFile(fileArg);
      if (!res.ok || !res.value) {
        out.push(line(`grep: ${res.error ?? 'error'}`, 'error'));
        hadError = true;
        continue;
      }
      scanLines(
        res.value.content.split('\n'),
        fileArgs.length > 1 ? fileArg : undefined
      );
    }
  }

  return { lines: out, hadError, cleared: false };
}

function runFind(args: string[], ctx: ShellExecutionContext): StageRunOutput {
  let startTarget = '.';
  let nameGlob: string | null = null;
  let i = 0;

  if (args[0] && !args[0].startsWith('-')) {
    startTarget = args[0];
    i = 1;
  }

  while (i < args.length) {
    if (args[i] === '-name') {
      if (i + 1 >= args.length) {
        return {
          lines: [line('find: missing argument to `-name`', 'error')],
          hadError: true,
          cleared: false,
        };
      }
      nameGlob = args[i + 1];
      i += 2;
    } else {
      return {
        lines: [line(`find: unknown predicate '${args[i]}'`, 'error')],
        hadError: true,
        cleared: false,
      };
    }
  }

  const startNode = ctx.fs.stat(startTarget);
  if (!startNode) {
    return {
      lines: [line(`find: '${startTarget}': No such file or directory`, 'error')],
      hadError: true,
      cleared: false,
    };
  }

  const nameRegex = nameGlob ? globToRegExp(nameGlob) : null;
  const out: StyledLine[] = [];

  const visit = (node: FsNode, displayPath: string): void => {
    const base = node.name || '/';
    if (!nameRegex || nameRegex.test(base)) {
      out.push(line(displayPath, node.type === 'dir' ? 'dir' : 'text'));
    }
    if (node.type === 'dir') {
      const children = [...node.children.values()].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      for (const child of children) {
        const nextPath =
          displayPath === '/'
            ? `/${child.name}`
            : displayPath.endsWith('/')
              ? `${displayPath}${child.name}`
              : `${displayPath}/${child.name}`;
        visit(child, nextPath);
      }
    }
  };

  visit(startNode, startTarget);
  return { lines: out, hadError: false, cleared: false };
}

function runRm(args: string[], ctx: ShellExecutionContext): StageRunOutput {
  let recursive = false;
  let force = false;
  const targets: string[] = [];

  for (const arg of args) {
    if (arg.startsWith('-') && arg.length > 1) {
      for (let i = 1; i < arg.length; i++) {
        const f = arg[i];
        if (f === 'r' || f === 'R') recursive = true;
        else if (f === 'f') force = true;
        else {
          return {
            lines: [line(`rm: invalid option -- '${f}'`, 'error')],
            hadError: true,
            cleared: false,
          };
        }
      }
    } else {
      targets.push(arg);
    }
  }

  if (targets.length === 0) {
    return {
      lines: [line('rm: missing operand', 'error')],
      hadError: true,
      cleared: false,
    };
  }

  const out: StyledLine[] = [];
  let hadError = false;
  for (const target of targets) {
    const res = ctx.fs.rm(target, { recursive, force });
    if (!res.ok) {
      out.push(line(res.error ?? `rm: failed on '${target}'`, 'error'));
      hadError = true;
    }
  }
  return { lines: out, hadError, cleared: false };
}

function runNeofetch(ctx: ShellExecutionContext): StageRunOutput {
  const artColor: TerminalColorRole = 'header';
  const keyColor: TerminalColorRole = 'prompt';
  const valColor: TerminalColorRole = 'text';

  const rows: StyledLine[] = [
    [seg('   .-""""-.    ', artColor), seg('johan@lindell.me', keyColor)],
    [seg('  /  .--.  \\   ', artColor), seg('------------------', 'muted')],
    [seg(' |  | () |  |  ', artColor), seg('OS: ', keyColor), seg('LindellOS 1.0', valColor)],
    [seg(' |  |____|  |  ', artColor), seg('Host: ', keyColor), seg('RetroCRT-88', valColor)],
    [seg('  \\________/   ', artColor), seg('Loc: ', keyColor), seg('Stockholm, SE', valColor)],
    [seg('   _[____]_    ', artColor), seg('Role: ', keyColor), seg('SWE @ Google', valColor)],
    [seg('  /________\\   ', artColor), seg('OSS: ', keyColor), seg('multi-gitter,', valColor)],
    [seg('               ', artColor), seg('     JsBarcode', valColor)],
    [seg('               ', artColor), seg('Theme: ', keyColor), seg(ctx.palette, valColor)],
    [seg('               ', artColor), seg('CRT: ', keyColor), seg(ctx.crtPreset, valColor)],
  ];

  return { lines: rows, hadError: false, cleared: false };
}

function runStage(
  stage: ParsedStage,
  stdinText: string | null,
  isStreamedOut: boolean,
  ctx: ShellExecutionContext
): StageRunOutput {
  const { command, args } = stage;

  switch (command) {
    case 'ls':
      return runLs(args, ctx);

    case 'cd': {
      if (args.length > 1) {
        return { lines: [line('cd: too many arguments', 'error')], hadError: true, cleared: false };
      }
      const res = ctx.fs.cd(args[0]);
      if (!res.ok) {
        return {
          lines: [line(res.error ?? 'cd: error', 'error')],
          hadError: true,
          cleared: false,
        };
      }
      if (args[0] === '-') {
        return { lines: [line(ctx.fs.getCwd(), 'text')], hadError: false, cleared: false };
      }
      return { lines: [], hadError: false, cleared: false };
    }

    case 'pwd':
      return { lines: [line(ctx.fs.getCwd(), 'text')], hadError: false, cleared: false };

    case 'cat':
      return runCat(args, stdinText, isStreamedOut, ctx);

    case 'open':
    case 'xdg-open':
      return runOpen(args, ctx);

    case 'cv':
      return {
        lines: triggerFileAction({ type: 'open_cv' }, ctx),
        hadError: false,
        cleared: false,
      };

    case 'tree':
      return runTree(args, ctx);

    case 'grep':
      return runGrep(args, stdinText, ctx);

    case 'find':
      return runFind(args, ctx);

    case 'echo':
      return { lines: [line(args.join(' '), 'text')], hadError: false, cleared: false };

    case 'mkdir': {
      let recursive = false;
      const targets: string[] = [];
      for (const a of args) {
        if (a === '-p') recursive = true;
        else if (a.startsWith('-')) {
          return {
            lines: [line(`mkdir: invalid option '${a}'`, 'error')],
            hadError: true,
            cleared: false,
          };
        } else targets.push(a);
      }
      if (targets.length === 0) {
        return {
          lines: [line('mkdir: missing operand', 'error')],
          hadError: true,
          cleared: false,
        };
      }
      const out: StyledLine[] = [];
      let hadError = false;
      for (const t of targets) {
        const res = ctx.fs.mkdir(t, recursive);
        if (!res.ok) {
          out.push(line(res.error ?? 'mkdir: error', 'error'));
          hadError = true;
        }
      }
      return { lines: out, hadError, cleared: false };
    }

    case 'touch': {
      if (args.length === 0) {
        return {
          lines: [line('touch: missing file operand', 'error')],
          hadError: true,
          cleared: false,
        };
      }
      const out: StyledLine[] = [];
      let hadError = false;
      for (const t of args) {
        const res = ctx.fs.touch(t);
        if (!res.ok) {
          out.push(line(`touch: ${res.error ?? 'error'}`, 'error'));
          hadError = true;
        }
      }
      return { lines: out, hadError, cleared: false };
    }

    case 'rm':
      return runRm(args, ctx);

    case 'clear':
      ctx.emitEvent({ type: 'clear' });
      return { lines: [], hadError: false, cleared: true };

    case 'whoami':
      return { lines: [line('johan', 'text')], hadError: false, cleared: false };

    case 'uname': {
      if (args.includes('-a')) {
        return {
          lines: [line('LindellOS lindell.me 1.0.0 RetroCRT x64', 'text')],
          hadError: false,
          cleared: false,
        };
      }
      return { lines: [line('LindellOS', 'text')], hadError: false, cleared: false };
    }

    case 'history': {
      const out = ctx.history.map((cmd, idx) => [
        seg(`${String(idx + 1).padStart(3)}  `, 'muted'),
        seg(cmd, 'text'),
      ]);
      return { lines: out, hadError: false, cleared: false };
    }

    case 'help':
      return {
        lines: [
          line('LINDELL.ME OS // COMMANDS', 'header'),
          [seg('Files:  ', 'prompt'), seg('ls cd pwd cat tree find', 'text')],
          [seg('        ', 'prompt'), seg('grep echo mkdir touch rm', 'text')],
          [seg('Info:   ', 'prompt'), seg('cv neofetch whoami uname', 'text')],
          [seg('        ', 'prompt'), seg('open man history clear', 'text')],
          [seg('World:  ', 'prompt'), seg('look palette crt reboot', 'text')],
          line('Keys: Tab Up/Down Ctrl+C/L Shift+PgUp', 'muted'),
        ],
        hadError: false,
        cleared: false,
      };

    case 'man': {
      if (args.length === 0) {
        return {
          lines: [line('What manual page do you want?', 'error')],
          hadError: true,
          cleared: false,
        };
      }
      const topic = args[0];
      const page = MAN_PAGES[topic];
      if (!page) {
        return {
          lines: [line(`No manual entry for ${topic}`, 'error')],
          hadError: true,
          cleared: false,
        };
      }
      return {
        lines: [
          line(`${topic.toUpperCase()}(1) — ${page.summary}`, 'header'),
          [seg('Usage: ', 'prompt'), seg(page.usage, 'text')],
          ...page.details.map((d) => line(d, 'text')),
        ],
        hadError: false,
        cleared: false,
      };
    }

    case 'neofetch':
      return runNeofetch(ctx);

    case 'look':
    case 'orbit':
      ctx.emitEvent({ type: 'mode_change', mode: 'ORBIT' });
      return {
        lines: [line('[CAMERA] Entering ORBIT mode...', 'prompt')],
        hadError: false,
        cleared: false,
      };

    case 'palette': {
      if (args.length === 0) {
        return {
          lines: [
            [seg('Active palette: ', 'prompt'), seg(ctx.palette, 'text')],
            line(`Options: ${VALID_PALETTES.join(', ')}`, 'muted'),
          ],
          hadError: false,
          cleared: false,
        };
      }
      const next = args[0].toLowerCase();
      if (!(VALID_PALETTES as readonly string[]).includes(next)) {
        return {
          lines: [
            line(`palette: unknown theme '${args[0]}'`, 'error'),
            line(`Valid: ${VALID_PALETTES.join(', ')}`, 'muted'),
          ],
          hadError: true,
          cleared: false,
        };
      }
      ctx.emitEvent({ type: 'palette', palette: next });
      return {
        lines: [line(`[PALETTE] Selected '${next}'`, 'prompt')],
        hadError: false,
        cleared: false,
      };
    }

    case 'crt': {
      if (args.length === 0) {
        return {
          lines: [
            [seg('Active CRT preset: ', 'prompt'), seg(ctx.crtPreset, 'text')],
            line(`Options: ${VALID_CRT_PRESETS.join(', ')}`, 'muted'),
          ],
          hadError: false,
          cleared: false,
        };
      }
      const next = args[0].toLowerCase();
      if (!(VALID_CRT_PRESETS as readonly string[]).includes(next)) {
        return {
          lines: [
            line(`crt: unknown preset '${args[0]}'`, 'error'),
            line(`Valid: ${VALID_CRT_PRESETS.join(', ')}`, 'muted'),
          ],
          hadError: true,
          cleared: false,
        };
      }
      ctx.emitEvent({ type: 'crt', preset: next });
      return {
        lines: [line(`[CRT] Selected '${next}' preset`, 'prompt')],
        hadError: false,
        cleared: false,
      };
    }

    case 'reboot':
      ctx.emitEvent({ type: 'reboot' });
      return {
        lines: [line('[SYSTEM] Reboot requested...', 'header')],
        hadError: false,
        cleared: false,
      };

    default:
      return {
        lines: [line(`${command}: command not found`, 'error')],
        hadError: true,
        cleared: false,
      };
  }
}

/**
 * Executes a full POSIX-style shell command line (pipes, quotes, escapes, redirects).
 */
export function executeShellCommand(
  rawInput: string,
  ctx: ShellExecutionContext
): ShellExecutionResult {
  const parsed = parseShellLine(rawInput);
  if (!parsed.ok) {
    return {
      lines: [line(parsed.error, 'error')],
      plainText: parsed.error,
      hadError: true,
      cleared: false,
    };
  }

  if (parsed.stages.length === 0) {
    return { lines: [], plainText: '', hadError: false, cleared: false };
  }

  let stdinText: string | null = null;
  let lastResult: StageRunOutput = { lines: [], hadError: false, cleared: false };

  for (let i = 0; i < parsed.stages.length; i++) {
    const stage = parsed.stages[i];
    const hasNextPipe = i < parsed.stages.length - 1;
    const isStreamedOut = hasNextPipe || Boolean(parsed.redirect);

    lastResult = runStage(stage, stdinText, isStreamedOut, ctx);
    if (lastResult.hadError && isStreamedOut) {
      return {
        lines: lastResult.lines,
        plainText: linesToPlainText(lastResult.lines),
        hadError: true,
        cleared: lastResult.cleared,
      };
    }

    stdinText = linesToPlainText(lastResult.lines);
  }

  if (parsed.redirect) {
    const writeRes = ctx.fs.writeFile(
      parsed.redirect.target,
      stdinText ?? '',
      parsed.redirect.mode === 'append'
    );
    if (!writeRes.ok) {
      const errText = writeRes.error ?? 'Redirect failed';
      return {
        lines: [line(errText, 'error')],
        plainText: errText,
        hadError: true,
        cleared: false,
      };
    }
    return { lines: [], plainText: '', hadError: false, cleared: false };
  }

  return {
    lines: lastResult.lines,
    plainText: linesToPlainText(lastResult.lines),
    hadError: lastResult.hadError,
    cleared: lastResult.cleared,
  };
}
