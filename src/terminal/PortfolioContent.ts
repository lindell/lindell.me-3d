export type ProjectCardId = 'jsbarcode' | 'multi-gitter' | 'sr-restored' | 'home-assistant';

export type FileAction =
  | { type: 'open_cv' }
  | { type: 'open_projects'; projectId?: ProjectCardId }
  | { type: 'open_url'; url: string; label: string }
  | { type: 'trigger_secrets_trap' };

export interface SeedFileSpec {
  path: string;
  content: string;
  /** Triggered by both `cat` and `open` unless piped or invoked with `--raw`. */
  action?: FileAction;
  /** Triggered only by `open` / `xdg-open` (`cat` prints content directly). */
  openAction?: FileAction;
  /** Non-suppressing side effect emitted when viewed/opened unless piped or `--raw`. */
  sideEffectAction?: { type: 'character_peek'; source: 'about' | 'whoami' | 'greeting' };
}

export const HOME_DIR = '/home/johan';

export const PORTFOLIO_DIRS: readonly string[] = [
  '/dev',
  '/home',
  HOME_DIR,
  `${HOME_DIR}/projects`,
  `${HOME_DIR}/links`,
  '/tmp',
];

export const PORTFOLIO_FILES: readonly SeedFileSpec[] = [
  {
    path: `${HOME_DIR}/about.txt`,
    sideEffectAction: { type: 'character_peek', source: 'about' },
    content: [
      'JOHAN LINDELL',
      'Software Engineer @ Google',
      'Stockholm, Sweden',
      '------------------------------------',
      '20+ years building digital products,',
      'scalable systems, and dev tools.',
      'Currently working on video',
      'conferencing & WebRTC at Google.',
      '',
      'Education: MSc Programming &',
      'Algorithms, Linkoping University.',
      'Open source: multi-gitter,',
      'JsBarcode, and much more.',
      'Web: https://lindell.me',
    ].join('\n'),
  },
  {
    path: `${HOME_DIR}/cv.html`,
    action: { type: 'open_cv' },
    content: [
      'JOHAN LINDELL — CURRICULUM VITAE',
      'Role: Software Engineer @ Google',
      'Location: Stockholm, Sweden',
      'CV: https://cv.lindell.me',
      '',
      'EXPERIENCE',
      '* Google — Software Engineer',
      '  Currently: video conferencing &',
      '  WebRTC media delivery.',
      '* Lendo — Technical Lead',
      '  Scalable platforms & market launch.',
      '* 20+ years building digital',
      '  products, systems, and dev tools.',
      '',
      'EDUCATION',
      '* MSc Programming & Algorithms',
      '  Linkoping University, Sweden',
      '',
      'OPEN SOURCE',
      '* multi-gitter (Go, bulk repo PRs)',
      '* JsBarcode (JS barcode generator)',
      '* ...and much more (see projects/)',
    ].join('\n'),
  },
  {
    path: `${HOME_DIR}/projects/multi-gitter.md`,
    action: { type: 'open_projects', projectId: 'multi-gitter' },
    content: [
      '# multi-gitter',
      '',
      'Update multiple Git repositories in',
      'bulk using automated scriptable',
      'pull requests across GitHub,',
      'GitLab, Bitbucket, and Gitea.',
      '',
      'Repo:',
      'https://github.com/lindell/multi-gitter',
      '',
      "Tip: run 'projects' or 'cat projects'",
    ].join('\n'),
  },
  {
    path: `${HOME_DIR}/projects/jsbarcode.md`,
    action: { type: 'open_projects', projectId: 'jsbarcode' },
    content: [
      '# JsBarcode',
      '',
      'Popular JavaScript barcode',
      'generation library supporting',
      'CODE128, EAN, UPC, ITF, and more',
      'in browsers and Node.js.',
      '',
      'Repo:',
      'https://github.com/lindell/JsBarcode',
      '',
      "Tip: run 'projects' or 'cat projects'",
    ].join('\n'),
  },
  {
    path: `${HOME_DIR}/projects/sr-restored.md`,
    action: { type: 'open_projects', projectId: 'sr-restored' },
    content: [
      '# sr-restored',
      '',
      'Restores open RSS podcast feeds',
      'for Sveriges Radio programs via',
      'sr-restored.se so you can listen',
      'in any podcast app.',
      '',
      'Repo:',
      'https://github.com/lindell/sr-restored',
      '',
      "Tip: run 'projects' or 'cat projects'",
    ].join('\n'),
  },
  {
    path: `${HOME_DIR}/projects/home-assistant.md`,
    action: { type: 'open_projects', projectId: 'home-assistant' },
    content: [
      '# Home Assistant Integrations',
      '',
      'Custom media player integrations',
      'for streaming Swedish TV directly',
      'in Home Assistant.',
      '',
      'SVT Play:',
      'https://github.com/lindell/home-assistant-svt-play',
      'TV4 Play:',
      'https://github.com/lindell/home-assistant-tv4-play',
    ].join('\n'),
  },
  {
    path: `${HOME_DIR}/links/github.url`,
    action: {
      type: 'open_url',
      url: 'https://github.com/lindell',
      label: 'GitHub',
    },
    content: '[InternetShortcut]\nURL=https://github.com/lindell',
  },
  {
    path: `${HOME_DIR}/links/linkedin.url`,
    action: {
      type: 'open_url',
      url: 'https://www.linkedin.com/in/johan-lindell/',
      label: 'LinkedIn',
    },
    content: '[InternetShortcut]\nURL=https://www.linkedin.com/in/johan-lindell/',
  },
  {
    path: `${HOME_DIR}/links/email.url`,
    action: {
      type: 'open_url',
      url: 'mailto:johan@lindell.me',
      label: 'Email',
    },
    content: '[InternetShortcut]\nURL=mailto:johan@lindell.me',
  },
  {
    path: '/dev/README',
    content: [
      '/dev — LIVE 3D WORLD DEVICES',
      'Read:  \'cat /dev/sun\'',
      'Write: echo <val> > /dev/<name>',
      '',
      'Try clicking or typing:',
      "  'echo eclipse > /dev/sun'",
      "  'echo storm > /dev/waves'",
      "  'echo #00ffaa > /dev/sky'",
      "  'echo reset > /dev/sun'",
    ].join('\n'),
  },
  {
    path: '/dev/sun',
    content: 'mode=normal\nsize=1.0\nelevation=3.2deg\neclipse=0',
  },
  {
    path: '/dev/waves',
    content: 'amplitude=1.0\nspeed=1.0\ndirection=forward',
  },
  {
    path: '/dev/sky',
    content: 'mode=palette\nvalue=vaporwave',
  },
  {
    path: '/tmp/secrets.txt',
    action: { type: 'trigger_secrets_trap' },
    content: [
      '[CLASSIFIED // /tmp/secrets.txt]',
      'ACCESS LEVEL: RESTRICTED',
      'Nice try. Nothing to steal here.',
    ].join('\n'),
  },
];
