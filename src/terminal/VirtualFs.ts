import {
  FileAction,
  HOME_DIR,
  PORTFOLIO_DIRS,
  PORTFOLIO_FILES,
  SeedFileSpec,
} from './PortfolioContent';

export interface FsDirNode {
  type: 'dir';
  name: string;
  children: Map<string, FsNode>;
  modifiedAt: number;
}

export interface FsFileNode {
  type: 'file';
  name: string;
  content: string;
  modifiedAt: number;
  action?: FileAction;
  openAction?: FileAction;
  sideEffectAction?: SeedFileSpec['sideEffectAction'];
}

export type FsNode = FsDirNode | FsFileNode;

export interface FsResult<T = undefined> {
  ok: boolean;
  value?: T;
  error?: string;
}

export interface RmOptions {
  recursive?: boolean;
  force?: boolean;
}

const DEFAULT_TIMESTAMP = 1740000000000;

/**
 * In-memory hierarchical Unix virtual filesystem rooted at `/` with home `/home/johan`.
 */
export class VirtualFs {
  private root!: FsDirNode;
  private cwd = HOME_DIR;
  private prevCwd = HOME_DIR;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.root = {
      type: 'dir',
      name: '',
      children: new Map(),
      modifiedAt: DEFAULT_TIMESTAMP,
    };
    this.cwd = HOME_DIR;
    this.prevCwd = HOME_DIR;

    for (const dirPath of PORTFOLIO_DIRS) {
      this.ensureDir(dirPath);
    }

    for (const file of PORTFOLIO_FILES) {
      this.seedFile(
        file.path,
        file.content,
        file.action,
        file.openAction,
        file.sideEffectAction
      );
    }
  }

  private ensureDir(absPath: string): FsDirNode {
    const parts = absPath.split('/').filter(Boolean);
    let curr = this.root;
    for (const part of parts) {
      const existing = curr.children.get(part);
      if (existing && existing.type === 'dir') {
        curr = existing;
      } else {
        const created: FsDirNode = {
          type: 'dir',
          name: part,
          children: new Map(),
          modifiedAt: DEFAULT_TIMESTAMP,
        };
        curr.children.set(part, created);
        curr = created;
      }
    }
    return curr;
  }

  private seedFile(
    absPath: string,
    content: string,
    action?: FileAction,
    openAction?: FileAction,
    sideEffectAction?: SeedFileSpec['sideEffectAction']
  ): void {
    const { parentPath, baseName } = this.splitParent(absPath);
    const parent = this.ensureDir(parentPath);
    parent.children.set(baseName, {
      type: 'file',
      name: baseName,
      content,
      modifiedAt: DEFAULT_TIMESTAMP,
      action,
      openAction,
      sideEffectAction,
    });
  }

  public getHome(): string {
    return HOME_DIR;
  }

  public getCwd(): string {
    return this.cwd;
  }

  public getPrevCwd(): string {
    return this.prevCwd;
  }

  public getDisplayCwd(): string {
    if (this.cwd === HOME_DIR) return '~';
    if (this.cwd.startsWith(`${HOME_DIR}/`)) {
      return `~${this.cwd.slice(HOME_DIR.length)}`;
    }
    return this.cwd;
  }

  /**
   * Resolves relative, absolute, `~`, `.`, and `..` paths into canonical normalized paths.
   * Returns `""` for empty/whitespace paths so file commands reject empty paths.
   */
  public resolvePath(rawPath: string): string {
    let input = rawPath.trim();
    if (!input) {
      return '';
    }
    if (input === '~') {
      return HOME_DIR;
    }
    if (input.startsWith('~/')) {
      input = `${HOME_DIR}${input.slice(1)}`;
    }

    const baseParts = input.startsWith('/') ? [] : this.cwd.split('/').filter(Boolean);
    const tokens = input.split('/');
    const stack = [...baseParts];

    for (const token of tokens) {
      if (!token || token === '.') continue;
      if (token === '..') {
        if (stack.length > 0) stack.pop();
      } else {
        stack.push(token);
      }
    }

    return `/${stack.join('/')}`;
  }

  private splitParent(absPath: string): { parentPath: string; baseName: string } {
    const clean = this.resolvePath(absPath);
    if (!clean) {
      return { parentPath: '', baseName: '' };
    }
    if (clean === '/') {
      return { parentPath: '/', baseName: '' };
    }
    const idx = clean.lastIndexOf('/');
    const parentPath = idx === 0 ? '/' : clean.slice(0, idx);
    const baseName = clean.slice(idx + 1);
    return { parentPath, baseName };
  }

  public stat(rawPath: string): FsNode | null {
    const abs = this.resolvePath(rawPath);
    if (!abs) return null;
    if (abs === '/') return this.root;
    const parts = abs.split('/').filter(Boolean);
    let curr: FsNode = this.root;
    for (const part of parts) {
      if (curr.type !== 'dir') return null;
      const next = curr.children.get(part);
      if (!next) return null;
      curr = next;
    }
    return curr;
  }

  public readDir(rawPath: string, includeHidden = false): FsResult<FsNode[]> {
    const node = this.stat(rawPath);
    if (!node) {
      return { ok: false, error: `cannot access '${rawPath}': No such file or directory` };
    }
    if (node.type !== 'dir') {
      return { ok: false, error: `'${rawPath}': Not a directory` };
    }
    const entries = [...node.children.values()]
      .filter((child) => includeHidden || !child.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, value: entries };
  }

  public cd(rawPath?: string): FsResult<string> {
    const targetInput = rawPath?.trim() ?? '';
    let targetPath: string;
    if (!targetInput) {
      targetPath = HOME_DIR;
    } else if (targetInput === '-') {
      targetPath = this.prevCwd;
    } else {
      targetPath = this.resolvePath(targetInput);
    }

    const node = this.stat(targetPath);
    if (!node) {
      return { ok: false, error: `cd: ${rawPath}: No such file or directory` };
    }
    if (node.type !== 'dir') {
      return { ok: false, error: `cd: ${rawPath}: Not a directory` };
    }

    this.prevCwd = this.cwd;
    this.cwd = targetPath;
    return { ok: true, value: this.cwd };
  }

  public readFile(rawPath: string): FsResult<FsFileNode> {
    const node = this.stat(rawPath);
    if (!node) {
      return { ok: false, error: `${rawPath}: No such file or directory` };
    }
    if (node.type === 'dir') {
      return { ok: false, error: `${rawPath}: Is a directory` };
    }
    return { ok: true, value: node };
  }

  public writeFile(rawPath: string, content: string, append = false): FsResult<FsFileNode> {
    const abs = this.resolvePath(rawPath);
    if (!abs) {
      return { ok: false, error: `${rawPath}: No such file or directory` };
    }
    if (abs === '/') {
      return { ok: false, error: `${rawPath}: Is a directory` };
    }
    const { parentPath, baseName } = this.splitParent(abs);
    if (!baseName) {
      return { ok: false, error: `${rawPath}: Invalid path` };
    }
    const parent = this.stat(parentPath);
    if (!parent) {
      return { ok: false, error: `${rawPath}: No such file or directory` };
    }
    if (parent.type !== 'dir') {
      return { ok: false, error: `${rawPath}: Not a directory` };
    }

    const existing = parent.children.get(baseName);
    if (existing) {
      if (existing.type === 'dir') {
        return { ok: false, error: `${rawPath}: Is a directory` };
      }
      const nextContent = append
        ? existing.content
          ? `${existing.content}\n${content}`
          : content
        : content;
      existing.content = nextContent;
      existing.modifiedAt = Date.now();
      return { ok: true, value: existing };
    }

    const fileNode: FsFileNode = {
      type: 'file',
      name: baseName,
      content,
      modifiedAt: Date.now(),
    };
    parent.children.set(baseName, fileNode);
    parent.modifiedAt = Date.now();
    return { ok: true, value: fileNode };
  }

  public touch(rawPath: string): FsResult<FsFileNode> {
    const abs = this.resolvePath(rawPath);
    if (!abs) {
      return { ok: false, error: `cannot touch '${rawPath}': No such file or directory` };
    }
    const existing = this.stat(abs);
    if (existing) {
      existing.modifiedAt = Date.now();
      if (existing.type === 'file') {
        return { ok: true, value: existing };
      }
      return { ok: true };
    }
    return this.writeFile(abs, '', false);
  }

  public mkdir(rawPath: string, recursive = false): FsResult<FsDirNode> {
    const abs = this.resolvePath(rawPath);
    if (!abs) {
      return {
        ok: false,
        error: `mkdir: cannot create directory '${rawPath}': No such file or directory`,
      };
    }
    if (abs === '/') {
      return recursive
        ? { ok: true, value: this.root }
        : { ok: false, error: `mkdir: cannot create directory '${rawPath}': File exists` };
    }

    if (recursive) {
      const parts = abs.split('/').filter(Boolean);
      let curr = this.root;
      for (const part of parts) {
        const next = curr.children.get(part);
        if (next) {
          if (next.type !== 'dir') {
            return {
              ok: false,
              error: `mkdir: cannot create directory '${rawPath}': Not a directory`,
            };
          }
          curr = next;
        } else {
          const created: FsDirNode = {
            type: 'dir',
            name: part,
            children: new Map(),
            modifiedAt: Date.now(),
          };
          curr.children.set(part, created);
          curr = created;
        }
      }
      return { ok: true, value: curr };
    }

    const { parentPath, baseName } = this.splitParent(abs);
    const parent = this.stat(parentPath);
    if (!parent) {
      return {
        ok: false,
        error: `mkdir: cannot create directory '${rawPath}': No such file or directory`,
      };
    }
    if (parent.type !== 'dir') {
      return {
        ok: false,
        error: `mkdir: cannot create directory '${rawPath}': Not a directory`,
      };
    }
    if (parent.children.has(baseName)) {
      return {
        ok: false,
        error: `mkdir: cannot create directory '${rawPath}': File exists`,
      };
    }

    const created: FsDirNode = {
      type: 'dir',
      name: baseName,
      children: new Map(),
      modifiedAt: Date.now(),
    };
    parent.children.set(baseName, created);
    parent.modifiedAt = Date.now();
    return { ok: true, value: created };
  }

  public rm(rawPath: string, options: RmOptions = {}): FsResult {
    const trimmed = rawPath.trim();
    const abs = this.resolvePath(trimmed);
    if (!abs) {
      return { ok: false, error: `rm: cannot remove '${rawPath}': No such file or directory` };
    }

    if (abs === '/' || trimmed === '/') {
      return { ok: false, error: `rm: refusing to remove '/'` };
    }
    if (abs === '/dev' || abs === '/dev/sun' || abs === '/dev/waves' || abs === '/dev/sky') {
      return { ok: false, error: `rm: cannot remove '${rawPath}': Device or resource busy` };
    }
    if (trimmed === '.' || trimmed === '..' || trimmed.endsWith('/.') || trimmed.endsWith('/..')) {
      return { ok: false, error: `rm: refusing to remove '.' or '..'` };
    }

    const node = this.stat(abs);
    if (!node) {
      if (options.force) {
        return { ok: true };
      }
      return { ok: false, error: `rm: cannot remove '${rawPath}': No such file or directory` };
    }

    if (node.type === 'dir' && !options.recursive) {
      return { ok: false, error: `rm: cannot remove '${rawPath}': Is a directory` };
    }

    if (this.cwd === abs || this.cwd.startsWith(`${abs}/`)) {
      return { ok: false, error: `rm: cannot remove current working directory '${rawPath}'` };
    }

    const { parentPath, baseName } = this.splitParent(abs);
    const parent = this.stat(parentPath);
    if (!parent || parent.type !== 'dir') {
      return { ok: false, error: `rm: cannot remove '${rawPath}': Invalid parent` };
    }

    parent.children.delete(baseName);
    parent.modifiedAt = Date.now();
    return { ok: true };
  }

  public listNamesInDir(dirPath: string): string[] {
    const res = this.readDir(dirPath, true);
    if (!res.ok || !res.value) return [];
    return res.value.map((n) => (n.type === 'dir' ? `${n.name}/` : n.name));
  }
}
