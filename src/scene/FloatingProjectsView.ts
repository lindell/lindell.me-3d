import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { ProjectCardId } from '../terminal/PortfolioContent';
import { populateCode128SvgElement } from '../ui/Code128Barcode';
import { PROJECTS_VIEW_PRESET } from './CameraRig';
import { prefersReducedMotion } from './motionPreference';

export interface FloatingProjectsViewOptions {
  width: number;
  height: number;
  onClose: () => void;
  onCardHover?: () => void;
  onCardClick?: () => void;
}

interface FloatingItemSpec {
  id: string;
  widthPx: number;
  heightPx: number;
  offset: readonly [number, number, number];
  tiltDeg: readonly [number, number, number];
  bobPhase: number;
  bobAmp: number;
  isCard: boolean;
}

interface ManagedFloatingObject {
  spec: FloatingItemSpec;
  slotEl: HTMLDivElement;
  contentEl: HTMLElement;
  cssObject: CSS3DObject;
  basePos: THREE.Vector3;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const DESKTOP_CSS3D_SCALE = 0.00192;
const MOBILE_TOP_INSET_PX = 12;
const MOBILE_BOB_AMP = 0.004;
const MOBILE_BASE_YAW_DEG = -1.4;
const MOBILE_BASE_PITCH_DEG = 0.25;
const MOBILE_BASE_ROLL_DEG = -0.2;
const DETERMINISTIC_BASE_SECONDS = 16 * 3600 + 29 * 60 + 12; // 16:29:12
const OPEN_REVEAL_SPEED = 10.0;
const CLOSE_HOLD_SECONDS = 0.58;
const CLOSE_REVEAL_SPEED = 6.0;
const POINTER_DAMP_SPEED = 6.5;
const POINTER_SHIFT_X_M = 0.028;
const POINTER_SHIFT_Y_M = 0.02;
const POINTER_YAW_DEG = 1.8;
const POINTER_PITCH_DEG = 1.4;

const PROJECT_URLS = {
  jsbarcode: 'https://github.com/lindell/JsBarcode',
  'multi-gitter': 'https://github.com/lindell/multi-gitter',
  'sr-restored': 'https://github.com/lindell/sr-restored',
  'home-assistant-svt': 'https://github.com/lindell/home-assistant-svt-play',
  'home-assistant-tv4': 'https://github.com/lindell/home-assistant-tv4-play',
} as const;

const FLOATING_ITEM_SPECS: readonly FloatingItemSpec[] = [
  {
    id: 'project-card-jsbarcode',
    widthPx: 396,
    heightPx: 214,
    offset: [-0.402, 0.196, 0.02],
    tiltDeg: [2.6, -0.5, -0.45],
    bobPhase: 0.0,
    bobAmp: 0.0038,
    isCard: true,
  },
  {
    id: 'project-card-multi-gitter',
    widthPx: 396,
    heightPx: 214,
    offset: [0.402, 0.196, -0.01],
    tiltDeg: [-2.3, -0.5, 0.4],
    bobPhase: 1.35,
    bobAmp: 0.0038,
    isCard: true,
  },
  {
    id: 'project-card-sr-restored',
    widthPx: 396,
    heightPx: 184,
    offset: [-0.402, -0.242, 0.0],
    tiltDeg: [2.1, 0.55, 0.4],
    bobPhase: 2.7,
    bobAmp: 0.0034,
    isCard: true,
  },
  {
    id: 'project-card-home-assistant',
    widthPx: 396,
    heightPx: 184,
    offset: [0.402, -0.242, 0.015],
    tiltDeg: [-2.1, 0.55, -0.4],
    bobPhase: 4.05,
    bobAmp: 0.0034,
    isCard: true,
  },
  {
    id: 'projects-close-pill',
    widthPx: 132,
    heightPx: 32,
    offset: [0.0, -0.506, 0.03],
    tiltDeg: [0.0, 0.0, 0.0],
    bobPhase: 0.65,
    bobAmp: 0.0022,
    isCard: false,
  },
];

function formatTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function formatWallClockTime(date: Date): string {
  return `${formatTwoDigits(date.getHours())}:${formatTwoDigits(date.getMinutes())}:${formatTwoDigits(date.getSeconds())}`;
}

function formatDeterministicClockTime(elapsedSeconds: number): string {
  const totalSeconds = (DETERMINISTIC_BASE_SECONDS + Math.max(0, Math.floor(elapsedSeconds))) % 86400;
  const hh = Math.floor(totalSeconds / 3600);
  const mm = Math.floor((totalSeconds % 3600) / 60);
  const ss = totalSeconds % 60;
  return `${formatTwoDigits(hh)}:${formatTwoDigits(mm)}:${formatTwoDigits(ss)}`;
}

/**
 * Renders the 90-degree right floating 4-card projects constellation inside
 * Three.js CSS3DRenderer on desktop (`aspect >= 0.85`) and a 3D-anchored
 * scrollable floating card stack inside CSS3DRenderer on mobile portrait
 * (`aspect < 0.85`), with a live zero-dependency ISO/IEC 15417 Code 128B
 * barcode clock on JsBarcode.
 */
export class FloatingProjectsView {
  private readonly css3dRenderer: CSS3DRenderer;
  private readonly cssScene: THREE.Scene;
  private readonly desktopLayerEl: HTMLElement;
  private readonly mobileLayerEl: HTMLDivElement;
  private readonly mobileStackEl: HTMLDivElement;
  private readonly mobileCssObject: CSS3DObject;

  private readonly items: ManagedFloatingObject[] = [];
  private readonly cardById = new Map<ProjectCardId, HTMLElement>();
  private readonly interactiveEls: HTMLElement[] = [];

  private readonly closePillEl: HTMLButtonElement;
  private readonly barcodeSvgEl: SVGSVGElement;
  private readonly barcodeTimeEl: HTMLDivElement;

  private readonly anchorPos = new THREE.Vector3(...PROJECTS_VIEW_PRESET.target);
  private readonly cameraPos = new THREE.Vector3(...PROJECTS_VIEW_PRESET.pos);
  private readonly baseQuat = new THREE.Quaternion();
  private readonly rightVec = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3();
  private readonly forwardVec = new THREE.Vector3();
  private readonly tiltQuat = new THREE.Quaternion();
  private readonly tiltEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  private readonly onClose: () => void;
  private readonly onCardHover?: () => void;
  private readonly onCardClick?: () => void;

  private layoutMode: 'desktop' | 'mobile' = 'desktop';
  private viewportWidth: number;
  private viewportHeight: number;
  private visible = false;
  private revealProgress = 0;
  private closeDelaySeconds = 0;
  private elapsedSeconds = 0;
  private deterministic = false;
  private deterministicElapsed = 0;
  private barcodeClockText = '';
  private focusedProjectId: ProjectCardId | null = null;
  private pendingInitialFocusCardId: ProjectCardId | null = null;
  private focusTimerSeconds = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private pointerX = 0;
  private pointerY = 0;
  private disposed = false;

  private readonly cleanupListeners: Array<() => void> = [];

  constructor(opts: FloatingProjectsViewOptions) {
    this.onClose = opts.onClose;
    this.onCardHover = opts.onCardHover;
    this.onCardClick = opts.onCardClick;
    this.viewportWidth = Math.max(1, opts.width);
    this.viewportHeight = Math.max(1, opts.height);

    this.css3dRenderer = new CSS3DRenderer();
    this.css3dRenderer.setSize(this.viewportWidth, this.viewportHeight);

    this.desktopLayerEl = this.css3dRenderer.domElement;
    this.desktopLayerEl.id = 'projects-css3d-layer';
    this.desktopLayerEl.setAttribute('role', 'dialog');
    this.desktopLayerEl.setAttribute('aria-modal', 'true');
    this.desktopLayerEl.setAttribute('aria-label', 'Projects showcase');
    this.desktopLayerEl.setAttribute('aria-hidden', 'true');
    this.desktopLayerEl.tabIndex = -1;
    document.body.appendChild(this.desktopLayerEl);

    this.mobileLayerEl = document.createElement('div');
    this.mobileLayerEl.id = 'projects-mobile-layer';
    this.mobileLayerEl.setAttribute('role', 'region');
    this.mobileLayerEl.setAttribute('aria-label', 'Projects showcase');
    this.mobileLayerEl.setAttribute('aria-hidden', 'true');
    this.mobileLayerEl.hidden = true;

    this.mobileStackEl = document.createElement('div');
    this.mobileStackEl.className = 'projects-mobile-stack';
    this.mobileLayerEl.appendChild(this.mobileStackEl);

    // Orient the constellation anchor to face the projects_view camera
    const helperObj = new THREE.Object3D();
    helperObj.position.copy(this.anchorPos);
    helperObj.lookAt(this.cameraPos);
    this.baseQuat.copy(helperObj.quaternion);
    this.rightVec.set(1, 0, 0).applyQuaternion(this.baseQuat).normalize();
    this.upVec.set(0, 1, 0).applyQuaternion(this.baseQuat).normalize();
    this.forwardVec.set(0, 0, 1).applyQuaternion(this.baseQuat).normalize();

    const jsBarcodeParts = this.buildJsBarcodeCard();
    this.barcodeSvgEl = jsBarcodeParts.svgEl;
    this.barcodeTimeEl = jsBarcodeParts.timeEl;

    const multiGitterCard = this.buildStandardCard({
      id: 'multi-gitter',
      domId: 'project-card-multi-gitter',
      title: 'multi-gitter',
      badge: 'GO · CLI',
      badgeClass: 'project-badge--lavender',
      description:
        'Update multiple Git repositories in bulk with automated pull requests across GitHub, GitLab & Bitbucket.',
      footerLabel: 'github.com/lindell/multi-gitter',
      url: PROJECT_URLS['multi-gitter'],
    });

    const srRestoredCard = this.buildStandardCard({
      id: 'sr-restored',
      domId: 'project-card-sr-restored',
      title: 'sr-restored',
      badge: 'WEB · RSS',
      badgeClass: 'project-badge--pink',
      description:
        'Restores open RSS podcast feeds for Sveriges Radio programs so you can listen in any podcast app.',
      footerLabel: 'github.com/lindell/sr-restored',
      url: PROJECT_URLS['sr-restored'],
    });

    const homeAssistantCard = this.buildHomeAssistantCard();

    this.closePillEl = document.createElement('button');
    this.closePillEl.type = 'button';
    this.closePillEl.id = 'projects-close-pill';
    this.closePillEl.className = 'projects-close-pill';
    this.closePillEl.dataset.action = 'close-projects';
    this.closePillEl.setAttribute('aria-label', 'Close projects showcase and return to terminal');
    this.closePillEl.textContent = 'CLOSE · ESC';

    const onCloseClick = (e: MouseEvent) => {
      e.stopPropagation();
      this.onCardClick?.();
      this.onClose();
    };
    const onCloseEnter = () => {
      this.onCardHover?.();
    };
    this.closePillEl.addEventListener('click', onCloseClick);
    this.closePillEl.addEventListener('pointerenter', onCloseEnter);
    this.cleanupListeners.push(() => {
      this.closePillEl.removeEventListener('click', onCloseClick);
      this.closePillEl.removeEventListener('pointerenter', onCloseEnter);
    });
    this.interactiveEls.push(this.closePillEl);

    const contentByDomId = new Map<string, HTMLElement>([
      ['project-card-jsbarcode', jsBarcodeParts.cardEl],
      ['project-card-multi-gitter', multiGitterCard],
      ['project-card-sr-restored', srRestoredCard],
      ['project-card-home-assistant', homeAssistantCard],
      ['projects-close-pill', this.closePillEl],
    ]);

    this.cssScene = new THREE.Scene();
    const cameraMountEl =
      this.desktopLayerEl.firstElementChild?.firstElementChild ?? this.desktopLayerEl;

    this.mobileCssObject = new CSS3DObject(this.mobileLayerEl);
    this.mobileCssObject.position.copy(this.anchorPos);
    this.mobileCssObject.visible = false;
    this.cssScene.add(this.mobileCssObject);
    cameraMountEl.appendChild(this.mobileLayerEl);

    for (const spec of FLOATING_ITEM_SPECS) {
      const contentEl = contentByDomId.get(spec.id)!;
      const slotEl = document.createElement('div');
      slotEl.className = spec.isCard ? 'projects-css3d-slot' : 'projects-css3d-slot projects-css3d-slot--pill';
      slotEl.style.width = `${spec.widthPx}px`;
      slotEl.style.height = `${spec.heightPx}px`;

      const cssObject = new CSS3DObject(slotEl);
      cssObject.scale.setScalar(DESKTOP_CSS3D_SCALE);

      const basePos = this.anchorPos
        .clone()
        .addScaledVector(this.rightVec, spec.offset[0])
        .addScaledVector(this.upVec, spec.offset[1])
        .addScaledVector(this.forwardVec, spec.offset[2]);

      cssObject.position.copy(basePos);
      this.cssScene.add(cssObject);
      cameraMountEl.appendChild(slotEl);

      this.items.push({
        spec,
        slotEl,
        contentEl,
        cssObject,
        basePos,
      });
    }

    const onBackdropClick = (e: MouseEvent) => {
      if (!this.visible) return;
      const target = e.target as Node | null;
      if (target && this.items.some((item) => item.contentEl.contains(target))) {
        return;
      }
      this.onClose();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.disposed || e.pointerType === 'touch') return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      this.targetPointerX = THREE.MathUtils.clamp((e.clientX / vw) * 2 - 1, -1, 1);
      this.targetPointerY = THREE.MathUtils.clamp((e.clientY / vh) * 2 - 1, -1, 1);
    };
    const onPointerLeave = () => {
      this.targetPointerX = 0;
      this.targetPointerY = 0;
    };

    const onKeyDownTrap = (e: KeyboardEvent) => {
      if (this.disposed || !this.visible || e.key !== 'Tab') return;
      const ordered = this.interactiveEls;
      if (ordered.length === 0) return;

      const active = document.activeElement;
      const first = ordered[0];
      const last = ordered[ordered.length - 1];
      const inside = active instanceof Node && this.desktopLayerEl.contains(active);

      if (active === this.desktopLayerEl || !inside) {
        if (e.shiftKey) {
          e.preventDefault();
          this.pendingInitialFocusCardId = null;
          this.focusElement(last);
        } else if (this.pendingInitialFocusCardId) {
          const target = this.cardById.get(this.pendingInitialFocusCardId) ?? first;
          this.pendingInitialFocusCardId = null;
          e.preventDefault();
          this.focusElement(target);
        } else if (active !== this.desktopLayerEl) {
          e.preventDefault();
          this.focusElement(first);
        }
        return;
      }

      this.pendingInitialFocusCardId = null;
      if (!e.shiftKey && active === last) {
        e.preventDefault();
        this.focusElement(first);
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        this.focusElement(last);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (this.disposed || !this.visible) return;
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (this.layoutMode === 'mobile' && this.mobileStackEl.contains(target)) {
        try {
          target.scrollIntoView({
            block: 'nearest',
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          });
        } catch {
          // Ignore unsupported scrollIntoView options
        }
      }
    };

    this.desktopLayerEl.addEventListener('click', onBackdropClick);
    window.addEventListener('keydown', onKeyDownTrap);
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    this.cleanupListeners.push(() => {
      this.desktopLayerEl.removeEventListener('click', onBackdropClick);
      window.removeEventListener('keydown', onKeyDownTrap);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
    });

    this.syncBarcodeClock(true);
    this.applyLayout(opts.width, opts.height, true);
    this.syncVisibilityDom();
    this.updateTransform();
  }

  private createCardHeader(titleText: string, badgeText: string, badgeClass: string): HTMLDivElement {
    const header = document.createElement('div');
    header.className = 'project-card-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'project-card-title-wrap';

    const title = document.createElement('span');
    title.className = 'project-card-title';
    title.textContent = titleText;

    const arrow = document.createElement('span');
    arrow.className = 'project-card-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';

    titleWrap.append(title, arrow);

    const badge = document.createElement('span');
    badge.className = `project-badge ${badgeClass}`;
    badge.textContent = badgeText;

    header.append(titleWrap, badge);
    return header;
  }

  private registerExternalLinkHandlers(el: HTMLElement, url: string): void {
    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.onCardClick?.();
      this.openExternalUrl(url);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        this.onCardClick?.();
        this.openExternalUrl(url);
      }
    };
    const onEnter = () => {
      this.onCardHover?.();
    };
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKeyDown);
    el.addEventListener('pointerenter', onEnter);
    this.cleanupListeners.push(() => {
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('pointerenter', onEnter);
    });
  }

  private buildJsBarcodeCard(): {
    cardEl: HTMLAnchorElement;
    svgEl: SVGSVGElement;
    timeEl: HTMLDivElement;
  } {
    const cardEl = document.createElement('a');
    cardEl.id = 'project-card-jsbarcode';
    cardEl.className = 'project-card project-card--jsbarcode';
    cardEl.href = PROJECT_URLS.jsbarcode;
    cardEl.target = '_blank';
    cardEl.rel = 'noopener noreferrer';
    cardEl.dataset.projectCard = 'jsbarcode';
    cardEl.setAttribute('aria-label', 'JsBarcode — Open GitHub repository in new tab');
    cardEl.setAttribute('aria-describedby', 'project-desc-jsbarcode');

    const header = this.createCardHeader('JsBarcode', 'JS · LIBRARY', 'project-badge--mint');

    const desc = document.createElement('p');
    desc.id = 'project-desc-jsbarcode';
    desc.className = 'project-card-desc';
    desc.textContent = 'Barcode generator for browsers & Node.js.';

    const clockBox = document.createElement('div');
    clockBox.className = 'barcode-clock-box';

    const svgEl = document.createElementNS(SVG_NS, 'svg');
    svgEl.setAttribute('class', 'barcode-clock-svg');

    const metaRow = document.createElement('div');
    metaRow.className = 'barcode-clock-meta';

    const timeEl = document.createElement('div');
    timeEl.className = 'barcode-clock-time';
    timeEl.textContent = '16:29:12';

    const livePill = document.createElement('span');
    livePill.className = 'barcode-clock-live-pill';
    const dot = document.createElement('span');
    dot.className = 'barcode-clock-live-dot';
    dot.setAttribute('aria-hidden', 'true');
    const liveLabel = document.createElement('span');
    liveLabel.textContent = 'LIVE CLOCK';
    livePill.append(dot, liveLabel);

    metaRow.append(timeEl, livePill);
    clockBox.append(svgEl, metaRow);
    cardEl.append(header, desc, clockBox);

    this.registerExternalLinkHandlers(cardEl, PROJECT_URLS.jsbarcode);
    this.cardById.set('jsbarcode', cardEl);
    this.interactiveEls.push(cardEl);

    return { cardEl, svgEl, timeEl };
  }

  private buildStandardCard(opts: {
    id: ProjectCardId;
    domId: string;
    title: string;
    badge: string;
    badgeClass: string;
    description: string;
    footerLabel: string;
    url: string;
  }): HTMLAnchorElement {
    const descId = `project-desc-${opts.id}`;
    const cardEl = document.createElement('a');
    cardEl.id = opts.domId;
    cardEl.className = 'project-card';
    cardEl.href = opts.url;
    cardEl.target = '_blank';
    cardEl.rel = 'noopener noreferrer';
    cardEl.dataset.projectCard = opts.id;
    cardEl.setAttribute('aria-label', `${opts.title} — Open GitHub repository in new tab`);
    cardEl.setAttribute('aria-describedby', descId);

    const header = this.createCardHeader(opts.title, opts.badge, opts.badgeClass);

    const desc = document.createElement('p');
    desc.id = descId;
    desc.className = 'project-card-desc';
    desc.textContent = opts.description;

    const footer = document.createElement('div');
    footer.className = 'project-card-footer';
    footer.textContent = `${opts.footerLabel} `;
    const footerArrow = document.createElement('span');
    footerArrow.className = 'project-card-footer-arrow';
    footerArrow.setAttribute('aria-hidden', 'true');
    footerArrow.textContent = '↗';
    footer.appendChild(footerArrow);

    cardEl.append(header, desc, footer);

    this.registerExternalLinkHandlers(cardEl, opts.url);
    this.cardById.set(opts.id, cardEl);
    this.interactiveEls.push(cardEl);

    return cardEl;
  }

  private buildHomeAssistantCard(): HTMLDivElement {
    const cardEl = document.createElement('div');
    cardEl.id = 'project-card-home-assistant';
    cardEl.className = 'project-card project-card--home-assistant';
    cardEl.setAttribute('role', 'link');
    cardEl.tabIndex = -1;
    cardEl.dataset.projectCard = 'home-assistant';
    cardEl.setAttribute(
      'aria-label',
      'Home Assistant — Open SVT Play integration on GitHub in new tab'
    );
    cardEl.setAttribute('aria-describedby', 'project-desc-home-assistant');

    // Register card before its inline child links so interactiveEls matches DOM Tab order
    this.cardById.set('home-assistant', cardEl);
    this.interactiveEls.push(cardEl);

    const header = this.createCardHeader(
      'Home Assistant',
      'PYTHON · HA',
      'project-badge--lavender'
    );

    const desc = document.createElement('p');
    desc.id = 'project-desc-home-assistant';
    desc.className = 'project-card-desc';
    desc.textContent =
      'Custom media player integrations for streaming Swedish TV directly in Home Assistant.';

    const pillRow = document.createElement('div');
    pillRow.className = 'project-pill-row';

    const svtPill = this.buildInlineProjectPill(
      'SVT Play',
      'svt-play',
      PROJECT_URLS['home-assistant-svt']
    );
    const tv4Pill = this.buildInlineProjectPill(
      'TV4 Play',
      'tv4-play',
      PROJECT_URLS['home-assistant-tv4']
    );

    pillRow.append(svtPill, tv4Pill);
    cardEl.append(header, desc, pillRow);

    const onCardClick = (e: MouseEvent) => {
      e.stopPropagation();
      this.onCardClick?.();
      this.openExternalUrl(PROJECT_URLS['home-assistant-svt']);
    };
    const onCardKeyDown = (e: KeyboardEvent) => {
      if (e.target !== cardEl) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        this.onCardClick?.();
        this.openExternalUrl(PROJECT_URLS['home-assistant-svt']);
      }
    };
    const onCardEnter = () => {
      this.onCardHover?.();
    };

    cardEl.addEventListener('click', onCardClick);
    cardEl.addEventListener('keydown', onCardKeyDown);
    cardEl.addEventListener('pointerenter', onCardEnter);
    this.cleanupListeners.push(() => {
      cardEl.removeEventListener('click', onCardClick);
      cardEl.removeEventListener('keydown', onCardKeyDown);
      cardEl.removeEventListener('pointerenter', onCardEnter);
    });

    return cardEl;
  }

  private buildInlineProjectPill(
    label: string,
    linkKey: 'svt-play' | 'tv4-play',
    url: string
  ): HTMLAnchorElement {
    const pill = document.createElement('a');
    pill.className = 'project-inline-link';
    pill.href = url;
    pill.target = '_blank';
    pill.rel = 'noopener noreferrer';
    pill.dataset.projectLink = linkKey;
    pill.setAttribute(
      'aria-label',
      `${label} Home Assistant integration on GitHub (opens in new tab)`
    );
    pill.textContent = `${label} `;

    const arrow = document.createElement('span');
    arrow.className = 'project-inline-link-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    pill.appendChild(arrow);

    this.registerExternalLinkHandlers(pill, url);
    this.interactiveEls.push(pill);
    return pill;
  }

  private openExternalUrl(url: string): void {
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      // Ignore popup restrictions
    }
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public getBarcodeClockText(): string {
    return this.barcodeClockText;
  }

  public setDeterministic(enabled: boolean): void {
    if (this.disposed) return;
    this.deterministic = enabled;
    if (enabled) {
      this.deterministicElapsed = 0;
      this.resetPointerOffset();
    }
    this.syncBarcodeClock(true);
    this.updateTransform();
  }

  public resetPointerOffset(): void {
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
  }

  public resetClock(): void {
    if (this.disposed) return;
    this.deterministicElapsed = 0;
    this.resetPointerOffset();
    this.clearFocusedProject();
    this.syncBarcodeClock(true);
    this.updateTransform();
  }

  private clearFocusedProject(): void {
    if (this.focusedProjectId) {
      this.cardById.get(this.focusedProjectId)?.classList.remove('is-focused-project');
      this.focusedProjectId = null;
    }
    this.focusTimerSeconds = 0;
  }

  private applyFocusedProject(projectId: ProjectCardId): void {
    this.clearFocusedProject();
    const card = this.cardById.get(projectId);
    if (!card) return;
    card.classList.add('is-focused-project');
    this.focusedProjectId = projectId;
    this.focusTimerSeconds = 1.2;
  }

  private focusElement(el: HTMLElement): void {
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  public setVisible(
    nextVisible: boolean,
    immediate = false,
    focusProjectId?: ProjectCardId
  ): void {
    if (this.disposed) return;
    const wasVisible = this.visible;
    this.visible = nextVisible;

    if (nextVisible) {
      this.closeDelaySeconds = 0;
      if (!wasVisible && this.deterministic) {
        this.deterministicElapsed = 0;
      }
      this.syncBarcodeClock(true);
      if (focusProjectId) {
        this.applyFocusedProject(focusProjectId);
        this.pendingInitialFocusCardId = focusProjectId;
      } else if (!wasVisible) {
        this.clearFocusedProject();
        this.pendingInitialFocusCardId = null;
      }
      if (!wasVisible && this.layoutMode === 'mobile') {
        this.mobileLayerEl.scrollTop = 0;
      }
    } else {
      this.closeDelaySeconds =
        wasVisible && !immediate && !prefersReducedMotion()
          ? CLOSE_HOLD_SECONDS
          : 0;
      this.clearFocusedProject();
      this.pendingInitialFocusCardId = null;
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLElement &&
        (this.desktopLayerEl.contains(activeEl) || this.mobileLayerEl.contains(activeEl))
      ) {
        activeEl.blur();
      }
    }

    if (immediate || prefersReducedMotion()) {
      this.closeDelaySeconds = 0;
      this.revealProgress = nextVisible ? 1 : 0;
      if (!nextVisible) {
        this.resetPointerOffset();
      }
    }

    this.syncVisibilityDom();
    this.updateTransform();

    if (nextVisible && (!wasVisible || focusProjectId)) {
      this.focusElement(this.desktopLayerEl);
    }
  }

  private syncBarcodeClock(force = false): void {
    const nextText = this.deterministic
      ? formatDeterministicClockTime(this.deterministicElapsed)
      : formatWallClockTime(new Date());
    if (!force && nextText === this.barcodeClockText) return;
    this.barcodeClockText = nextText;
    this.barcodeTimeEl.textContent = nextText;
    populateCode128SvgElement(this.barcodeSvgEl, nextText, {
      height: 44,
      barColor: '#0D0618',
      ariaLabel: `JsBarcode live clock ${nextText}`,
    });
  }

  private getMobileWorldPerPx(): number {
    const dist = this.anchorPos.distanceTo(this.cameraPos);
    const visibleWorldHeight =
      2 * dist * Math.tan(THREE.MathUtils.degToRad(PROJECTS_VIEW_PRESET.fov * 0.5));
    return visibleWorldHeight / Math.max(1, this.viewportHeight);
  }

  private applyMobileCss3dMetrics(): void {
    const worldPerPx = this.getMobileWorldPerPx();
    const mobileHeightPx = Math.max(1, this.viewportHeight - MOBILE_TOP_INSET_PX);
    this.mobileLayerEl.style.width = `${this.viewportWidth}px`;
    this.mobileLayerEl.style.height = `${mobileHeightPx}px`;
    this.mobileCssObject.scale.setScalar(worldPerPx);
  }

  private applyLayout(viewportWidth: number, viewportHeight: number, forceMount = false): void {
    this.viewportWidth = Math.max(1, viewportWidth);
    this.viewportHeight = Math.max(1, viewportHeight);
    const aspect = this.viewportWidth / this.viewportHeight;
    const nextMode: 'desktop' | 'mobile' = aspect < 0.85 ? 'mobile' : 'desktop';

    if (nextMode === 'mobile') {
      this.applyMobileCss3dMetrics();
    }

    if (!forceMount && nextMode === this.layoutMode) {
      if (nextMode === 'mobile') {
        this.updateTransform();
      }
      return;
    }
    this.layoutMode = nextMode;

    if (nextMode === 'desktop') {
      for (const item of this.items) {
        item.contentEl.style.width = `${item.spec.widthPx}px`;
        item.contentEl.style.height = `${item.spec.heightPx}px`;
        item.cssObject.scale.setScalar(DESKTOP_CSS3D_SCALE);
        if (item.contentEl.parentElement !== item.slotEl) {
          item.slotEl.appendChild(item.contentEl);
        }
      }
    } else {
      for (const item of this.items) {
        item.contentEl.style.width = '';
        item.contentEl.style.height = '';
        if (item.contentEl.parentElement !== this.mobileStackEl) {
          this.mobileStackEl.appendChild(item.contentEl);
        }
      }
      this.mobileLayerEl.scrollTop = 0;
    }

    this.syncVisibilityDom();
    this.updateTransform();
  }

  private syncVisibilityDom(): void {
    const active = this.visible || this.revealProgress > 0.01;
    const isDesktop = this.layoutMode === 'desktop';
    const desktopActive = isDesktop && active;
    const mobileActive = !isDesktop && active;

    this.desktopLayerEl.style.display = '';
    this.desktopLayerEl.style.pointerEvents = this.visible ? 'auto' : 'none';
    this.desktopLayerEl.setAttribute('aria-hidden', String(!this.visible));

    this.mobileCssObject.visible = mobileActive;
    this.mobileLayerEl.hidden = !mobileActive;
    this.mobileLayerEl.style.display = mobileActive ? '' : 'none';
    this.mobileLayerEl.style.visibility = mobileActive ? 'visible' : 'hidden';
    this.mobileLayerEl.style.pointerEvents = !isDesktop && this.visible ? 'auto' : 'none';
    this.mobileLayerEl.style.opacity = mobileActive ? this.revealProgress.toFixed(3) : '0';
    this.mobileLayerEl.setAttribute('aria-hidden', String(!(!isDesktop && this.visible)));

    for (const item of this.items) {
      item.cssObject.visible = desktopActive;
      item.slotEl.style.display = desktopActive ? '' : 'none';
      item.slotEl.style.visibility = desktopActive ? 'visible' : 'hidden';
      item.slotEl.style.pointerEvents = isDesktop && this.visible ? 'auto' : 'none';
      item.slotEl.style.opacity = desktopActive ? this.revealProgress.toFixed(3) : '0';
      item.slotEl.setAttribute('aria-hidden', String(!(isDesktop && this.visible)));

      item.contentEl.style.pointerEvents = this.visible ? 'auto' : 'none';
    }

    for (const el of this.interactiveEls) {
      if (this.visible) {
        el.tabIndex = 0;
        el.removeAttribute('aria-hidden');
      } else {
        el.tabIndex = -1;
        el.setAttribute('aria-hidden', 'true');
      }
    }
  }

  public setSize(width: number, height: number): void {
    if (this.disposed) return;
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.css3dRenderer.setSize(this.viewportWidth, this.viewportHeight);
    this.applyLayout(this.viewportWidth, this.viewportHeight);
  }

  public update(dtSeconds: number, elapsedSeconds: number): void {
    if (this.disposed) return;
    this.elapsedSeconds = elapsedSeconds;

    if (this.deterministic && this.visible && dtSeconds > 0) {
      this.deterministicElapsed += dtSeconds;
    }

    if (this.visible) {
      this.syncBarcodeClock(false);
    }

    if (this.focusedProjectId && dtSeconds > 0) {
      this.focusTimerSeconds -= dtSeconds;
      if (this.focusTimerSeconds <= 0) {
        this.clearFocusedProject();
      }
    }

    const target = this.visible ? 1 : 0;
    if (prefersReducedMotion()) {
      this.closeDelaySeconds = 0;
      this.revealProgress = target;
      this.pointerX = 0;
      this.pointerY = 0;
    } else if (dtSeconds > 0) {
      const pointerGoalX = this.visible ? this.targetPointerX : 0;
      const pointerGoalY = this.visible ? this.targetPointerY : 0;
      const alpha = 1 - Math.exp(-dtSeconds * POINTER_DAMP_SPEED);
      this.pointerX += (pointerGoalX - this.pointerX) * alpha;
      this.pointerY += (pointerGoalY - this.pointerY) * alpha;

      if (this.visible) {
        this.closeDelaySeconds = 0;
        if (this.revealProgress < 1) {
          this.revealProgress = Math.min(1, this.revealProgress + dtSeconds * OPEN_REVEAL_SPEED);
        }
      } else if (this.revealProgress > 0) {
        let fadeDt = dtSeconds;
        if (this.closeDelaySeconds > 0) {
          const consumed = Math.min(this.closeDelaySeconds, fadeDt);
          this.closeDelaySeconds -= consumed;
          fadeDt -= consumed;
        }
        if (fadeDt > 0) {
          this.revealProgress = Math.max(0, this.revealProgress - fadeDt * CLOSE_REVEAL_SPEED);
        }
      }
    }

    this.syncVisibilityDom();
    this.updateTransform();
  }

  private updateTransform(): void {
    const reduced = prefersReducedMotion();
    const loopOmega = (2 * Math.PI) / 3.0;

    if (this.layoutMode === 'mobile') {
      const worldPerPx = this.getMobileWorldPerPx();
      const topInsetShiftM = -(MOBILE_TOP_INSET_PX * 0.5) * worldPerPx;
      const bobY = reduced ? 0 : Math.sin(this.elapsedSeconds * loopOmega) * MOBILE_BOB_AMP;

      this.mobileCssObject.position
        .copy(this.anchorPos)
        .addScaledVector(this.upVec, topInsetShiftM + bobY);

      const yawDeg =
        MOBILE_BASE_YAW_DEG +
        (reduced ? 0 : Math.sin(this.elapsedSeconds * loopOmega * 0.5) * 0.2);
      const pitchDeg =
        MOBILE_BASE_PITCH_DEG +
        (reduced ? 0 : Math.cos(this.elapsedSeconds * loopOmega * 0.5) * 0.15);
      const rollDeg =
        MOBILE_BASE_ROLL_DEG +
        (reduced ? 0 : Math.sin(this.elapsedSeconds * loopOmega) * 0.1);

      this.tiltEuler.set(
        THREE.MathUtils.degToRad(pitchDeg),
        THREE.MathUtils.degToRad(yawDeg),
        THREE.MathUtils.degToRad(rollDeg),
        'YXZ'
      );
      this.tiltQuat.setFromEuler(this.tiltEuler);
      this.mobileCssObject.quaternion.copy(this.baseQuat).multiply(this.tiltQuat);
      return;
    }

    const riseOffset = 0;

    for (const item of this.items) {
      const { spec, cssObject, basePos } = item;
      const bobY = reduced
        ? 0
        : Math.sin(this.elapsedSeconds * loopOmega + spec.bobPhase) * spec.bobAmp;

      const depthFactor = spec.isCard ? 1.0 + spec.offset[2] * 8.0 : 0.75;
      const parallaxX = reduced ? 0 : -this.pointerX * POINTER_SHIFT_X_M * depthFactor;
      const parallaxY = reduced ? 0 : this.pointerY * POINTER_SHIFT_Y_M * depthFactor;

      cssObject.position
        .copy(basePos)
        .addScaledVector(this.rightVec, parallaxX)
        .addScaledVector(this.upVec, bobY + riseOffset + parallaxY);

      const dynamicSway = !reduced && spec.isCard;
      const pointerTiltScale = reduced ? 0 : spec.isCard ? 1.0 : 0.5;
      const yawDeg =
        spec.tiltDeg[0] +
        (dynamicSway
          ? Math.sin(this.elapsedSeconds * loopOmega * 0.5 + spec.bobPhase) * 0.18
          : 0) +
        this.pointerX * POINTER_YAW_DEG * pointerTiltScale;
      const pitchDeg =
        spec.tiltDeg[1] +
        (dynamicSway
          ? Math.cos(this.elapsedSeconds * loopOmega * 0.5 + spec.bobPhase) * 0.14
          : 0) +
        this.pointerY * POINTER_PITCH_DEG * pointerTiltScale;
      const rollDeg =
        spec.tiltDeg[2] +
        (dynamicSway
          ? Math.sin(this.elapsedSeconds * loopOmega + spec.bobPhase) * 0.1
          : 0);

      this.tiltEuler.set(
        THREE.MathUtils.degToRad(pitchDeg),
        THREE.MathUtils.degToRad(yawDeg),
        THREE.MathUtils.degToRad(rollDeg),
        'YXZ'
      );
      this.tiltQuat.setFromEuler(this.tiltEuler);
      cssObject.quaternion.copy(this.baseQuat).multiply(this.tiltQuat);
    }
  }

  public render(camera: THREE.Camera): void {
    if (this.disposed) return;
    if (!this.visible && this.revealProgress <= 0.01) return;
    this.css3dRenderer.render(this.cssScene, camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanupListeners) {
      cleanup();
    }
    this.cleanupListeners.length = 0;
    this.interactiveEls.length = 0;
    this.cardById.clear();
    if (this.desktopLayerEl.parentElement) {
      this.desktopLayerEl.parentElement.removeChild(this.desktopLayerEl);
    }
    if (this.mobileLayerEl.parentElement) {
      this.mobileLayerEl.parentElement.removeChild(this.mobileLayerEl);
    }
  }
}
