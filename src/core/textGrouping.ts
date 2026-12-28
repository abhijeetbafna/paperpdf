import type { OriginalTextLineGeometry } from '../types/pdf';

export interface RawTextRun {
  str: string;
  pdfX: number;
  pdfY: number;
  pdfEndX?: number;
  pdfEndY?: number;
  domX: number;
  domY: number;
  baselineDomY?: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  fontName?: string;
  isBold: boolean;
  isItalic: boolean;
  color: string;
  backgroundColor: string;
  /** Effective 2D affine matrix [a, b, c, d, tx, ty] in upright page orientation */
  tx: [number, number, number, number, number, number];
}

export interface LineSegment {
  x1: number;
  x2: number;
  y: number;
  height: number;
}

export interface GroupedTextBlock {
  text: string;
  originalText: string;
  pdfX: number;
  pdfY: number;
  domX: number;
  domY: number;
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  fontName?: string;
  color: string;
  backgroundColor: string;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  align: 'left' | 'center' | 'right';
  originalLines: OriginalTextLineGeometry[];
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [0, 0, 0];
}

function rgbDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function getBaselineDomY(run: RawTextRun): number {
  return run.baselineDomY ?? run.domY + run.fontSize * 0.85;
}

interface MergedLine {
  text: string;
  pdfX: number;
  pdfY: number;
  pdfEndX?: number;
  pdfEndY?: number;
  domX: number;
  domY: number;
  baselineDomY: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  fontName?: string;
  color: string;
  backgroundColor: string;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
}

function checkLineUnderlined(line: MergedLine, underlineSegments: LineSegment[]): boolean {
  if (underlineSegments.length === 0 || line.width <= 0) return false;
  const lineLeft = line.domX;
  const lineRight = line.domX + line.width;

  for (const seg of underlineSegments) {
    if (seg.height > 2.5) continue;
    if (seg.y < line.baselineDomY - 1 || seg.y > line.baselineDomY + line.fontSize * 0.35) continue;

    const segWidth = seg.x2 - seg.x1;
    // Ignore page-wide divider rules when matching short runs
    if (segWidth > Math.max(line.width * 1.4, line.width + 20)) continue;

    const overlap = Math.max(0, Math.min(lineRight, seg.x2) - Math.max(lineLeft, seg.x1));
    if (overlap >= line.width * 0.7) {
      return true;
    }
  }
  return false;
}

function mergeLineRuns(runs: RawTextRun[], underlineSegments: LineSegment[]): MergedLine[] {
  const sorted = [...runs].sort((a, b) => a.domX - b.domX);
  const lines: MergedLine[] = [];

  for (const run of sorted) {
    const runBaseline = getBaselineDomY(run);
    const prev = lines[lines.length - 1];

    if (!prev) {
      lines.push({
        text: run.str,
        pdfX: run.pdfX,
        pdfY: run.pdfY,
        pdfEndX: run.pdfEndX,
        pdfEndY: run.pdfEndY,
        domX: run.domX,
        domY: run.domY,
        baselineDomY: runBaseline,
        width: run.width,
        height: Math.max(run.height, run.fontSize * 1.2),
        fontSize: run.fontSize,
        fontFamily: run.fontFamily,
        fontName: run.fontName,
        color: run.color,
        backgroundColor: run.backgroundColor,
        isBold: run.isBold,
        isItalic: run.isItalic,
        isUnderline: false,
      });
      continue;
    }

    const minFontSize = Math.min(prev.fontSize, run.fontSize);
    const baselineDiff = Math.abs(prev.baselineDomY - runBaseline);
    const gap = run.domX - (prev.domX + prev.width);

    const isSameLine =
      baselineDiff <= Math.max(2, minFontSize * 0.35) &&
      gap >= -prev.fontSize * 0.4 &&
      gap <= prev.fontSize * 1.25;

    if (isSameLine) {
      const needsSpace =
        gap > prev.fontSize * 0.16 &&
        !/\s$/.test(prev.text) &&
        !/^\s/.test(run.str);
      prev.text = needsSpace ? `${prev.text} ${run.str}` : `${prev.text}${run.str}`;
      const prevRight = prev.domX + prev.width;
      const runRight = run.domX + run.width;
      const newRight = Math.max(prevRight, runRight);
      const newBottom = Math.max(prev.domY + prev.height, run.domY + Math.max(run.height, run.fontSize * 1.2));
      prev.domX = Math.min(prev.domX, run.domX);
      prev.domY = Math.min(prev.domY, run.domY);
      prev.width = Math.max(0, newRight - prev.domX);
      prev.height = Math.max(prev.height, newBottom - prev.domY);
      prev.baselineDomY = (prev.baselineDomY + runBaseline) / 2;
      if (
        run.pdfEndX !== undefined &&
        run.pdfEndY !== undefined &&
        (runRight >= prevRight || prev.pdfEndX === undefined)
      ) {
        prev.pdfEndX = run.pdfEndX;
        prev.pdfEndY = run.pdfEndY;
      }
    } else {
      lines.push({
        text: run.str,
        pdfX: run.pdfX,
        pdfY: run.pdfY,
        pdfEndX: run.pdfEndX,
        pdfEndY: run.pdfEndY,
        domX: run.domX,
        domY: run.domY,
        baselineDomY: runBaseline,
        width: run.width,
        height: Math.max(run.height, run.fontSize * 1.2),
        fontSize: run.fontSize,
        fontFamily: run.fontFamily,
        fontName: run.fontName,
        color: run.color,
        backgroundColor: run.backgroundColor,
        isBold: run.isBold,
        isItalic: run.isItalic,
        isUnderline: false,
      });
    }
  }

  for (const line of lines) {
    line.isUnderline = checkLineUnderlined(line, underlineSegments);
  }
  return lines;
}

interface ActiveParagraph {
  lines: MergedLine[];
  align: 'left' | 'center' | 'right' | null;
  maxLineWidth: number;
  lineSteps: number[];
  closed: boolean;
}

function resolveAlignmentMatch(
  para: ActiveParagraph,
  candidate: MergedLine
): { matches: boolean; align: 'left' | 'center' | 'right' } {
  const firstLine = para.lines[0];
  const leftAligned = Math.abs(firstLine.domX - candidate.domX) <= 4;
  const firstCenter = firstLine.domX + firstLine.width / 2;
  const candCenter = candidate.domX + candidate.width / 2;
  const centerAligned = Math.abs(firstCenter - candCenter) <= 4;
  const firstRight = firstLine.domX + firstLine.width;
  const candRight = candidate.domX + candidate.width;
  const rightAligned = Math.abs(firstRight - candRight) <= 4;

  if (para.align === 'left') return { matches: leftAligned, align: 'left' };
  if (para.align === 'center') return { matches: centerAligned, align: 'center' };
  if (para.align === 'right') return { matches: rightAligned, align: 'right' };

  if (leftAligned) return { matches: true, align: 'left' };
  if (centerAligned) return { matches: true, align: 'center' };
  if (rightAligned) return { matches: true, align: 'right' };
  return { matches: false, align: 'left' };
}

function finalizeBlock(lines: MergedLine[], align: 'left' | 'center' | 'right'): GroupedTextBlock {
  const first = lines[0];
  let minDomX = Infinity;
  let minDomY = Infinity;
  let maxDomRight = -Infinity;
  let maxDomBottom = -Infinity;

  const originalLines: OriginalTextLineGeometry[] = [];
  for (const line of lines) {
    minDomX = Math.min(minDomX, line.domX);
    minDomY = Math.min(minDomY, line.domY);
    maxDomRight = Math.max(maxDomRight, line.domX + line.width);
    maxDomBottom = Math.max(maxDomBottom, line.domY + line.height);

    originalLines.push({
      text: line.text,
      pdfX: line.pdfX,
      pdfY: line.pdfY,
      pdfEndX: line.pdfEndX,
      pdfEndY: line.pdfEndY,
      domX: round1(line.domX),
      domY: round1(line.domY),
      width: round1(line.width),
      height: round1(line.height),
      fontSize: round1(line.fontSize),
    });
  }

  let lineHeight = Math.max(6, first.fontSize) * 1.25;
  if (lines.length > 1) {
    let totalStep = 0;
    for (let i = 1; i < lines.length; i++) {
      totalStep += lines[i].baselineDomY - lines[i - 1].baselineDomY;
    }
    lineHeight = totalStep / (lines.length - 1);
  }

  const joined = lines.map((l) => l.text).join('\n');
  const roundedMinDomX = round1(minDomX);
  const roundedMinDomY = round1(minDomY);
  const shiftedPdfX =
    Math.abs(minDomX - first.domX) > 0.05
      ? round1(first.pdfX + (minDomX - first.domX))
      : first.pdfX;

  return {
    text: joined,
    originalText: joined,
    pdfX: shiftedPdfX,
    pdfY: first.pdfY,
    domX: roundedMinDomX,
    domY: roundedMinDomY,
    width: round1(Math.max(0, maxDomRight - minDomX)),
    height: round1(Math.max(first.height, maxDomBottom - minDomY)),
    fontSize: round1(first.fontSize),
    lineHeight: round1(lineHeight),
    fontFamily: first.fontFamily,
    fontName: first.fontName,
    color: first.color,
    backgroundColor: first.backgroundColor,
    isBold: first.isBold,
    isItalic: first.isItalic,
    isUnderline: lines.every((l) => l.isUnderline),
    align,
    originalLines,
  };
}

/**
 * Group raw PDF text runs into coherent line & paragraph blocks while keeping
 * rotated runs standalone and preserving tabular gaps.
 */
export function groupRawTextRunsToBlocks(
  runs: RawTextRun[],
  _pageHeight: number,
  underlineSegments: LineSegment[] = []
): GroupedTextBlock[] {
  const nonEmptyRuns = runs.filter((r) => r.str && r.str.trim().length > 0);
  if (nonEmptyRuns.length === 0) return [];

  const horizontalRuns: RawTextRun[] = [];
  const standaloneBlocks: GroupedTextBlock[] = [];

  for (const run of nonEmptyRuns) {
    const isRotated = Math.abs(run.tx[1]) > 0.01 || Math.abs(run.tx[2]) > 0.01;
    if (isRotated) {
      const singleLine: MergedLine = {
        text: run.str,
        pdfX: run.pdfX,
        pdfY: run.pdfY,
        pdfEndX: run.pdfEndX,
        pdfEndY: run.pdfEndY,
        domX: run.domX,
        domY: run.domY,
        baselineDomY: getBaselineDomY(run),
        width: run.width,
        height: Math.max(run.height, run.fontSize * 1.2),
        fontSize: run.fontSize,
        fontFamily: run.fontFamily,
        fontName: run.fontName,
        color: run.color,
        backgroundColor: run.backgroundColor,
        isBold: run.isBold,
        isItalic: run.isItalic,
        isUnderline: false,
      };
      standaloneBlocks.push(finalizeBlock([singleLine], 'left'));
    } else {
      horizontalRuns.push(run);
    }
  }

  // Sort strictly by baselineDomY ascending, then domX ascending
  horizontalRuns.sort((a, b) => {
    const dy = getBaselineDomY(a) - getBaselineDomY(b);
    if (Math.abs(dy) > 0.001) return dy;
    return a.domX - b.domX;
  });

  // Cluster into baseline bands using strict tolerance
  const bands: RawTextRun[][] = [];
  for (const run of horizontalRuns) {
    const runBaseline = getBaselineDomY(run);
    const lastBand = bands[bands.length - 1];
    if (!lastBand) {
      bands.push([run]);
      continue;
    }
    const bandRef = lastBand[0];
    const minFont = Math.min(bandRef.fontSize, run.fontSize);
    if (Math.abs(getBaselineDomY(bandRef) - runBaseline) <= Math.max(2, minFont * 0.35)) {
      lastBand.push(run);
    } else {
      bands.push([run]);
    }
  }

  // Merge adjacent runs on each baseline band
  const allLines: MergedLine[] = [];
  for (const band of bands) {
    allLines.push(...mergeLineRuns(band, underlineSegments));
  }

  // Group lines into coherent paragraphs
  const paragraphs: ActiveParagraph[] = [];

  for (const line of allLines) {
    let matchedPara: ActiveParagraph | null = null;
    let matchedAlign: 'left' | 'center' | 'right' = 'left';

    // Search recent open paragraphs (supports multi-column layouts)
    for (let i = paragraphs.length - 1; i >= 0; i--) {
      const para = paragraphs[i];
      if (para.closed) continue;

      const lastLine = para.lines[para.lines.length - 1];
      const deltaY = line.baselineDomY - lastLine.baselineDomY;
      const refFontSize = Math.max(lastLine.fontSize, line.fontSize);

      // If this paragraph is already too far above vertically, close it
      if (deltaY > refFontSize * 1.65) {
        para.closed = true;
        continue;
      }

      if (deltaY < refFontSize * 0.95) {
        continue;
      }

      if (
        lastLine.fontFamily !== line.fontFamily ||
        lastLine.isBold !== line.isBold ||
        lastLine.isItalic !== line.isItalic ||
        lastLine.isUnderline !== line.isUnderline ||
        Math.abs(lastLine.fontSize - line.fontSize) > 1.0 ||
        rgbDistance(lastLine.color, line.color) > 28
      ) {
        continue;
      }

      // Consistent line step within established paragraph
      if (para.lineSteps.length > 0) {
        const avgStep = para.lineSteps.reduce((s, v) => s + v, 0) / para.lineSteps.length;
        if (Math.abs(deltaY - avgStep) > refFontSize * 0.3) {
          continue;
        }
      }

      const alignCheck = resolveAlignmentMatch(para, line);
      if (!alignCheck.matches) {
        continue;
      }

      // Previous line width must be at least 65% of paragraph max width (and candidate width for left-aligned blocks)
      const referenceWidth =
        alignCheck.align === 'left'
          ? Math.max(para.maxLineWidth, line.width)
          : para.maxLineWidth;
      if (lastLine.width < 0.65 * referenceWidth) {
        continue;
      }

      matchedPara = para;
      matchedAlign = alignCheck.align;
      break;
    }

    // Close any open paragraph whose horizontal x-span is intercepted by this line
    const lineLeft = line.domX;
    const lineRight = line.domX + line.width;
    for (const para of paragraphs) {
      if (para === matchedPara || para.closed) continue;
      const lastLine = para.lines[para.lines.length - 1];
      if (line.baselineDomY <= lastLine.baselineDomY + 1) continue;
      const paraLeft = Math.min(...para.lines.map((l) => l.domX));
      const paraRight = Math.max(...para.lines.map((l) => l.domX + l.width));
      const overlap = Math.min(paraRight, lineRight) - Math.max(paraLeft, lineLeft);
      if (overlap > 4) {
        para.closed = true;
      }
    }

    if (matchedPara) {
      const prevLine = matchedPara.lines[matchedPara.lines.length - 1];
      matchedPara.lineSteps.push(line.baselineDomY - prevLine.baselineDomY);
      matchedPara.lines.push(line);
      matchedPara.align = matchedAlign;
      matchedPara.maxLineWidth = Math.max(matchedPara.maxLineWidth, line.width);
    } else {
      paragraphs.push({
        lines: [line],
        align: null,
        maxLineWidth: line.width,
        lineSteps: [],
        closed: false,
      });
    }
  }

  const resultBlocks = paragraphs.map((para) => finalizeBlock(para.lines, para.align ?? 'left'));
  resultBlocks.push(...standaloneBlocks);
  resultBlocks.sort((a, b) => {
    const dy = a.domY - b.domY;
    if (Math.abs(dy) > 2) return dy;
    return a.domX - b.domX;
  });

  return resultBlocks;
}

function mulMatrix(
  m1: readonly number[],
  m2: readonly number[]
): [number, number, number, number, number, number] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMatrix(m: readonly number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Extract horizontal thin vector lines/rects (underlines) in DOM coordinates from PDF.js operatorList.
 */
export function extractUnderlineSegmentsFromOperatorList(
  opList: { fnArray: number[]; argsArray: unknown[] },
  OPS: Record<string, number>,
  viewportTransform: readonly number[]
): LineSegment[] {
  const segments: LineSegment[] = [];
  const stack: Array<{ ctm: [number, number, number, number, number, number]; lineWidth: number }> = [];
  let ctm: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
  let lineWidth = 1;

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i] as unknown[];

    if (fn === OPS.save) {
      stack.push({ ctm: [...ctm], lineWidth });
    } else if (fn === OPS.restore) {
      const prev = stack.pop();
      if (prev) {
        ctm = prev.ctm;
        lineWidth = prev.lineWidth;
      }
    } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = mulMatrix(ctm, args as number[]);
    } else if (fn === OPS.setLineWidth && Array.isArray(args) && typeof args[0] === 'number') {
      lineWidth = args[0];
    } else if (fn === OPS.constructPath && Array.isArray(args) && args.length >= 3) {
      const paintOp = args[0] as number;
      const minMax = args[2] as ArrayLike<number> | null | undefined;
      if (!minMax || minMax.length < 4) continue;

      const x0 = minMax[0];
      const y0 = minMax[1];
      const x1 = minMax[2];
      const y1 = minMax[3];
      if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) {
        continue;
      }

      const domMatrix = mulMatrix(viewportTransform, ctm);
      const corners = [
        applyMatrix(domMatrix, x0, y0),
        applyMatrix(domMatrix, x1, y0),
        applyMatrix(domMatrix, x0, y1),
        applyMatrix(domMatrix, x1, y1),
      ];
      const domMinX = Math.min(...corners.map((c) => c[0]));
      const domMaxX = Math.max(...corners.map((c) => c[0]));
      const domMinY = Math.min(...corners.map((c) => c[1]));
      const domMaxY = Math.max(...corners.map((c) => c[1]));

      const isStroked =
        paintOp === OPS.stroke ||
        paintOp === OPS.closeStroke ||
        paintOp === OPS.fillStroke ||
        paintOp === OPS.eoFillStroke ||
        paintOp === OPS.closeFillStroke ||
        paintOp === OPS.closeEOFillStroke;

      const scaleY = Math.hypot(domMatrix[2], domMatrix[3]) || 1;
      const effectiveHeight = domMaxY - domMinY + (isStroked ? lineWidth * scaleY : 0);
      const effectiveWidth = domMaxX - domMinX;

      if (effectiveWidth >= 4 && effectiveHeight <= 2.5) {
        segments.push({
          x1: domMinX,
          x2: domMaxX,
          y: (domMinY + domMaxY) / 2,
          height: effectiveHeight,
        });
      }
    }
  }

  return segments;
}
