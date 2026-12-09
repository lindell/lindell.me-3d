/**
 * Pure TypeScript ISO/IEC 15417 Code 128B barcode encoder and SVG builder.
 * Zero external dependencies.
 */

export interface Code128EncodingResult {
  /** Binary module string ('1' = bar, '0' = space), including 10-module left/right quiet zones. */
  modules: string;
  /** Total module width including quiet zones, start, data, checksum, and stop symbols. */
  totalModules: number;
  /** Weighted modulo-103 checksum value (0..102). */
  checksum: number;
  /** Sequence of Code 128 symbol values: [104, ...dataValues, checksum, 106]. */
  values: number[];
}

export interface Code128SvgOptions {
  /** Height in SVG user units / viewBox coordinates (default: 44). */
  height?: number;
  /** Fill color for barcode bars (default: '#0D0618'). */
  barColor?: string;
  /** Accessible label placed on the <svg> element. */
  ariaLabel?: string;
}

export const CODE128_QUIET_ZONE_MODULES = 10;
export const CODE128_START_B = 104;
export const CODE128_STOP = 106;

/**
 * Complete ISO/IEC 15417 Code 128 bar/space width table for symbol values 0..106.
 * Indices 0..105 encode 6 elements (bar, space, bar, space, bar, space; sum = 11).
 * Index 106 (Stop) encodes 7 elements ('2331112'; sum = 13).
 */
export const CODE128_PATTERNS: readonly string[] = [
  '212222', // 00: SP
  '222122', // 01: !
  '222221', // 02: "
  '121223', // 03: #
  '121322', // 04: $
  '131222', // 05: %
  '122213', // 06: &
  '122312', // 07: '
  '132212', // 08: (
  '221213', // 09: )
  '221312', // 10: *
  '231212', // 11: +
  '112232', // 12: ,
  '122132', // 13: -
  '122231', // 14: .
  '113222', // 15: /
  '123122', // 16: 0
  '123221', // 17: 1
  '223211', // 18: 2
  '221132', // 19: 3
  '221231', // 20: 4
  '213212', // 21: 5
  '223112', // 22: 6
  '312131', // 23: 7
  '311222', // 24: 8
  '321122', // 25: 9
  '321221', // 26: :
  '312212', // 27: ;
  '322112', // 28: <
  '322211', // 29: =
  '212123', // 30: >
  '212321', // 31: ?
  '232121', // 32: @
  '111323', // 33: A
  '131123', // 34: B
  '131321', // 35: C
  '112313', // 36: D
  '132113', // 37: E
  '132311', // 38: F
  '211313', // 39: G
  '231113', // 40: H
  '231311', // 41: I
  '112133', // 42: J
  '112331', // 43: K
  '132131', // 44: L
  '113123', // 45: M
  '113321', // 46: N
  '133121', // 47: O
  '313121', // 48: P
  '211331', // 49: Q
  '231131', // 50: R
  '213113', // 51: S
  '213311', // 52: T
  '213131', // 53: U
  '311123', // 54: V
  '311321', // 55: W
  '331121', // 56: X
  '312113', // 57: Y
  '312311', // 58: Z
  '332111', // 59: [
  '314111', // 60: \
  '221411', // 61: ]
  '431111', // 62: ^
  '111224', // 63: _
  '111422', // 64: `
  '121124', // 65: a
  '121421', // 66: b
  '141122', // 67: c
  '141221', // 68: d
  '112214', // 69: e
  '112412', // 70: f
  '122114', // 71: g
  '122411', // 72: h
  '142112', // 73: i
  '142211', // 74: j
  '241211', // 75: k
  '221114', // 76: l
  '413111', // 77: m
  '241112', // 78: n
  '134111', // 79: o
  '111242', // 80: p
  '121142', // 81: q
  '121241', // 82: r
  '114212', // 83: s
  '124112', // 84: t
  '124211', // 85: u
  '411212', // 86: v
  '421112', // 87: w
  '421211', // 88: x
  '212141', // 89: y
  '214121', // 90: z
  '412121', // 91: {
  '111143', // 92: |
  '111341', // 93: }
  '131141', // 94: ~
  '114113', // 95: DEL / FNC3
  '114311', // 96: FNC2
  '411113', // 97: SHIFT
  '411311', // 98: CODE C
  '113141', // 99: CODE B / FNC4
  '114131', // 100: FNC4 / CODE A
  '311141', // 101: CODE A
  '411131', // 102: FNC1
  '211412', // 103: START A
  '211214', // 104: START B
  '211232', // 105: START C
  '2331112', // 106: STOP (13 modules)
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function patternToModules(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const width = Number(pattern[i]);
    const bit = i % 2 === 0 ? '1' : '0';
    out += bit.repeat(width);
  }
  return out;
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Encodes an ASCII (32..126) string using ISO/IEC 15417 Code 128B.
 */
export function encodeCode128B(text: string): Code128EncodingResult {
  const dataValues: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new RangeError(`Code 128B supports ASCII 32..126; received char code ${code}`);
    }
    dataValues.push(code - 32);
  }

  let weightedSum = CODE128_START_B;
  for (let i = 0; i < dataValues.length; i++) {
    weightedSum += (i + 1) * dataValues[i];
  }
  const checksum = weightedSum % 103;
  const values = [CODE128_START_B, ...dataValues, checksum, CODE128_STOP];

  const quiet = '0'.repeat(CODE128_QUIET_ZONE_MODULES);
  const body = values.map((v) => patternToModules(CODE128_PATTERNS[v])).join('');
  const modules = `${quiet}${body}${quiet}`;

  return {
    modules,
    totalModules: modules.length,
    checksum,
    values,
  };
}

/**
 * Computes merged contiguous bar runs `{ x, width }` from a binary module string.
 */
export function extractBarRuns(modules: string): Array<{ x: number; width: number }> {
  const runs: Array<{ x: number; width: number }> = [];
  let runStart = -1;
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] === '1') {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      runs.push({ x: runStart, width: i - runStart });
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    runs.push({ x: runStart, width: modules.length - runStart });
  }
  return runs;
}

/**
 * Renders a Code 128B SVG markup string for the given text.
 */
export function renderCode128Svg(text: string, options: Code128SvgOptions = {}): string {
  const height = options.height ?? 44;
  const barColor = options.barColor ?? '#0D0618';
  const ariaLabel = options.ariaLabel ?? `Code 128 barcode for ${text}`;
  const encoded = encodeCode128B(text);
  const runs = extractBarRuns(encoded.modules);

  const rects = runs
    .map(
      (r) =>
        `<rect x="${r.x}" y="0" width="${r.width}" height="${height}" fill="${escapeXmlAttr(barColor)}" />`
    )
    .join('');

  return (
    `<svg xmlns="${SVG_NS}" viewBox="0 0 ${encoded.totalModules} ${height}" ` +
    `preserveAspectRatio="none" shape-rendering="crispEdges" role="img" ` +
    `aria-label="${escapeXmlAttr(ariaLabel)}">${rects}</svg>`
  );
}

/**
 * Safely populates an existing `<svg>` element with Code 128B `<rect>` bars using DOM APIs
 * (no `innerHTML`), returning the encoding result.
 */
export function populateCode128SvgElement(
  svg: SVGSVGElement,
  text: string,
  options: Code128SvgOptions = {}
): Code128EncodingResult {
  const height = options.height ?? 44;
  const barColor = options.barColor ?? '#0D0618';
  const ariaLabel = options.ariaLabel ?? `Code 128 barcode for ${text}`;
  const encoded = encodeCode128B(text);
  const runs = extractBarRuns(encoded.modules);

  svg.setAttribute('viewBox', `0 0 ${encoded.totalModules} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', ariaLabel);

  const fragment = document.createDocumentFragment();
  for (const run of runs) {
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(run.x));
    rect.setAttribute('y', '0');
    rect.setAttribute('width', String(run.width));
    rect.setAttribute('height', String(height));
    rect.setAttribute('fill', barColor);
    fragment.appendChild(rect);
  }
  svg.replaceChildren(fragment);

  return encoded;
}
