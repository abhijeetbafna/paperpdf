import {
  PDFArray,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  decodePDFRawStream,
} from 'pdf-lib';

export interface PurgeTargetBox {
  pdfX: number;
  pdfY: number;
  width: number;
  height: number;
  originalText: string;
  pdfEndX?: number;
  pdfEndY?: number;
}

export interface PurgeResult {
  purgedCount: number;
  fallbackNeeded: boolean;
  unmatchedIndices?: number[];
}

type Matrix6 = [number, number, number, number, number, number];

function mulMatrix(m1: readonly number[], m2: readonly number[]): Matrix6 {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMatrix(m: readonly number[], x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// Compact ASCII 32..126 widths (1/1000 em) for standard un-embedded Type1 fonts
const HELVETICA_WIDTHS: Record<number, number> = {
  32: 278, 33: 278, 34: 355, 35: 556, 36: 556, 37: 889, 38: 667, 39: 191,
  40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278,
  48: 556, 49: 556, 50: 556, 51: 556, 52: 556, 53: 556, 54: 556, 55: 556,
  56: 556, 57: 556, 58: 278, 59: 278, 60: 584, 61: 584, 62: 584, 63: 556,
  64: 1015, 65: 667, 66: 667, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
  72: 722, 73: 278, 74: 500, 75: 667, 76: 556, 77: 833, 78: 722, 79: 778,
  80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944,
  88: 667, 89: 667, 90: 611, 91: 278, 92: 278, 93: 278, 94: 469, 95: 556,
  96: 333, 97: 556, 98: 556, 99: 500, 100: 556, 101: 556, 102: 278, 103: 556,
  104: 556, 105: 222, 106: 222, 107: 500, 108: 222, 109: 833, 110: 556, 111: 556,
  112: 556, 113: 556, 114: 333, 115: 500, 116: 278, 117: 556, 118: 500, 119: 722,
  120: 500, 121: 500, 122: 500, 123: 334, 124: 260, 125: 334, 126: 584,
};

const TIMES_WIDTHS: Record<number, number> = {
  32: 250, 33: 333, 34: 408, 35: 500, 36: 500, 37: 833, 38: 778, 39: 180,
  40: 333, 41: 333, 42: 500, 43: 564, 44: 250, 45: 333, 46: 250, 47: 278,
  48: 500, 49: 500, 50: 500, 51: 500, 52: 500, 53: 500, 54: 500, 55: 500,
  56: 500, 57: 500, 58: 278, 59: 278, 60: 564, 61: 564, 62: 564, 63: 444,
  64: 921, 65: 722, 66: 667, 67: 667, 68: 722, 69: 611, 70: 556, 71: 722,
  72: 722, 73: 333, 74: 389, 75: 722, 76: 611, 77: 889, 78: 722, 79: 722,
  80: 556, 81: 722, 82: 667, 83: 556, 84: 611, 85: 722, 86: 722, 87: 944,
  88: 722, 89: 722, 90: 611, 91: 333, 92: 278, 93: 333, 94: 469, 95: 500,
  96: 333, 97: 444, 98: 500, 99: 444, 100: 500, 101: 444, 102: 333, 103: 500,
  104: 500, 105: 278, 106: 278, 107: 500, 108: 278, 109: 778, 110: 500, 111: 500,
  112: 500, 113: 500, 114: 333, 115: 389, 116: 278, 117: 500, 118: 500, 119: 722,
  120: 500, 121: 500, 122: 444, 123: 480, 124: 200, 125: 480, 126: 541,
};

interface FontMetrics {
  isTwoByte: boolean;
  defaultWidth: number;
  widths: Map<number, number>;
}

function buildFontMetrics(pdfDoc: PDFDocument, fontObj: unknown): FontMetrics {
  const ctx = pdfDoc.context;
  const fontDict = fontObj instanceof PDFRef ? ctx.lookupMaybe(fontObj, PDFDict) : fontObj instanceof PDFDict ? fontObj : undefined;
  if (!fontDict) {
    return { isTwoByte: false, defaultWidth: 500, widths: new Map() };
  }

  const subtype = fontDict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText();
  const baseFont = fontDict.lookupMaybe(PDFName.of('BaseFont'), PDFName)?.decodeText()?.toLowerCase() ?? '';
  const widths = new Map<number, number>();

  if (subtype === 'Type0') {
    let defaultWidth = 1000;
    const descendants = fontDict.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray);
    if (descendants && descendants.size() > 0) {
      const cidDict = ctx.lookupMaybe(descendants.get(0), PDFDict);
      if (cidDict) {
        const dwNum = cidDict.lookupMaybe(PDFName.of('DW'), PDFNumber);
        if (dwNum) defaultWidth = dwNum.asNumber();

        const wArr = cidDict.lookupMaybe(PDFName.of('W'), PDFArray);
        if (wArr) {
          let idx = 0;
          while (idx < wArr.size()) {
            const firstObj = ctx.lookup(wArr.get(idx));
            if (!(firstObj instanceof PDFNumber)) {
              idx++;
              continue;
            }
            const cStart = firstObj.asNumber();
            const secondObj = ctx.lookup(wArr.get(idx + 1));
            if (secondObj instanceof PDFArray) {
              for (let k = 0; k < secondObj.size(); k++) {
                const wNum = ctx.lookupMaybe(secondObj.get(k), PDFNumber);
                if (wNum) widths.set(cStart + k, wNum.asNumber());
              }
              idx += 2;
            } else if (secondObj instanceof PDFNumber) {
              const cEnd = secondObj.asNumber();
              const wNum = ctx.lookupMaybe(wArr.get(idx + 2), PDFNumber);
              if (wNum) {
                const w = wNum.asNumber();
                for (let c = cStart; c <= cEnd; c++) {
                  widths.set(c, w);
                }
              }
              idx += 3;
            } else {
              idx++;
            }
          }
        }
      }
    }
    const encodingName = fontDict.lookupMaybe(PDFName.of('Encoding'), PDFName)?.decodeText() ?? '';
    const isTwoByte = encodingName.includes('Identity-H') || encodingName.includes('Identity-V') || widths.size > 0;
    return { isTwoByte, defaultWidth, widths };
  }

  // Simple font (/Type1, /TrueType, /Type3)
  const firstChar = fontDict.lookupMaybe(PDFName.of('FirstChar'), PDFNumber)?.asNumber() ?? 0;
  const widthsArr = fontDict.lookupMaybe(PDFName.of('Widths'), PDFArray);
  if (widthsArr) {
    for (let i = 0; i < widthsArr.size(); i++) {
      const n = ctx.lookupMaybe(widthsArr.get(i), PDFNumber);
      if (n) widths.set(firstChar + i, n.asNumber());
    }
    return { isTwoByte: false, defaultWidth: 500, widths };
  }

  if (baseFont.includes('courier')) {
    return { isTwoByte: false, defaultWidth: 600, widths };
  }
  if (baseFont.includes('times')) {
    for (const [cp, w] of Object.entries(TIMES_WIDTHS)) {
      widths.set(Number(cp), w);
    }
    return { isTwoByte: false, defaultWidth: 500, widths };
  }

  for (const [cp, w] of Object.entries(HELVETICA_WIDTHS)) {
    widths.set(Number(cp), w);
  }
  return { isTwoByte: false, defaultWidth: 556, widths };
}

function getFontTableFromResources(pdfDoc: PDFDocument, resources: PDFDict | undefined): Map<string, FontMetrics> {
  const map = new Map<string, FontMetrics>();
  if (!resources) return map;
  const fontDict = resources.lookupMaybe(PDFName.of('Font'), PDFDict);
  if (!fontDict) return map;

  for (const [key, val] of fontDict.entries()) {
    map.set(key.decodeText(), buildFontMetrics(pdfDoc, val));
  }
  return map;
}

// =========================================================================
// Binary-Safe PDF Content Stream Tokenizer
// =========================================================================

type Token =
  | { kind: 'number'; start: number; end: number; value: number }
  | { kind: 'name'; start: number; end: number; value: string }
  | { kind: 'literalString'; start: number; end: number; decoded: Uint8Array }
  | { kind: 'hexString'; start: number; end: number; decoded: Uint8Array }
  | { kind: 'array'; start: number; end: number; items: Token[] }
  | { kind: 'dict'; start: number; end: number }
  | { kind: 'operator'; start: number; end: number; value: string }
  | { kind: 'inlineImage'; start: number; end: number };

function isWhitespace(b: number): boolean {
  return b === 0x00 || b === 0x09 || b === 0x0a || b === 0x0c || b === 0x0d || b === 0x20;
}

function isDelimiter(b: number): boolean {
  return (
    b === 0x28 || // (
    b === 0x29 || // )
    b === 0x3c || // <
    b === 0x3e || // >
    b === 0x5b || // [
    b === 0x5d || // ]
    b === 0x7b || // {
    b === 0x7d || // }
    b === 0x2f || // /
    b === 0x25    // %
  );
}

function bytesToAscii(bytes: Uint8Array, start: number, end: number): string {
  let s = '';
  for (let i = start; i < end; i++) {
    s += String.fromCharCode(bytes[i]);
  }
  return s;
}

function parseLiteralString(bytes: Uint8Array, start: number): { token: Token; nextPos: number } {
  let i = start + 1; // skip '('
  let depth = 1;
  const decoded: number[] = [];

  while (i < bytes.length && depth > 0) {
    const b = bytes[i];
    if (b === 0x5c) {
      // Backslash escape
      i++;
      if (i >= bytes.length) break;
      const esc = bytes[i];
      if (esc === 0x6e) { // \n
        decoded.push(0x0a);
        i++;
      } else if (esc === 0x72) { // \r
        decoded.push(0x0d);
        i++;
      } else if (esc === 0x74) { // \t
        decoded.push(0x09);
        i++;
      } else if (esc === 0x62) { // \b
        decoded.push(0x08);
        i++;
      } else if (esc === 0x66) { // \f
        decoded.push(0x0c);
        i++;
      } else if (esc === 0x0d) { // \<CR> or \<CR><LF> line continuation
        i++;
        if (i < bytes.length && bytes[i] === 0x0a) i++;
      } else if (esc === 0x0a) { // \<LF> line continuation
        i++;
      } else if (esc >= 0x30 && esc <= 0x37) {
        // Octal \ddd
        let oct = esc - 0x30;
        let count = 1;
        i++;
        while (count < 3 && i < bytes.length && bytes[i] >= 0x30 && bytes[i] <= 0x37) {
          oct = (oct << 3) + (bytes[i] - 0x30);
          i++;
          count++;
        }
        decoded.push(oct & 0xff);
      } else {
        decoded.push(esc);
        i++;
      }
    } else if (b === 0x28) {
      depth++;
      decoded.push(b);
      i++;
    } else if (b === 0x29) {
      depth--;
      if (depth > 0) decoded.push(b);
      i++;
    } else {
      decoded.push(b);
      i++;
    }
  }

  return {
    token: { kind: 'literalString', start, end: i, decoded: new Uint8Array(decoded) },
    nextPos: i,
  };
}

function parseHexString(bytes: Uint8Array, start: number): { token: Token; nextPos: number } {
  let i = start + 1;
  const nibbles: number[] = [];
  while (i < bytes.length && bytes[i] !== 0x3e) {
    const b = bytes[i];
    if (b >= 0x30 && b <= 0x39) nibbles.push(b - 0x30);
    else if (b >= 0x41 && b <= 0x46) nibbles.push(b - 0x41 + 10);
    else if (b >= 0x61 && b <= 0x66) nibbles.push(b - 0x61 + 10);
    i++;
  }
  if (i < bytes.length && bytes[i] === 0x3e) i++;

  if (nibbles.length % 2 === 1) nibbles.push(0);
  const decoded = new Uint8Array(nibbles.length / 2);
  for (let j = 0; j < decoded.length; j++) {
    decoded[j] = (nibbles[j * 2] << 4) | nibbles[j * 2 + 1];
  }

  return {
    token: { kind: 'hexString', start, end: i, decoded },
    nextPos: i,
  };
}

function skipComment(bytes: Uint8Array, pos: number): number {
  let i = pos + 1;
  while (i < bytes.length && bytes[i] !== 0x0a && bytes[i] !== 0x0d) {
    i++;
  }
  return i;
}

function skipWhitespaceAndComments(bytes: Uint8Array, pos: number): number {
  let i = pos;
  while (i < bytes.length) {
    if (isWhitespace(bytes[i])) {
      i++;
    } else if (bytes[i] === 0x25) {
      i = skipComment(bytes, i);
    } else {
      break;
    }
  }
  return i;
}

function parseDict(bytes: Uint8Array, start: number): { token: Token; nextPos: number } {
  let i = start + 2; // skip '<<'
  while (i < bytes.length) {
    i = skipWhitespaceAndComments(bytes, i);
    if (i >= bytes.length) break;
    if (bytes[i] === 0x3e && bytes[i + 1] === 0x3e) {
      i += 2;
      break;
    }
    const inner = readNextToken(bytes, i, false);
    if (!inner || inner.nextPos <= i) {
      i++;
    } else {
      i = inner.nextPos;
    }
  }
  return {
    token: { kind: 'dict', start, end: i },
    nextPos: i,
  };
}

function parseArray(bytes: Uint8Array, start: number): { token: Token; nextPos: number } {
  let i = start + 1; // skip '['
  const items: Token[] = [];
  while (i < bytes.length) {
    i = skipWhitespaceAndComments(bytes, i);
    if (i >= bytes.length) break;
    if (bytes[i] === 0x5d) {
      i++;
      break;
    }
    const inner = readNextToken(bytes, i, false);
    if (!inner) {
      i++;
      continue;
    }
    items.push(inner.token);
    i = inner.nextPos;
  }
  return {
    token: { kind: 'array', start, end: i, items },
    nextPos: i,
  };
}

function findInlineImageEnd(bytes: Uint8Array, idTokenEnd: number): number {
  // After 'ID', skip single whitespace byte (or CRLF)
  let i = idTokenEnd;
  if (i < bytes.length && bytes[i] === 0x0d) {
    i++;
    if (i < bytes.length && bytes[i] === 0x0a) i++;
  } else if (i < bytes.length && isWhitespace(bytes[i])) {
    i++;
  }

  // Scan for whitespace + 'EI' + (whitespace | delimiter | EOF)
  while (i + 2 < bytes.length) {
    if (isWhitespace(bytes[i]) && bytes[i + 1] === 0x45 && bytes[i + 2] === 0x49) {
      const afterEi = i + 3;
      if (afterEi >= bytes.length || isWhitespace(bytes[afterEi]) || isDelimiter(bytes[afterEi])) {
        // Verify next non-whitespace char looks like plausible PDF operator/operand (not random binary)
        const nextTokPos = skipWhitespaceAndComments(bytes, afterEi);
        if (nextTokPos >= bytes.length) {
          return afterEi;
        }
        const nb = bytes[nextTokPos];
        const looksValid =
          nb === 0x2f || // /
          nb === 0x28 || // (
          nb === 0x5b || // [
          nb === 0x3c || // <
          (nb >= 0x30 && nb <= 0x39) || // 0-9
          nb === 0x2d || nb === 0x2b || nb === 0x2e || // - + .
          (nb >= 0x41 && nb <= 0x5a) || // A-Z (e.g., Q, BT, Do)
          (nb >= 0x61 && nb <= 0x7a); // a-z
        if (looksValid) {
          return afterEi;
        }
      }
    }
    i++;
  }

  return bytes.length;
}

function readNextToken(
  bytes: Uint8Array,
  pos: number,
  allowInlineImage: boolean
): { token: Token; nextPos: number } | null {
  const i = skipWhitespaceAndComments(bytes, pos);
  if (i >= bytes.length) return null;

  const b = bytes[i];

  if (b === 0x28) {
    return parseLiteralString(bytes, i);
  }
  if (b === 0x3c) {
    if (bytes[i + 1] === 0x3c) return parseDict(bytes, i);
    return parseHexString(bytes, i);
  }
  if (b === 0x5b) {
    return parseArray(bytes, i);
  }
  if (b === 0x2f) {
    let end = i + 1;
    while (end < bytes.length && !isWhitespace(bytes[end]) && !isDelimiter(bytes[end])) {
      end++;
    }
    return {
      token: { kind: 'name', start: i, end, value: bytesToAscii(bytes, i + 1, end) },
      nextPos: end,
    };
  }
  if (b === 0x3e || b === 0x5d || b === 0x7b || b === 0x7d) {
    // Unexpected closing delimiter; advance safely
    return {
      token: { kind: 'operator', start: i, end: i + 1, value: String.fromCharCode(b) },
      nextPos: i + 1,
    };
  }

  // Regular word: number or operator
  let end = i;
  while (end < bytes.length && !isWhitespace(bytes[end]) && !isDelimiter(bytes[end])) {
    end++;
  }
  const word = bytesToAscii(bytes, i, end);
  if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
    return {
      token: { kind: 'number', start: i, end, value: parseFloat(word) },
      nextPos: end,
    };
  }

  // Inline image: BI ... ID <binary> EI
  if (allowInlineImage && word === 'BI') {
    let scan = end;
    while (scan < bytes.length) {
      const t = readNextToken(bytes, scan, false);
      if (!t) break;
      scan = t.nextPos;
      if (t.token.kind === 'operator' && t.token.value === 'ID') {
        const eiEnd = findInlineImageEnd(bytes, t.nextPos);
        return {
          token: { kind: 'inlineImage', start: i, end: eiEnd },
          nextPos: eiEnd,
        };
      }
    }
  }

  return {
    token: { kind: 'operator', start: i, end, value: word },
    nextPos: end,
  };
}

function tokenizeContentStream(bytes: Uint8Array): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  while (pos < bytes.length) {
    const res = readNextToken(bytes, pos, true);
    if (!res) break;
    tokens.push(res.token);
    if (res.nextPos <= pos) {
      pos++;
    } else {
      pos = res.nextPos;
    }
  }
  return tokens;
}

// =========================================================================
// Width Calculation & Box Matching
// =========================================================================

function measureStringAdvance(
  decoded: Uint8Array,
  font: FontMetrics | undefined,
  fontSize: number,
  charSpacing: number,
  wordSpacing: number,
  horizScale: number
): { advance: number; thousandths: number } {
  const metrics = font ?? { isTwoByte: false, defaultWidth: 556, widths: new Map<number, number>() };
  const step = metrics.isTwoByte && decoded.length >= 2 && decoded.length % 2 === 0 ? 2 : 1;

  let totalAdvance = 0;
  let totalThousandths = 0;

  for (let i = 0; i < decoded.length; i += step) {
    const code = step === 2 ? (decoded[i] << 8) | decoded[i + 1] : decoded[i];
    const w0 = metrics.widths.get(code) ?? metrics.defaultWidth;
    const isSpace = code === 0x20;
    const glyphUserAdvance = ((w0 / 1000) * fontSize + charSpacing + (isSpace ? wordSpacing : 0)) * horizScale;
    totalAdvance += glyphUserAdvance;

    const glyphThousandths = w0 + (fontSize !== 0 ? ((charSpacing + (isSpace ? wordSpacing : 0)) / fontSize) * 1000 : 0);
    totalThousandths += glyphThousandths;
  }

  return { advance: totalAdvance, thousandths: totalThousandths };
}

function doesRunOverlapTarget(
  startPt: { x: number; y: number },
  endPt: { x: number; y: number },
  fontSizeInUserSpace: number,
  trm: Matrix6,
  targets: PurgeTargetBox[],
  matchedTargetIndices?: Set<number>
): boolean {
  const segMinX = Math.min(startPt.x, endPt.x);
  const segMaxX = Math.max(startPt.x, endPt.x);
  const segMinY = Math.min(startPt.y, endPt.y);
  const segMaxY = Math.max(startPt.y, endPt.y);
  let matchedAny = false;

  for (let idx = 0; idx < targets.length; idx++) {
    const box = targets[idx];
    if (box.originalText === '') {
      // Redaction rectangle [pdfX, pdfX + width] x [pdfY, pdfY + height]
      const boxMinX = box.pdfX - 2;
      const boxMaxX = box.pdfX + box.width + 2;
      const boxMinY = box.pdfY - 2;
      const boxMaxY = box.pdfY + box.height + 2;
      const ascLen = Math.hypot(trm[2], trm[3]);
      const ascX = ascLen > 1e-6 ? trm[2] / ascLen : 0;
      const ascY = ascLen > 1e-6 ? trm[3] / ascLen : 1;
      const ascTop = fontSizeInUserSpace * 0.75;
      const ascBottom = fontSizeInUserSpace * 0.25;
      const q1x = startPt.x + ascX * ascTop;
      const q1y = startPt.y + ascY * ascTop;
      const q2x = startPt.x - ascX * ascBottom;
      const q2y = startPt.y - ascY * ascBottom;
      const q3x = endPt.x + ascX * ascTop;
      const q3y = endPt.y + ascY * ascTop;
      const q4x = endPt.x - ascX * ascBottom;
      const q4y = endPt.y - ascY * ascBottom;
      const quadMinX = Math.min(q1x, q2x, q3x, q4x);
      const quadMaxX = Math.max(q1x, q2x, q3x, q4x);
      const quadMinY = Math.min(q1y, q2y, q3y, q4y);
      const quadMaxY = Math.max(q1y, q2y, q3y, q4y);
      if (quadMaxX >= boxMinX && quadMinX <= boxMaxX && quadMaxY >= boxMinY && quadMinY <= boxMaxY) {
        matchedTargetIndices?.add(idx);
        matchedAny = true;
      }
      continue;
    }

    const endX = box.pdfEndX ?? box.pdfX + box.width;
    const endY = box.pdfEndY ?? box.pdfY;
    const isVerticalLine = Math.abs(endY - box.pdfY) > Math.abs(endX - box.pdfX);

    if (isVerticalLine) {
      const tolX = Math.max(3.5, Math.min(fontSizeInUserSpace, box.height || fontSizeInUserSpace) * 0.42);
      const tolY = 0.75;
      const boxMinX = Math.min(box.pdfX, endX) - tolX;
      const boxMaxX = Math.max(box.pdfX, endX) + tolX;
      const boxMinY = Math.min(box.pdfY, endY) - tolY;
      const boxMaxY = Math.max(box.pdfY, endY) + tolY;
      if (segMaxX >= boxMinX && segMinX <= boxMaxX && segMaxY >= boxMinY && segMinY <= boxMaxY) {
        matchedTargetIndices?.add(idx);
        matchedAny = true;
      }
    } else {
      const tolX = 0.75;
      const tolY = Math.max(3.5, Math.min(fontSizeInUserSpace, box.height || fontSizeInUserSpace) * 0.42);
      const boxMinX = Math.min(box.pdfX, endX) - tolX;
      const boxMaxX = Math.max(box.pdfX, endX) + tolX;
      const boxMinY = Math.min(box.pdfY, endY) - tolY;
      const boxMaxY = Math.max(box.pdfY, endY) + tolY;
      if (segMaxX >= boxMinX && segMinX <= boxMaxX && segMaxY >= boxMinY && segMinY <= boxMaxY) {
        matchedTargetIndices?.add(idx);
        matchedAny = true;
      }
    }
  }

  return matchedAny;
}

// =========================================================================
// Stream Processing & Form XObject Recursion
// =========================================================================

interface TextState {
  inText: boolean;
  tm: Matrix6;
  tlm: Matrix6;
  fontName: string;
  fontSize: number;
  leading: number;
  charSpacing: number;
  wordSpacing: number;
  horizScale: number;
}

function createInitialTextState(): TextState {
  return {
    inText: false,
    tm: [1, 0, 0, 1, 0, 0],
    tlm: [1, 0, 0, 1, 0, 0],
    fontName: '',
    fontSize: 12,
    leading: 0,
    charSpacing: 0,
    wordSpacing: 0,
    horizScale: 1,
  };
}

interface ByteEdit {
  start: number;
  end: number;
  replacement: Uint8Array;
}

function asciiBytes(str: string): Uint8Array {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    arr[i] = str.charCodeAt(i) & 0xff;
  }
  return arr;
}

function applyByteEdits(original: Uint8Array, edits: ByteEdit[]): Uint8Array {
  if (edits.length === 0) return original;
  const sorted = [...edits].sort((a, b) => a.start - b.start);
  const chunks: Uint8Array[] = [];
  let cursor = 0;
  for (const edit of sorted) {
    if (edit.start > cursor) {
      chunks.push(original.subarray(cursor, edit.start));
    }
    if (edit.replacement.length > 0) {
      chunks.push(edit.replacement);
    }
    cursor = Math.max(cursor, edit.end);
  }
  if (cursor < original.length) {
    chunks.push(original.subarray(cursor));
  }

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

interface GraphicsStateSnapshot {
  ctm: Matrix6;
  fontName: string;
  fontSize: number;
  leading: number;
  charSpacing: number;
  wordSpacing: number;
  horizScale: number;
}

interface ResourceUsageCounts {
  xObjRefs: Map<PDFRef, number>;
  resObjects: Map<object, number>;
  xObjDictObjects: Map<object, number>;
}

function countXObjectReferences(pdfDoc: PDFDocument): ResourceUsageCounts {
  const xObjRefs = new Map<PDFRef, number>();
  const resObjects = new Map<object, number>();
  const xObjDictObjects = new Map<object, number>();

  const scanOwnerResources = (
    ownerDict: PDFDict,
    resolvedResources: PDFDict | undefined,
    activeFormStack: Set<PDFRef>
  ) => {
    const rawRes = ownerDict.get(PDFName.of('Resources'));
    const resDict = resolvedResources ?? ownerDict.lookupMaybe(PDFName.of('Resources'), PDFDict);
    if (!resDict) return;

    resObjects.set(resDict, (resObjects.get(resDict) ?? 0) + 1);
    if (rawRes instanceof PDFRef) {
      resObjects.set(rawRes, (resObjects.get(rawRes) ?? 0) + 1);
    }

    const rawXObj = resDict.get(PDFName.of('XObject'));
    const xObjDict = resDict.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (!xObjDict) return;

    xObjDictObjects.set(xObjDict, (xObjDictObjects.get(xObjDict) ?? 0) + 1);
    if (rawXObj instanceof PDFRef) {
      xObjDictObjects.set(rawXObj, (xObjDictObjects.get(rawXObj) ?? 0) + 1);
    }

    for (const [, val] of xObjDict.entries()) {
      if (val instanceof PDFRef) {
        xObjRefs.set(val, (xObjRefs.get(val) ?? 0) + 1);
        if (!activeFormStack.has(val)) {
          const stream = pdfDoc.context.lookupMaybe(val, PDFStream);
          if (stream) {
            activeFormStack.add(val);
            scanOwnerResources(stream.dict, undefined, activeFormStack);
            activeFormStack.delete(val);
          }
        }
      }
    }
  };

  for (const page of pdfDoc.getPages()) {
    scanOwnerResources(page.node, page.node.Resources(), new Set<PDFRef>());
  }
  return { xObjRefs, resObjects, xObjDictObjects };
}

function decodeStreamBytes(stream: PDFStream): Uint8Array | null {
  try {
    if (stream instanceof PDFRawStream) {
      return decodePDFRawStream(stream).decode();
    }
    if (stream instanceof PDFContentStream) {
      return stream.getUnencodedContents();
    }
    return stream.getContents();
  } catch {
    return null;
  }
}

function getPageStreamBytes(pdfDoc: PDFDocument, pageIndex: number): Uint8Array | null {
  const page = pdfDoc.getPages()[pageIndex];
  if (!page) return null;
  const contents = page.node.Contents();
  if (!contents) return null;

  if (contents instanceof PDFStream) {
    return decodeStreamBytes(contents);
  }
  if (contents instanceof PDFArray) {
    const parts: Uint8Array[] = [];
    for (let i = 0; i < contents.size(); i++) {
      const stream = pdfDoc.context.lookupMaybe(contents.get(i), PDFStream);
      if (!stream) continue;
      const decoded = decodeStreamBytes(stream);
      if (!decoded) return null;
      parts.push(decoded);
    }
    const sep = asciiBytes('\n');
    const total = parts.reduce((s, p) => s + p.length + 1, 0);
    const joined = new Uint8Array(total);
    let off = 0;
    for (const part of parts) {
      joined.set(part, off);
      off += part.length;
      joined.set(sep, off);
      off += 1;
    }
    return joined;
  }
  return null;
}

function buildAdvanceReplacement(advance: number, textState: TextState): string {
  if (textState.fontSize !== 0 && textState.horizScale !== 0) {
    const thousandths = (advance * 1000) / (textState.fontSize * textState.horizScale);
    return `[${round3(-thousandths)}] TJ`;
  }
  return `${round3(advance)} 0 Td`;
}

function processStreamBytes(
  pdfDoc: PDFDocument,
  bytes: Uint8Array,
  initialCtm: Matrix6,
  ownerDict: PDFDict,
  resources: PDFDict | undefined,
  fallbackResources: PDFDict | undefined,
  inheritedSharedContainer: boolean,
  targets: PurgeTargetBox[],
  usage: ResourceUsageCounts,
  visitedFormRefs: Set<PDFRef>,
  matchedTargetIndices: Set<number>
): { modifiedBytes: Uint8Array; purgedCount: number; updatedResources?: PDFDict } {
  const tokens = tokenizeContentStream(bytes);
  let effectiveResources = resources ?? fallbackResources;
  let fonts = getFontTableFromResources(pdfDoc, effectiveResources);
  let xObjDict = effectiveResources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
  let hasOwnClonedResources = false;

  const doCounts = new Map<string, number>();
  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = tokens[i - 1];
    if (tok.kind === 'operator' && tok.value === 'Do' && prev.kind === 'name') {
      doCounts.set(prev.value, (doCounts.get(prev.value) ?? 0) + 1);
    }
  }

  let ctm: Matrix6 = [...initialCtm];
  const gsStack: GraphicsStateSnapshot[] = [];
  const textState = createInitialTextState();
  const operands: Token[] = [];
  const edits: ByteEdit[] = [];
  let purgedCount = 0;

  // Precompute whether a text-show operator follows on the same line segment before any Td/TD/T*/'/"/Tm/ET
  const opIndicesWithFollowingText = new Set<number>();
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.kind !== 'operator') continue;
    if (tok.value === 'Tj' || tok.value === 'TJ' || tok.value === "'" || tok.value === '"') {
      for (let j = i + 1; j < tokens.length; j++) {
        const nextTok = tokens[j];
        if (nextTok.kind !== 'operator') continue;
        const nv = nextTok.value;
        if (nv === 'ET' || nv === 'Tm' || nv === 'Td' || nv === 'TD' || nv === 'T*' || nv === "'" || nv === '"') {
          break;
        }
        if (nv === 'Tj' || nv === 'TJ') {
          opIndicesWithFollowingText.add(i);
          break;
        }
      }
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.kind !== 'operator') {
      operands.push(tok);
      continue;
    }

    const op = tok.value;

    if (op === 'q') {
      gsStack.push({
        ctm: [...ctm],
        fontName: textState.fontName,
        fontSize: textState.fontSize,
        leading: textState.leading,
        charSpacing: textState.charSpacing,
        wordSpacing: textState.wordSpacing,
        horizScale: textState.horizScale,
      });
    } else if (op === 'Q') {
      const prev = gsStack.pop();
      if (prev) {
        ctm = prev.ctm;
        textState.fontName = prev.fontName;
        textState.fontSize = prev.fontSize;
        textState.leading = prev.leading;
        textState.charSpacing = prev.charSpacing;
        textState.wordSpacing = prev.wordSpacing;
        textState.horizScale = prev.horizScale;
      }
    } else if (op === 'cm' && operands.length >= 6) {
      const nums = operands.slice(-6);
      if (nums.every((n) => n.kind === 'number')) {
        const m: Matrix6 = [
          (nums[0] as { value: number }).value,
          (nums[1] as { value: number }).value,
          (nums[2] as { value: number }).value,
          (nums[3] as { value: number }).value,
          (nums[4] as { value: number }).value,
          (nums[5] as { value: number }).value,
        ];
        ctm = mulMatrix(ctm, m);
      }
    } else if (op === 'Do' && operands.length >= 1) {
      const nameTok = operands[operands.length - 1];
      if (nameTok.kind === 'name' && xObjDict) {
        const xObjEntry = xObjDict.get(PDFName.of(nameTok.value));
        const xObjRef = xObjEntry instanceof PDFRef ? xObjEntry : undefined;
        const xObjStream = xObjRef ? pdfDoc.context.lookupMaybe(xObjRef, PDFStream) : undefined;

        if (xObjStream && xObjRef && !visitedFormRefs.has(xObjRef)) {
          const subtype = xObjStream.dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText();
          if (subtype === 'Form') {
            let formMatrix: Matrix6 = [1, 0, 0, 1, 0, 0];
            const matrixArr = xObjStream.dict.lookupMaybe(PDFName.of('Matrix'), PDFArray);
            if (matrixArr && matrixArr.size() >= 6) {
              const vals: number[] = [];
              for (let k = 0; k < 6; k++) {
                const n = pdfDoc.context.lookupMaybe(matrixArr.get(k), PDFNumber);
                vals.push(n ? n.asNumber() : k === 0 || k === 3 ? 1 : 0);
              }
              formMatrix = vals as Matrix6;
            }

            const formBytes = decodeStreamBytes(xObjStream);
            if (formBytes) {
              const rawResObj = ownerDict.get(PDFName.of('Resources'));
              const rawXObjObj = effectiveResources?.get(PDFName.of('XObject'));
              const isInheritedResources =
                !hasOwnClonedResources && !rawResObj && Boolean(effectiveResources);
              const resShared =
                !hasOwnClonedResources &&
                ((rawResObj ? (usage.resObjects.get(rawResObj) ?? 1) > 1 : false) ||
                  (effectiveResources ? (usage.resObjects.get(effectiveResources) ?? 1) > 1 : false) ||
                  (rawXObjObj ? (usage.xObjDictObjects.get(rawXObjObj) ?? 1) > 1 : false) ||
                  (usage.xObjDictObjects.get(xObjDict) ?? 1) > 1);
              const refCount = usage.xObjRefs.get(xObjRef) ?? 1;
              const sameStreamDoCount = doCounts.get(nameTok.value) ?? 1;
              const mustCloneStream =
                refCount > 1 ||
                sameStreamDoCount > 1 ||
                resShared ||
                inheritedSharedContainer ||
                isInheritedResources;

              visitedFormRefs.add(xObjRef);
              const formResources = xObjStream.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
              const childCtm = mulMatrix(ctm, formMatrix);
              const childRes = processStreamBytes(
                pdfDoc,
                formBytes,
                childCtm,
                xObjStream.dict,
                formResources,
                effectiveResources,
                mustCloneStream,
                targets,
                usage,
                visitedFormRefs,
                matchedTargetIndices
              );
              visitedFormRefs.delete(xObjRef);

              if (childRes.purgedCount > 0) {
                purgedCount += childRes.purgedCount;
                const newFormStream = pdfDoc.context.flateStream(childRes.modifiedBytes);
                for (const [k, v] of xObjStream.dict.entries()) {
                  const keyText = k.decodeText();
                  if (keyText === 'Length' || keyText === 'Filter' || keyText === 'DecodeParms') continue;
                  newFormStream.dict.set(k, v);
                }
                if (childRes.updatedResources) {
                  newFormStream.dict.set(PDFName.of('Resources'), childRes.updatedResources);
                }

                if (mustCloneStream) {
                  const newRef = pdfDoc.context.register(newFormStream);
                  if (
                    (resShared || isInheritedResources || inheritedSharedContainer) &&
                    effectiveResources &&
                    !hasOwnClonedResources
                  ) {
                    const clonedXObj = xObjDict.clone(pdfDoc.context);
                    const clonedRes = effectiveResources.clone(pdfDoc.context);
                    clonedRes.set(PDFName.of('XObject'), clonedXObj);
                    if (!inheritedSharedContainer) {
                      ownerDict.set(PDFName.of('Resources'), clonedRes);
                    }
                    effectiveResources = clonedRes;
                    xObjDict = clonedXObj;
                    fonts = getFontTableFromResources(pdfDoc, effectiveResources);
                    hasOwnClonedResources = true;
                  }
                  let suffix = 1;
                  let uniqueName = `${nameTok.value}_p${suffix}`;
                  while (xObjDict.has(PDFName.of(uniqueName))) {
                    suffix++;
                    uniqueName = `${nameTok.value}_p${suffix}`;
                  }
                  xObjDict.set(PDFName.of(uniqueName), newRef);
                  edits.push({
                    start: nameTok.start,
                    end: nameTok.end,
                    replacement: asciiBytes(`/${uniqueName}`),
                  });
                  usage.xObjRefs.set(newRef, 1);
                } else {
                  pdfDoc.context.assign(xObjRef, newFormStream);
                }
              }
            }
          }
        }
      }
    } else if (op === 'BT') {
      // ISO 32000-1 §9.4.1: BT resets Tm/Tlm, while Tf/TL/Tc/Tw/Tz persist across BT..ET
      textState.inText = true;
      textState.tm = [1, 0, 0, 1, 0, 0];
      textState.tlm = [1, 0, 0, 1, 0, 0];
    } else if (op === 'ET') {
      textState.inText = false;
    } else if (op === 'Tf' && operands.length >= 2) {
      const fName = operands[operands.length - 2];
      const fSize = operands[operands.length - 1];
      if (fName.kind === 'name') textState.fontName = fName.value;
      if (fSize.kind === 'number') textState.fontSize = fSize.value;
    } else if (op === 'TL' && operands.length >= 1) {
      const val = operands[operands.length - 1];
      if (val.kind === 'number') textState.leading = val.value;
    } else if (op === 'Tc' && operands.length >= 1) {
      const val = operands[operands.length - 1];
      if (val.kind === 'number') textState.charSpacing = val.value;
    } else if (op === 'Tw' && operands.length >= 1) {
      const val = operands[operands.length - 1];
      if (val.kind === 'number') textState.wordSpacing = val.value;
    } else if (op === 'Tz' && operands.length >= 1) {
      const val = operands[operands.length - 1];
      if (val.kind === 'number') textState.horizScale = val.value / 100;
    } else if (op === 'Tm' && operands.length >= 6) {
      const nums = operands.slice(-6);
      if (nums.every((n) => n.kind === 'number')) {
        const m: Matrix6 = [
          (nums[0] as { value: number }).value,
          (nums[1] as { value: number }).value,
          (nums[2] as { value: number }).value,
          (nums[3] as { value: number }).value,
          (nums[4] as { value: number }).value,
          (nums[5] as { value: number }).value,
        ];
        textState.tm = m;
        textState.tlm = [...m];
      }
    } else if ((op === 'Td' || op === 'TD') && operands.length >= 2) {
      const txTok = operands[operands.length - 2];
      const tyTok = operands[operands.length - 1];
      if (txTok.kind === 'number' && tyTok.kind === 'number') {
        if (op === 'TD') textState.leading = -tyTok.value;
        textState.tlm = mulMatrix(textState.tlm, [1, 0, 0, 1, txTok.value, tyTok.value]);
        textState.tm = [...textState.tlm];
      }
    } else if (op === 'T*') {
      textState.tlm = mulMatrix(textState.tlm, [1, 0, 0, 1, 0, -textState.leading]);
      textState.tm = [...textState.tlm];
    } else if ((op === 'Tj' || op === "'" || op === '"') && operands.length >= 1) {
      const strTok = operands[operands.length - 1];
      if (strTok.kind === 'literalString' || strTok.kind === 'hexString') {
        if (op === "'" || op === '"') {
          if (op === '"' && operands.length >= 3) {
            const aw = operands[operands.length - 3];
            const ac = operands[operands.length - 2];
            if (aw.kind === 'number') textState.wordSpacing = aw.value;
            if (ac.kind === 'number') textState.charSpacing = ac.value;
          }
          textState.tlm = mulMatrix(textState.tlm, [1, 0, 0, 1, 0, -textState.leading]);
          textState.tm = [...textState.tlm];
        }

        const font = fonts.get(textState.fontName);
        const { advance } = measureStringAdvance(
          strTok.decoded,
          font,
          textState.fontSize,
          textState.charSpacing,
          textState.wordSpacing,
          textState.horizScale
        );

        const trm = mulMatrix(ctm, textState.tm);
        const startPt = applyMatrix(trm, 0, 0);
        const endPt = applyMatrix(trm, advance, 0);
        const effFontSize = Math.hypot(trm[0], trm[1]) * Math.abs(textState.fontSize) || 12;

        const matched = doesRunOverlapTarget(startPt, endPt, effFontSize, trm, targets, matchedTargetIndices);
        textState.tm = mulMatrix(textState.tm, [1, 0, 0, 1, advance, 0]);

        if (matched) {
          purgedCount++;
          const opStart =
            op === '"' && operands.length >= 3
              ? operands[operands.length - 3].start
              : strTok.start;
          const needsAdvance = opIndicesWithFollowingText.has(i) && Math.abs(advance) > 0.001;
          let replStr = '';
          if (op === "'") replStr += 'T*\n';
          else if (op === '"' && operands.length >= 3) {
            const aw = operands[operands.length - 3];
            const ac = operands[operands.length - 2];
            if (aw.kind === 'number' && ac.kind === 'number') {
              replStr += `${aw.value} Tw ${ac.value} Tc T*\n`;
            } else {
              replStr += 'T*\n';
            }
          }
          if (needsAdvance) {
            replStr += buildAdvanceReplacement(advance, textState);
          }
          edits.push({
            start: opStart,
            end: tok.end,
            replacement: asciiBytes(replStr),
          });
        }
      }
    } else if (op === 'TJ' && operands.length >= 1) {
      const arrTok = operands[operands.length - 1];
      if (arrTok.kind === 'array') {
        const font = fonts.get(textState.fontName);
        let anyPurged = false;
        let anySurvived = false;
        let totalAdvance = 0;

        const elementActions: Array<{
          item: Token;
          purged: boolean;
          thousandths: number;
        }> = [];

        for (const item of arrTok.items) {
          if (item.kind === 'number') {
            const shift = -(item.value / 1000) * textState.fontSize * textState.horizScale;
            totalAdvance += shift;
            textState.tm = mulMatrix(textState.tm, [1, 0, 0, 1, shift, 0]);
            elementActions.push({ item, purged: false, thousandths: 0 });
          } else if (item.kind === 'literalString' || item.kind === 'hexString') {
            const { advance, thousandths } = measureStringAdvance(
              item.decoded,
              font,
              textState.fontSize,
              textState.charSpacing,
              textState.wordSpacing,
              textState.horizScale
            );
            const trm = mulMatrix(ctm, textState.tm);
            const startPt = applyMatrix(trm, 0, 0);
            const endPt = applyMatrix(trm, advance, 0);
            const effFontSize = Math.hypot(trm[0], trm[1]) * Math.abs(textState.fontSize) || 12;

            const matched = doesRunOverlapTarget(startPt, endPt, effFontSize, trm, targets, matchedTargetIndices);
            totalAdvance += advance;
            textState.tm = mulMatrix(textState.tm, [1, 0, 0, 1, advance, 0]);

            if (matched) {
              anyPurged = true;
              purgedCount++;
              elementActions.push({ item, purged: true, thousandths });
            } else {
              anySurvived = true;
              elementActions.push({ item, purged: false, thousandths: 0 });
            }
          }
        }

        if (anyPurged) {
          if (!anySurvived) {
            const needsAdvance = opIndicesWithFollowingText.has(i) && Math.abs(totalAdvance) > 0.001;
            edits.push({
              start: arrTok.start,
              end: tok.end,
              replacement: asciiBytes(needsAdvance ? buildAdvanceReplacement(totalAdvance, textState) : ''),
            });
          } else {
            const innerChunks: Uint8Array[] = [asciiBytes('[')];
            for (let idx = 0; idx < elementActions.length; idx++) {
              const act = elementActions[idx];
              if (idx > 0) innerChunks.push(asciiBytes(' '));
              if (act.purged) {
                innerChunks.push(asciiBytes(`${round3(-act.thousandths)}`));
              } else {
                innerChunks.push(bytes.subarray(act.item.start, act.item.end));
              }
            }
            innerChunks.push(asciiBytes('] TJ'));

            const len = innerChunks.reduce((s, c) => s + c.length, 0);
            const joined = new Uint8Array(len);
            let off = 0;
            for (const c of innerChunks) {
              joined.set(c, off);
              off += c.length;
            }
            edits.push({
              start: arrTok.start,
              end: tok.end,
              replacement: joined,
            });
          }
        }
      }
    }

    operands.length = 0;
  }

  return {
    modifiedBytes: applyByteEdits(bytes, edits),
    purgedCount,
    updatedResources: hasOwnClonedResources ? effectiveResources : undefined,
  };
}

/**
 * Vector-preserving content-stream text purge.
 * Decodes page & Form XObject streams, tracks graphics & text state, and blanks ONLY
 * operators/sub-runs overlapping targetBoxes without rasterizing the page.
 */
export async function purgeMatchedTextOperators(
  pdfDoc: PDFDocument,
  pageIndex: number,
  targetBoxes: PurgeTargetBox[]
): Promise<PurgeResult> {
  if (targetBoxes.length === 0) {
    return { purgedCount: 0, fallbackNeeded: false };
  }

  const page = pdfDoc.getPages()[pageIndex];
  if (!page) {
    return { purgedCount: 0, fallbackNeeded: true };
  }

  const streamBytes = getPageStreamBytes(pdfDoc, pageIndex);
  if (!streamBytes) {
    return { purgedCount: 0, fallbackNeeded: true };
  }

  const matchedTargetIndices = new Set<number>();

  try {
    const usage = countXObjectReferences(pdfDoc);
    const pageResources = page.node.Resources();
    const res = processStreamBytes(
      pdfDoc,
      streamBytes,
      [1, 0, 0, 1, 0, 0],
      page.node,
      pageResources,
      pageResources,
      false,
      targetBoxes,
      usage,
      new Set<PDFRef>(),
      matchedTargetIndices
    );

    const unmatchedIndices: number[] = [];
    for (let i = 0; i < targetBoxes.length; i++) {
      if (!matchedTargetIndices.has(i)) {
        unmatchedIndices.push(i);
      }
    }

    if (res.purgedCount === 0) {
      return { purgedCount: 0, fallbackNeeded: true, unmatchedIndices };
    }

    if (res.modifiedBytes !== streamBytes) {
      const flate = pdfDoc.context.flateStream(res.modifiedBytes);
      const flateRef = pdfDoc.context.register(flate);
      page.node.set(PDFName.of('Contents'), flateRef);
    }

    return {
      purgedCount: res.purgedCount,
      fallbackNeeded: false,
      unmatchedIndices,
    };
  } catch {
    return {
      purgedCount: 0,
      fallbackNeeded: true,
      unmatchedIndices: targetBoxes.map((_, i) => i),
    };
  }
}
