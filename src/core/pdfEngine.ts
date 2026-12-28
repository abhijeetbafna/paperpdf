import * as pdfjsLib from 'pdfjs-dist';
// Directly bundle the local worker via Vite URL resolver - 100% offline & zero CORS
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import type {
  ExtractedTextItem,
  PageDimension,
  AnnotationItem,
  RectAnnotation,
} from '../types/pdf';
import {
  sanitizeToWinAnsi,
  getPageBoxTransform,
  domToPdfPoint,
} from './pdfCoords';
import {
  groupRawTextRunsToBlocks,
  extractUnderlineSegmentsFromOperatorList,
  type RawTextRun,
  type LineSegment,
} from './textGrouping';
import { purgeMatchedTextOperators, type PurgeTargetBox } from './pdfStreamPurge';

// Configure local worker
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Load PDF Document from ArrayBuffer / Uint8Array
 */
export async function loadPDFDocument(bytes: Uint8Array) {
  const cleanData = new Uint8Array(bytes.slice(0));

  const loadingTask = pdfjsLib.getDocument({
    data: cleanData,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pageDimensions: PageDimension[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({ scale: 1.0 });
    const view = Array.isArray(page.view) && page.view.length >= 4 ? page.view : null;
    const cropBox = view
      ? {
          x: view[0],
          y: view[1],
          width: view[2] - view[0],
          height: view[3] - view[1],
        }
      : {
          x: 0,
          y: 0,
          width: viewport.width,
          height: viewport.height,
        };

    pageDimensions.push({
      pageNumber: i,
      width: viewport.width,
      height: viewport.height,
      originalWidth: viewport.width,
      originalHeight: viewport.height,
      rotation: viewport.rotation,
      cropBox,
    });
  }

  return { pdfDoc, numPages, pageDimensions };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function normalizeFontStyle(rawFontName: string): {
  fontFamily: string;
  isBold: boolean;
  isItalic: boolean;
} {
  const fontName = (rawFontName || '').toLowerCase();
  const isBold =
    fontName.includes('bold') ||
    fontName.includes('heavy') ||
    fontName.includes('black') ||
    fontName.includes('700') ||
    fontName.includes('800');
  const isItalic = fontName.includes('italic') || fontName.includes('oblique');

  let fontFamily = 'Helvetica';
  if (fontName.includes('times') || fontName.includes('serif')) {
    fontFamily = 'Times-Roman';
  } else if (fontName.includes('courier') || fontName.includes('mono')) {
    fontFamily = 'Courier';
  }

  return { fontFamily, isBold, isItalic };
}

/**
 * Extract text items with exact glyph coordinates, pre-grouping color sampling,
 * coherent line/paragraph grouping, and vector underline detection.
 */
export async function extractPageTextItems(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  _pageHeight?: number
): Promise<ExtractedTextItem[]> {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1.0 });
  const textContent = await page.getTextContent();

  // Extract horizontal vector underline strokes from operator list
  let underlineSegments: LineSegment[] = [];
  try {
    const opList = await page.getOperatorList();
    underlineSegments = extractUnderlineSegmentsFromOperatorList(
      opList as { fnArray: number[]; argsArray: unknown[] },
      pdfjsLib.OPS as unknown as Record<string, number>,
      viewport.transform
    );
  } catch {
    underlineSegments = [];
  }

  // Render page to an offscreen canvas to sample true background and glyph colors per raw run
  let colorSampler: ((domX: number, domY: number, width: number, height: number) => { bg: string; fg: string }) | null = null;

  try {
    if (typeof document !== 'undefined') {
      const offscreenCanvas = document.createElement('canvas');
      const offscreenWidth = Math.ceil(viewport.width);
      const offscreenHeight = Math.ceil(viewport.height);
      offscreenCanvas.width = offscreenWidth;
      offscreenCanvas.height = offscreenHeight;
      const offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });

      if (offscreenCtx) {
        offscreenCtx.fillStyle = '#FFFFFF';
        offscreenCtx.fillRect(0, 0, offscreenWidth, offscreenHeight);

        await (page.render as any)({
          canvasContext: offscreenCtx,
          viewport: viewport,
          canvas: offscreenCanvas,
        }).promise;

        const imgData = offscreenCtx.getImageData(0, 0, offscreenWidth, offscreenHeight);
        const data = imgData.data;

        colorSampler = (domX: number, domY: number, width: number, height: number) => {
          const bx = Math.max(0, Math.min(offscreenWidth - 1, Math.floor(domX)));
          const by = Math.max(0, Math.min(offscreenHeight - 1, Math.floor(domY)));
          const bw = Math.max(1, Math.min(offscreenWidth - bx, Math.ceil(width)));
          const bh = Math.max(1, Math.min(offscreenHeight - by, Math.ceil(height)));

          let bgR = 0, bgG = 0, bgB = 0, bgCount = 0;
          const samplePixel = (px: number, py: number) => {
            if (px < 0 || px >= offscreenWidth || py < 0 || py >= offscreenHeight) return;
            const idx = (py * offscreenWidth + px) * 4;
            bgR += data[idx];
            bgG += data[idx + 1];
            bgB += data[idx + 2];
            bgCount++;
          };

          const sx = Math.max(0, bx - 2);
          const sy = Math.max(0, by - 2);
          const sw = Math.min(offscreenWidth - sx, bw + 4);
          const sh = Math.min(offscreenHeight - sy, bh + 4);

          samplePixel(sx, sy);
          samplePixel(sx + sw - 1, sy);
          samplePixel(sx, sy + sh - 1);
          samplePixel(sx + sw - 1, sy + sh - 1);
          samplePixel(sx + Math.floor(sw / 2), sy);
          samplePixel(sx + Math.floor(sw / 2), sy + sh - 1);

          if (bgCount === 0) {
            return { bg: '#ffffff', fg: '#000000' };
          }

          const avgBgR = Math.round(bgR / bgCount);
          const avgBgG = Math.round(bgG / bgCount);
          const avgBgB = Math.round(bgB / bgCount);
          const bgHex = rgbToHex(avgBgR, avgBgG, avgBgB);
          const bgLuminance = 0.299 * avgBgR + 0.587 * avgBgG + 0.114 * avgBgB;

          let maxContrast = 0;
          let fgR = bgLuminance < 128 ? 255 : 0;
          let fgG = bgLuminance < 128 ? 255 : 0;
          let fgB = bgLuminance < 128 ? 255 : 0;

          const stepX = Math.max(1, Math.floor(bw / 60));
          const stepY = Math.max(1, Math.floor(bh / 16));

          for (let y = by; y < by + bh; y += stepY) {
            for (let x = bx; x < bx + bw; x += stepX) {
              const idx = (y * offscreenWidth + x) * 4;
              const r = data[idx];
              const g = data[idx + 1];
              const b = data[idx + 2];
              const diff = Math.abs(r - avgBgR) + Math.abs(g - avgBgG) + Math.abs(b - avgBgB);
              if (diff > maxContrast) {
                maxContrast = diff;
                fgR = r;
                fgG = g;
                fgB = b;
              }
            }
          }

          const fgHex =
            maxContrast > 50
              ? rgbToHex(fgR, fgG, fgB)
              : bgLuminance < 128
                ? '#ffffff'
                : '#000000';

          return { bg: bgHex, fg: fgHex };
        };
      }
    }
  } catch (err) {
    console.warn('Canvas color sampling fallback:', err);
  }

  const rawRuns: RawTextRun[] = [];
  const stylesMap = (textContent as { styles?: Record<string, { fontFamily?: string }> }).styles || {};

  for (const item of textContent.items) {
    if (!('str' in item) || !item.str || !item.str.trim()) continue;

    const tx = item.transform; // [scaleX, skewY, skewX, scaleY, tx, ty]
    const pdfX = tx[4];
    const pdfY = tx[5];
    const domTx = pdfjsLib.Util.transform(viewport.transform, tx);
    const fontSize = Math.hypot(domTx[0], domTx[1]) || Math.hypot(tx[0], tx[1]) || 12;
    const width = item.width || item.str.length * fontSize * 0.55;
    const height = item.height || fontSize;
    const rawNorm = Math.hypot(tx[0], tx[1]) || 1;
    const pdfEndX = pdfX + (tx[0] / rawNorm) * width;
    const pdfEndY = pdfY + (tx[1] / rawNorm) * width;
    const rawFontKey = (item as { fontName?: string }).fontName || 'Helvetica';
    const styleFontFamily = stylesMap[rawFontKey]?.fontFamily || '';
    const fontDescriptor = `${rawFontKey} ${styleFontFamily}`.trim();
    const { fontFamily, isBold, isItalic } = normalizeFontStyle(fontDescriptor);

    const [domX, baselineY] = viewport.convertToViewportPoint(pdfX, pdfY);
    const domY = Math.max(0, baselineY - fontSize * 0.85);

    let itemBg = '#ffffff';
    let itemFg = '#000000';
    if (colorSampler) {
      const sampled = colorSampler(domX, domY, width, Math.max(height, fontSize * 1.2));
      itemBg = sampled.bg;
      itemFg = sampled.fg;
    } else if (
      domY < 80 &&
      (item.str.toLowerCase().includes('statement') || item.str.toLowerCase().includes('invoice'))
    ) {
      itemBg = '#000000';
      itemFg = '#ffffff';
    }

    rawRuns.push({
      str: item.str,
      pdfX,
      pdfY,
      pdfEndX,
      pdfEndY,
      domX,
      domY,
      baselineDomY: baselineY,
      width,
      height,
      fontSize,
      fontFamily,
      fontName: rawFontKey,
      isBold,
      isItalic,
      color: itemFg,
      backgroundColor: itemBg,
      tx: [domTx[0], domTx[1], domTx[2], domTx[3], pdfX, pdfY],
    });
  }

  const groupedBlocks = groupRawTextRunsToBlocks(rawRuns, viewport.height, underlineSegments);

  return groupedBlocks.map((block, idx) => ({
    id: `text-${pageNumber}-${idx}`,
    pageIndex: pageNumber - 1,
    text: block.text,
    originalText: block.originalText,
    x: block.pdfX,
    y: block.pdfY,
    originalX: block.pdfX,
    originalY: block.pdfY,
    domX: block.domX,
    domY: block.domY,
    originalDomX: block.domX,
    originalDomY: block.domY,
    width: block.width,
    height: block.height,
    fontSize: block.fontSize,
    lineHeight: block.lineHeight,
    fontFamily: block.fontFamily,
    fontName: block.fontName,
    color: block.color,
    backgroundColor: block.backgroundColor,
    isBold: block.isBold,
    isItalic: block.isItalic,
    isUnderline: block.isUnderline,
    align: block.align,
    originalLines: block.originalLines,
  }));
}

function hexToRgb(hex: string) {
  const cleanHex = hex.replace('#', '');
  let r = 0, g = 0, b = 0;
  if (cleanHex.length === 3) {
    r = parseInt(cleanHex[0] + cleanHex[0], 16) / 255;
    g = parseInt(cleanHex[1] + cleanHex[1], 16) / 255;
    b = parseInt(cleanHex[2] + cleanHex[2], 16) / 255;
  } else if (cleanHex.length >= 6) {
    r = parseInt(cleanHex.substring(0, 2), 16) / 255;
    g = parseInt(cleanHex.substring(2, 4), 16) / 255;
    b = parseInt(cleanHex.substring(4, 6), 16) / 255;
  }
  return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
}

function decodeDataUrlBytes(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = /^data:([^;,]+)?(?:;charset=[^;,]+)?(;base64)?,(.*)$/is.exec(dataUrl);
  if (!match) return null;
  const mime = (match[1] || '').toLowerCase();
  const isBase64 = Boolean(match[2]);
  const payload = match[3] || '';

  if (isBase64) {
    const clean = payload.replace(/\s+/g, '');
    if (typeof atob === 'function') {
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return { mime, bytes };
    }
    if (typeof Buffer !== 'undefined') {
      return { mime, bytes: new Uint8Array(Buffer.from(clean, 'base64')) };
    }
  }

  const decoded = decodeURIComponent(payload);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) {
    bytes[i] = decoded.charCodeAt(i) & 0xff;
  }
  return { mime, bytes };
}

async function rasterizeDataUrlToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  return await new Promise<Uint8Array | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = Math.max(1, img.naturalWidth || img.width || 64);
        const h = Math.max(1, img.naturalHeight || img.height || 64);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(async (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          resolve(new Uint8Array(await blob.arrayBuffer()));
        }, 'image/png');
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function embedImageFromDataUrl(pdfDoc: PDFDocument, dataUrl: string, name?: string) {
  const decoded = decodeDataUrlBytes(dataUrl);
  let bytes: Uint8Array;
  let mime = decoded?.mime || '';

  if (decoded) {
    bytes = decoded.bytes;
  } else {
    const res = await fetch(dataUrl);
    bytes = new Uint8Array(await res.arrayBuffer());
  }

  const isPngMagic = bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpgMagic = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
  const lowerName = (name || '').toLowerCase();

  try {
    if (isPngMagic || mime === 'image/png' || lowerName.endsWith('.png')) {
      return await pdfDoc.embedPng(bytes);
    }
    if (isJpgMagic || mime === 'image/jpeg' || mime === 'image/jpg' || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      return await pdfDoc.embedJpg(bytes);
    }
  } catch {
    // Fall through to rasterization for non-standard or mislabeled image formats
  }

  const rasterPng = await rasterizeDataUrlToPngBytes(dataUrl);
  if (rasterPng) {
    return await pdfDoc.embedPng(rasterPng);
  }

  if (mime && mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/jpg') {
    throw new Error(`Image format ${mime} requires browser canvas rasterization`);
  }

  // Last attempt if raw bytes happened to be valid PNG or JPEG without magic match
  try {
    return await pdfDoc.embedPng(bytes);
  } catch {
    return await pdfDoc.embedJpg(bytes);
  }
}

/**
 * Export modified PDF with vector-preserving content stream purge, faithful font/style/align/underline
 * rendering, WinAnsi sanitization, center-pivot image rotation, and zIndex ordering.
 */
export async function exportModifiedPDF(
  originalBytes: Uint8Array,
  textModifications: Record<string, ExtractedTextItem>,
  annotations: AnnotationItem[],
  pageRotations: Record<number, number> = {},
  deletedPages: number[] = []
): Promise<Uint8Array> {
  const workingMods: Record<string, ExtractedTextItem> = { ...textModifications };
  const pdfDoc = await PDFDocument.load(originalBytes.slice(0));

  // Embed all 12 standard font variants
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helveticaOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const helveticaBoldOblique = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  const timesRoman = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const timesItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const timesBoldItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic);

  const courier = await pdfDoc.embedFont(StandardFonts.Courier);
  const courierBold = await pdfDoc.embedFont(StandardFonts.CourierBold);
  const courierOblique = await pdfDoc.embedFont(StandardFonts.CourierOblique);
  const courierBoldOblique = await pdfDoc.embedFont(StandardFonts.CourierBoldOblique);

  const getEmbeddedFont = (fontFamily: string, isBold: boolean, isItalic: boolean) => {
    const family = (fontFamily || '').toLowerCase();
    if (family.includes('times') || family.includes('serif')) {
      if (isBold && isItalic) return timesBoldItalic;
      if (isBold) return timesBold;
      if (isItalic) return timesItalic;
      return timesRoman;
    }
    if (family.includes('courier') || family.includes('mono')) {
      if (isBold && isItalic) return courierBoldOblique;
      if (isBold) return courierBold;
      if (isItalic) return courierOblique;
      return courier;
    }
    if (isBold && isItalic) return helveticaBoldOblique;
    if (isBold) return helveticaBold;
    if (isItalic) return helveticaOblique;
    return helvetica;
  };

  const pages = pdfDoc.getPages();

  // 1. Process True Redactions against tracked textModifications
  const redactions = annotations.filter((a): a is RectAnnotation => a.type === 'redact');
  for (const red of redactions) {
    const redLeft = red.domX;
    const redTop = red.domY;
    const redRight = red.domX + red.width;
    const redBottom = red.domY + red.height;

    for (const [id, item] of Object.entries(workingMods)) {
      if (item.pageIndex === red.pageIndex) {
        const itemRight = item.domX + item.width;
        const itemBottom = item.domY + item.height;
        if (
          redLeft <= itemRight &&
          redRight >= item.domX &&
          redTop <= itemBottom &&
          redBottom >= item.domY
        ) {
          workingMods[id] = { ...item, isDeleted: true, text: '' };
        }
      }
    }
  }

  const isTextItemDirty = (item: ExtractedTextItem): boolean => {
    const origDomX = item.originalDomX ?? item.domX;
    const origDomY = item.originalDomY ?? item.domY;
    const origFontSize = item.originalLines?.[0]?.fontSize ?? item.fontSize;
    return Boolean(
      item.isDeleted ||
        item.isModified ||
        item.text !== item.originalText ||
        item.domX !== origDomX ||
        item.domY !== origDomY ||
        item.fontSize !== origFontSize
    );
  };

  // 2. Vector-preserving content-stream purge per dirty page
  const dirtyItemsByPage = new Map<number, ExtractedTextItem[]>();
  for (const item of Object.values(workingMods)) {
    if (deletedPages.includes(item.pageIndex)) continue;
    if (!isTextItemDirty(item)) continue;
    const list = dirtyItemsByPage.get(item.pageIndex) ?? [];
    list.push(item);
    dirtyItemsByPage.set(item.pageIndex, list);
  }

  const redactionsByPage = new Map<number, RectAnnotation[]>();
  for (const red of redactions) {
    if (deletedPages.includes(red.pageIndex)) continue;
    const list = redactionsByPage.get(red.pageIndex) ?? [];
    list.push(red);
    redactionsByPage.set(red.pageIndex, list);
  }

  const dirtyPageIndices = new Set<number>([
    ...dirtyItemsByPage.keys(),
    ...redactionsByPage.keys(),
  ]);

  const modifiedItemsToDraw: Array<{ item: ExtractedTextItem; page: (typeof pages)[number] }> = [];

  for (const pageIdx of dirtyPageIndices) {
    const page = pages[pageIdx];
    if (!page) continue;

    const boxTx = getPageBoxTransform(page);
    const pageDim = {
      width: boxTx.viewportWidth,
      height: boxTx.viewportHeight,
      rotation: boxTx.rotation,
      cropBox: boxTx.cropBox,
    };

    const pageItems = dirtyItemsByPage.get(pageIdx) ?? [];
    const pageRedactions = redactionsByPage.get(pageIdx) ?? [];

    const targetBoxes: PurgeTargetBox[] = [];
    const itemBoxIndices = new Map<string, number[]>();

    for (const item of pageItems) {
      const indices: number[] = [];
      if (item.originalLines && item.originalLines.length > 0) {
        for (const line of item.originalLines) {
          const pdfEnd = domToPdfPoint(
            line.domX + line.width,
            line.domY + line.fontSize * 0.85,
            pageDim,
            boxTx.cropBox
          );
          indices.push(targetBoxes.length);
          targetBoxes.push({
            pdfX: line.pdfX,
            pdfY: line.pdfY,
            width: line.width,
            height: line.height,
            originalText: line.text,
            pdfEndX: line.pdfEndX ?? pdfEnd.x,
            pdfEndY: line.pdfEndY ?? pdfEnd.y,
          });
        }
      } else {
        const origPdfX = item.originalX ?? item.x;
        const origPdfY = item.originalY ?? item.y;
        const origDomX = item.originalDomX ?? item.domX;
        const origDomY = item.originalDomY ?? item.domY;
        const pdfEnd = domToPdfPoint(
          origDomX + item.width,
          origDomY + (item.fontSize || 12) * 0.85,
          pageDim,
          boxTx.cropBox
        );
        indices.push(targetBoxes.length);
        targetBoxes.push({
          pdfX: origPdfX,
          pdfY: origPdfY,
          width: item.width,
          height: item.height,
          originalText: item.originalText,
          pdfEndX: pdfEnd.x,
          pdfEndY: pdfEnd.y,
        });
      }
      itemBoxIndices.set(item.id, indices);
    }

    for (const red of pageRedactions) {
      const p1 = domToPdfPoint(red.domX, red.domY + red.height, pageDim, boxTx.cropBox);
      const p2 = domToPdfPoint(red.domX + red.width, red.domY, pageDim, boxTx.cropBox);
      targetBoxes.push({
        pdfX: Math.min(p1.x, p2.x),
        pdfY: Math.min(p1.y, p2.y),
        width: Math.abs(p2.x - p1.x),
        height: Math.abs(p2.y - p1.y),
        originalText: '',
      });
    }

    const purgeResult = await purgeMatchedTextOperators(pdfDoc, pageIdx, targetBoxes);
    const unmatchedSet = new Set(purgeResult.unmatchedIndices ?? []);

    // Fallback tight background rectangle ONLY for items whose original operators couldn't be matched/parsed
    for (const item of pageItems) {
      const indices = itemBoxIndices.get(item.id) ?? [];
      const anyMatched = !purgeResult.fallbackNeeded && indices.some((idx) => !unmatchedSet.has(idx));

      if (!anyMatched) {
        const origDomX = item.originalDomX ?? item.domX;
        const origDomY = item.originalDomY ?? item.domY;
        const fontSize = Math.max(6, item.fontSize || 12);
        const boxWidth = Math.max(item.width, 10);
        const boxHeight = Math.max(item.height || fontSize * 1.2, fontSize * 1.2);
        const effectiveBg = item.backgroundColor || (item.color === '#ffffff' ? '#000000' : '#ffffff');
        const bottomLeft = domToPdfPoint(
          Math.max(0, origDomX - 2),
          origDomY + boxHeight + 1,
          pageDim,
          boxTx.cropBox
        );

        page.drawRectangle({
          x: bottomLeft.x,
          y: bottomLeft.y,
          width: boxWidth + 4,
          height: boxHeight + 2,
          color: hexToRgb(effectiveBg),
          rotate: degrees(boxTx.rotation),
        });
      }

      if (!item.isDeleted && item.text && item.text.length > 0) {
        modifiedItemsToDraw.push({ item, page });
      }
    }
  }

  // 3. Draw updated ExtractedTextItems with faithful font, style, alignment, underline, and WinAnsi
  for (const { item, page } of modifiedItemsToDraw) {
    const boxTx = getPageBoxTransform(page);
    const pageDim = {
      width: boxTx.viewportWidth,
      height: boxTx.viewportHeight,
      rotation: boxTx.rotation,
      cropBox: boxTx.cropBox,
    };

    const font = getEmbeddedFont(item.fontFamily, item.isBold, item.isItalic);
    const textColor = hexToRgb(item.color || '#000000');
    const fontSize = Math.max(6, item.fontSize || 12);
    const lineStep = item.lineHeight || fontSize * 1.25;
    const boxWidth = Math.max(item.width || 0, 10);
    const align = item.align || 'left';

    const origDomX = item.originalDomX ?? item.domX;
    const origDomY = item.originalDomY ?? item.domY;
    const origFontSize = item.originalLines?.[0]?.fontSize ?? fontSize;
    const firstOrigLine = item.originalLines?.[0];
    const hasMinDomXOffset =
      firstOrigLine !== undefined && Math.abs(item.domX - firstOrigLine.domX) > 0.05;
    const geometryChanged =
      item.domX !== origDomX ||
      item.domY !== origDomY ||
      Math.abs(fontSize - origFontSize) > 0.05 ||
      item.x === undefined ||
      item.y === undefined ||
      hasMinDomXOffset;

    const baseAnchor = geometryChanged
      ? domToPdfPoint(item.domX, item.domY + fontSize * 0.85, pageDim, boxTx.cropBox)
      : { x: item.x, y: item.y };

    const rad = (boxTx.rotation * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    const lines = item.text.split('\n');
    lines.forEach((rawLine, idx) => {
      const safeLine = sanitizeToWinAnsi(rawLine);
      const textWidth = font.widthOfTextAtSize(safeLine, fontSize);
      const alignOffset =
        align === 'center'
          ? Math.max(0, (boxWidth - textWidth) / 2)
          : align === 'right'
            ? Math.max(0, boxWidth - textWidth)
            : 0;

      const lineX = baseAnchor.x + alignOffset * cosR + idx * lineStep * sinR;
      const lineY = baseAnchor.y + alignOffset * sinR - idx * lineStep * cosR;

      page.drawText(safeLine, {
        x: lineX,
        y: lineY,
        size: fontSize,
        font,
        color: textColor,
        rotate: degrees(boxTx.rotation),
      });

      if (item.isUnderline && safeLine.trim().length > 0) {
        const uDrop = fontSize * 0.14;
        const uStartX = lineX + uDrop * sinR;
        const uStartY = lineY - uDrop * cosR;
        const uEndX = uStartX + textWidth * cosR;
        const uEndY = uStartY + textWidth * sinR;

        page.drawLine({
          start: { x: uStartX, y: uStartY },
          end: { x: uEndX, y: uEndY },
          thickness: Math.max(0.6, fontSize * 0.065),
          color: textColor,
        });
      }
    });
  }

  // 4. Apply Page Rotations before placing Annotations so PageView post-rotation coordinates align
  for (const [pageIdxStr, rotation] of Object.entries(pageRotations)) {
    const pageIdx = parseInt(pageIdxStr, 10);
    if (pages[pageIdx]) {
      const currentRot = pages[pageIdx].getRotation().angle;
      pages[pageIdx].setRotation(degrees((currentRot + rotation) % 360));
    }
  }

  // 5. Process Annotations sorted by zIndex ?? arrayIndex
  const orderedAnnotations = annotations
    .map((ann, idx) => ({
      ann,
      idx,
      z: (ann as { zIndex?: number }).zIndex ?? idx,
    }))
    .sort((a, b) => (a.z !== b.z ? a.z - b.z : a.idx - b.idx));

  for (const { ann } of orderedAnnotations) {
    if (deletedPages.includes(ann.pageIndex)) continue;
    const page = pages[ann.pageIndex];
    if (!page) continue;

    const boxTx = getPageBoxTransform(page);
    const pageDim = {
      width: boxTx.viewportWidth,
      height: boxTx.viewportHeight,
      rotation: boxTx.rotation,
      cropBox: boxTx.cropBox,
    };

    if (ann.type === 'text') {
      const font = getEmbeddedFont(ann.fontFamily, ann.isBold, ann.isItalic);
      const textColor = hexToRgb(ann.color || '#000000');
      const fontSize = Math.max(6, ann.fontSize || 12);
      const lines = (ann.text || '').split('\n');
      const lineStep = fontSize * 1.25;
      const totalTextHeight = lines.length * lineStep;
      const boxWidth = Math.max(ann.width || 0, 10);
      const align = ann.align || 'left';

      if (ann.backgroundColor && ann.backgroundColor !== 'transparent') {
        const bgPos = domToPdfPoint(
          ann.domX - 2,
          ann.domY + totalTextHeight + 2,
          pageDim,
          boxTx.cropBox
        );
        page.drawRectangle({
          x: bgPos.x,
          y: bgPos.y,
          width: boxWidth + 4,
          height: totalTextHeight + 4,
          color: hexToRgb(ann.backgroundColor),
          rotate: degrees(boxTx.rotation),
        });
      }

      const rad = (boxTx.rotation * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);

      lines.forEach((rawLine, idx) => {
        const safeLine = sanitizeToWinAnsi(rawLine);
        const textWidth = font.widthOfTextAtSize(safeLine, fontSize);
        const alignOffset =
          align === 'center'
            ? Math.max(0, (boxWidth - textWidth) / 2)
            : align === 'right'
              ? Math.max(0, boxWidth - textWidth)
              : 0;

        const baselineDomY = ann.domY + fontSize * 0.85 + idx * lineStep;
        const pos = domToPdfPoint(ann.domX + alignOffset, baselineDomY, pageDim, boxTx.cropBox);

        page.drawText(safeLine, {
          x: pos.x,
          y: pos.y,
          size: fontSize,
          font,
          color: textColor,
          rotate: degrees(boxTx.rotation),
        });

        if (ann.isUnderline && safeLine.trim().length > 0) {
          const uDrop = fontSize * 0.14;
          const uStartX = pos.x + uDrop * sinR;
          const uStartY = pos.y - uDrop * cosR;
          const uEndX = uStartX + textWidth * cosR;
          const uEndY = uStartY + textWidth * sinR;
          page.drawLine({
            start: { x: uStartX, y: uStartY },
            end: { x: uEndX, y: uEndY },
            thickness: Math.max(0.6, fontSize * 0.065),
            color: textColor,
          });
        }
      });
    } else if (ann.type === 'whiteout' || ann.type === 'redact' || ann.type === 'highlight') {
      const pos = domToPdfPoint(ann.domX, ann.domY + ann.height, pageDim, boxTx.cropBox);
      const color =
        ann.type === 'whiteout'
          ? rgb(1, 1, 1)
          : ann.type === 'redact'
            ? rgb(0, 0, 0)
            : hexToRgb(ann.color || '#fef08a');
      const opacity = ann.type === 'highlight' ? 0.45 : 1.0;

      page.drawRectangle({
        x: pos.x,
        y: pos.y,
        width: ann.width,
        height: ann.height,
        color,
        opacity,
        rotate: degrees(boxTx.rotation),
      });
    } else if (ann.type === 'freehand-highlight' || ann.type === 'draw') {
      const isHighlight = ann.type === 'freehand-highlight';
      const color = hexToRgb(ann.color || (isHighlight ? '#fef08a' : '#2563eb'));
      const thickness = ann.strokeWidth || (isHighlight ? 14 : 3);
      const opacity = ann.opacity ?? (isHighlight ? 0.45 : 1.0);

      for (let i = 0; i < ann.points.length - 1; i++) {
        const p1 = domToPdfPoint(ann.points[i].x, ann.points[i].y, pageDim, boxTx.cropBox);
        const p2 = domToPdfPoint(ann.points[i + 1].x, ann.points[i + 1].y, pageDim, boxTx.cropBox);

        page.drawLine({
          start: p1,
          end: p2,
          thickness,
          color,
          opacity,
        });
      }
    } else if (ann.type === 'shape') {
      const strokeColor = hexToRgb(ann.strokeColor || '#2563eb');
      const opacity = ann.opacity ?? 1.0;

      if (ann.shapeType === 'rectangle') {
        const pos = domToPdfPoint(ann.domX, ann.domY + ann.height, pageDim, boxTx.cropBox);
        page.drawRectangle({
          x: pos.x,
          y: pos.y,
          width: ann.width,
          height: ann.height,
          borderColor: strokeColor,
          borderWidth: ann.strokeWidth || 2,
          color: ann.fillColor ? hexToRgb(ann.fillColor) : undefined,
          opacity,
          rotate: degrees(boxTx.rotation),
        });
      } else if (ann.shapeType === 'ellipse') {
        const center = domToPdfPoint(
          ann.domX + ann.width / 2,
          ann.domY + ann.height / 2,
          pageDim,
          boxTx.cropBox
        );
        const isRot90 = boxTx.rotation === 90 || boxTx.rotation === 270;
        page.drawEllipse({
          x: center.x,
          y: center.y,
          xScale: (isRot90 ? ann.height : ann.width) / 2,
          yScale: (isRot90 ? ann.width : ann.height) / 2,
          borderColor: strokeColor,
          borderWidth: ann.strokeWidth || 2,
          color: ann.fillColor ? hexToRgb(ann.fillColor) : undefined,
          opacity,
        });
      } else if (ann.shapeType === 'line' || ann.shapeType === 'arrow') {
        const startPt = domToPdfPoint(ann.domX, ann.domY, pageDim, boxTx.cropBox);
        const endPt = domToPdfPoint(ann.domX + ann.width, ann.domY + ann.height, pageDim, boxTx.cropBox);

        page.drawLine({
          start: startPt,
          end: endPt,
          thickness: ann.strokeWidth || 2,
          color: strokeColor,
          opacity,
        });

        if (ann.shapeType === 'arrow') {
          const angle = Math.atan2(endPt.y - startPt.y, endPt.x - startPt.x);
          const arrowLen = 12;
          const arrowAngle = Math.PI / 6;

          page.drawLine({
            start: endPt,
            end: {
              x: endPt.x - arrowLen * Math.cos(angle - arrowAngle),
              y: endPt.y - arrowLen * Math.sin(angle - arrowAngle),
            },
            thickness: ann.strokeWidth || 2,
            color: strokeColor,
            opacity,
          });
          page.drawLine({
            start: endPt,
            end: {
              x: endPt.x - arrowLen * Math.cos(angle + arrowAngle),
              y: endPt.y - arrowLen * Math.sin(angle + arrowAngle),
            },
            thickness: ann.strokeWidth || 2,
            color: strokeColor,
            opacity,
          });
        }
      }
    } else if (ann.type === 'signature' && ann.dataUrl) {
      try {
        const embeddedImage = await embedImageFromDataUrl(pdfDoc, ann.dataUrl);
        const pos = domToPdfPoint(ann.domX, ann.domY + ann.height, pageDim, boxTx.cropBox);
        page.drawImage(embeddedImage, {
          x: pos.x,
          y: pos.y,
          width: ann.width,
          height: ann.height,
          rotate: degrees(boxTx.rotation),
        });
      } catch (err) {
        console.warn('Skipped signature image embed:', err instanceof Error ? err.message : err);
      }
    } else if (ann.type === 'image' && ann.dataUrl) {
      try {
        const embeddedImage = await embedImageFromDataUrl(pdfDoc, ann.dataUrl, ann.name);
        const w = ann.width;
        const h = ann.height;
        const rotDeg = ann.rotation || 0;
        const netPdfRotDeg = boxTx.rotation - rotDeg;
        const theta = (netPdfRotDeg * Math.PI) / 180;
        const centerPdf = domToPdfPoint(ann.domX + w / 2, ann.domY + h / 2, pageDim, boxTx.cropBox);
        const drawX = centerPdf.x - (w / 2) * Math.cos(theta) + (h / 2) * Math.sin(theta);
        const drawY = centerPdf.y - (w / 2) * Math.sin(theta) - (h / 2) * Math.cos(theta);

        page.drawImage(embeddedImage, {
          x: drawX,
          y: drawY,
          width: w,
          height: h,
          opacity: ann.opacity !== undefined ? ann.opacity : 1.0,
          rotate: degrees(netPdfRotDeg),
        });
      } catch (err) {
        console.warn('Skipped image annotation embed:', err instanceof Error ? err.message : err);
      }
    } else if (ann.type === 'form-field') {
      try {
        const form = pdfDoc.getForm();
        const fp1 = domToPdfPoint(ann.domX, ann.domY + ann.height, pageDim, boxTx.cropBox);
        const fp2 = domToPdfPoint(ann.domX + ann.width, ann.domY, pageDim, boxTx.cropBox);
        const fieldBox = {
          x: Math.min(fp1.x, fp2.x),
          y: Math.min(fp1.y, fp2.y),
          width: Math.max(4, Math.abs(fp2.x - fp1.x)),
          height: Math.max(4, Math.abs(fp2.y - fp1.y)),
        };

        if (ann.fieldType === 'text') {
          const textField = form.createTextField(ann.name || `text_${ann.id}`);
          textField.setText(sanitizeToWinAnsi(String(ann.value || '')));
          textField.addToPage(page, {
            ...fieldBox,
            borderWidth: 1,
            borderColor: hexToRgb(ann.borderColor || '#cbd5e1'),
          });
        } else if (ann.fieldType === 'checkbox') {
          const checkBox = form.createCheckBox(ann.name || `check_${ann.id}`);
          if (ann.value === true || ann.value === 'true') {
            checkBox.check();
          }
          checkBox.addToPage(page, {
            ...fieldBox,
            borderWidth: 1,
            borderColor: hexToRgb(ann.borderColor || '#cbd5e1'),
          });
        } else if (ann.fieldType === 'dropdown') {
          const dropdown = form.createDropdown(ann.name || `drop_${ann.id}`);
          if (ann.options && ann.options.length > 0) {
            const safeOptions = ann.options.map((opt) => sanitizeToWinAnsi(String(opt)));
            dropdown.setOptions(safeOptions);
            if (ann.value && typeof ann.value === 'string') {
              const safeVal = sanitizeToWinAnsi(ann.value);
              if (safeOptions.includes(safeVal)) {
                dropdown.select(safeVal);
              }
            }
          }
          dropdown.addToPage(page, {
            ...fieldBox,
            borderWidth: 1,
            borderColor: hexToRgb(ann.borderColor || '#cbd5e1'),
          });
        }
      } catch (err) {
        console.error('Failed to embed interactive form field:', err);
      }
    }
  }

  // 6. Remove Deleted Pages
  const sortedDeleted = [...deletedPages].sort((a, b) => b - a);
  for (const delIdx of sortedDeleted) {
    if (delIdx >= 0 && delIdx < pdfDoc.getPageCount()) {
      pdfDoc.removePage(delIdx);
    }
  }

  return await pdfDoc.save();
}

/**
 * Utility: 100% Client-Side PDF Compression Engine
 */
export async function compressPDFDocument(
  originalBytes: Uint8Array,
  settings: { level: 'low' | 'medium' | 'extreme'; compressStreams?: boolean }
): Promise<{ compressedBytes: Uint8Array; originalSize: number; newSize: number; savedPercentage: number }> {
  const originalSize = originalBytes.byteLength;
  const pdfDoc = await PDFDocument.load(originalBytes.slice(0), {
    updateMetadata: false,
  });

  if (settings.level === 'extreme') {
    pdfDoc.setTitle('');
    pdfDoc.setAuthor('');
    pdfDoc.setSubject('');
    pdfDoc.setKeywords([]);
    pdfDoc.setProducer('PaperPDF Studio');
    pdfDoc.setCreator('PaperPDF Studio');
  }

  const compressedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 50,
  });

  const newSize = compressedBytes.byteLength;
  const savedPercentage = Math.max(0, Math.round(((originalSize - newSize) / originalSize) * 100));

  return {
    compressedBytes,
    originalSize,
    newSize,
    savedPercentage,
  };
}

/**
 * Utility: Batch Page Numbering & Header/Footer
 */
export async function applyPageNumbers(
  originalBytes: Uint8Array,
  pageNumbers: { enabled: boolean; format: string; position: string; fontSize: number; color: string }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalBytes.slice(0));
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

  for (let i = 0; i < totalPages; i++) {
    const page = pages[i];
    const { width, height } = page.getSize();

    if (pageNumbers && pageNumbers.enabled) {
      const currentNum = i + 1;
      const rawText = (pageNumbers.format || 'Page {n} of {total}')
        .replace(/\{n\}/g, String(currentNum))
        .replace(/\{total\}/g, String(totalPages));
      const text = sanitizeToWinAnsi(rawText);

      const fontSize = pageNumbers.fontSize || 10;
      const color = hexToRgb(pageNumbers.color || '#4b5563');
      const textWidth = helvetica.widthOfTextAtSize(text, fontSize);

      let x = width / 2 - textWidth / 2;
      let y = 25;

      if (pageNumbers.position === 'bottom-right') {
        x = width - textWidth - 30;
        y = 25;
      } else if (pageNumbers.position === 'bottom-left') {
        x = 30;
        y = 25;
      } else if (pageNumbers.position === 'top-right') {
        x = width - textWidth - 30;
        y = height - 30;
      }

      page.drawText(text, {
        x,
        y,
        size: fontSize,
        font: helvetica,
        color,
      });
    }
  }

  return await pdfDoc.save();
}

/**
 * Utility: Merge multiple PDFs into a single document
 */
export async function mergeMultiplePDFs(pdfByteList: Uint8Array[]): Promise<Uint8Array> {
  const mergedPdf = await PDFDocument.create();

  for (const bytes of pdfByteList) {
    const doc = await PDFDocument.load(bytes.slice(0));
    const copiedPages = await mergedPdf.copyPages(doc, doc.getPageIndices());
    copiedPages.forEach((page) => mergedPdf.addPage(page));
  }

  return await mergedPdf.save();
}

/**
 * Utility: Split PDF and extract selected pages
 */
export async function splitAndExtractPDF(originalBytes: Uint8Array, pageIndices: number[]): Promise<Uint8Array> {
  const sourcePdf = await PDFDocument.load(originalBytes.slice(0));
  const newPdf = await PDFDocument.create();

  const validIndices = pageIndices.filter((i) => i >= 0 && i < sourcePdf.getPageCount());
  const copiedPages = await newPdf.copyPages(sourcePdf, validIndices);
  copiedPages.forEach((page) => newPdf.addPage(page));

  return await newPdf.save();
}

/**
 * Create a pristine, high-fidelity sample PDF for instant testing
 */
export async function generateSampleInvoicePDF(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);

  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawRectangle({
    x: 0,
    y: 780,
    width: 595.28,
    height: 61.89,
    color: rgb(0.09, 0.09, 0.11),
  });

  page.drawText('PAPERPDF SYSTEMS INC.', {
    x: 40,
    y: 802,
    size: 14,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });

  page.drawText('CONFIDENTIAL / COMMERCIAL INVOICE', {
    x: 350,
    y: 802,
    size: 10,
    font: helvetica,
    color: rgb(0.63, 0.63, 0.69),
  });

  page.drawText('INVOICE NO:', { x: 40, y: 730, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('INV-2026-88941', { x: 120, y: 730, size: 10, font: helveticaBold, color: rgb(0.09, 0.09, 0.11) });

  page.drawText('ISSUE DATE:', { x: 40, y: 710, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('October 05, 2026', { x: 120, y: 710, size: 10, font: helvetica, color: rgb(0.09, 0.09, 0.11) });

  page.drawText('DUE DATE:', { x: 40, y: 690, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('November 04, 2026', { x: 120, y: 690, size: 10, font: helvetica, color: rgb(0.85, 0.2, 0.2) });

  page.drawText('BILLED TO:', { x: 350, y: 730, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('Acme Global Enterprises LLC', { x: 350, y: 710, size: 11, font: helveticaBold, color: rgb(0.09, 0.09, 0.11) });
  page.drawText('742 Evergreen Terrace, Suite 400', { x: 350, y: 695, size: 9, font: helvetica, color: rgb(0.3, 0.3, 0.35) });
  page.drawText('San Francisco, CA 94105, USA', { x: 350, y: 680, size: 9, font: helvetica, color: rgb(0.3, 0.3, 0.35) });

  page.drawRectangle({
    x: 40,
    y: 620,
    width: 515.28,
    height: 24,
    color: rgb(0.95, 0.95, 0.96),
  });

  page.drawText('DESCRIPTION', { x: 50, y: 628, size: 9, font: helveticaBold, color: rgb(0.2, 0.2, 0.25) });
  page.drawText('QTY', { x: 340, y: 628, size: 9, font: helveticaBold, color: rgb(0.2, 0.2, 0.25) });
  page.drawText('UNIT PRICE', { x: 400, y: 628, size: 9, font: helveticaBold, color: rgb(0.2, 0.2, 0.25) });
  page.drawText('TOTAL', { x: 500, y: 628, size: 9, font: helveticaBold, color: rgb(0.2, 0.2, 0.25) });

  const items = [
    { desc: 'Enterprise Platform License (Annual Tier 1)', qty: '1', rate: '$12,400.00', total: '$12,400.00', y: 590 },
    { desc: 'Dedicated High-Throughput PDF Worker Cluster', qty: '4', rate: '$1,200.00', total: '$4,800.00', y: 560 },
    { desc: 'Security Audit & Zero-Knowledge Encryption Setup', qty: '1', rate: '$3,500.00', total: '$3,500.00', y: 530 },
    { desc: '24/7 Dedicated Architectural Support SLA', qty: '12', rate: '$350.00', total: '$4,200.00', y: 500 },
  ];

  for (const row of items) {
    page.drawText(row.desc, { x: 50, y: row.y, size: 9.5, font: helvetica, color: rgb(0.1, 0.1, 0.12) });
    page.drawText(row.qty, { x: 345, y: row.y, size: 9.5, font: helvetica, color: rgb(0.1, 0.1, 0.12) });
    page.drawText(row.rate, { x: 400, y: row.y, size: 9.5, font: helvetica, color: rgb(0.1, 0.1, 0.12) });
    page.drawText(row.total, { x: 500, y: row.y, size: 9.5, font: helveticaBold, color: rgb(0.1, 0.1, 0.12) });

    page.drawLine({
      start: { x: 40, y: row.y - 12 },
      end: { x: 555.28, y: row.y - 12 },
      thickness: 0.5,
      color: rgb(0.88, 0.88, 0.9),
    });
  }

  page.drawText('SUBTOTAL:', { x: 380, y: 440, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('$24,900.00', { x: 490, y: 440, size: 10, font: helvetica, color: rgb(0.1, 0.1, 0.12) });

  page.drawText('DISCOUNT (10%):', { x: 380, y: 420, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('-$2,490.00', { x: 490, y: 420, size: 10, font: helvetica, color: rgb(0.15, 0.65, 0.3) });

  page.drawText('TAX (0.0%):', { x: 380, y: 400, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawText('$0.00', { x: 490, y: 400, size: 10, font: helvetica, color: rgb(0.1, 0.1, 0.12) });

  page.drawRectangle({
    x: 360,
    y: 365,
    width: 195.28,
    height: 25,
    color: rgb(0.15, 0.39, 0.92),
  });

  page.drawText('AMOUNT DUE (USD):', { x: 370, y: 374, size: 9.5, font: helveticaBold, color: rgb(1, 1, 1) });
  page.drawText('$22,410.00', { x: 485, y: 374, size: 11, font: helveticaBold, color: rgb(1, 1, 1) });

  page.drawText('PAYMENT TERMS & INSTRUCTIONS', { x: 40, y: 320, size: 9, font: helveticaBold, color: rgb(0.2, 0.2, 0.25) });
  page.drawText('Payment is required within 30 days of invoice date via ACH/Wire Transfer.', { x: 40, y: 305, size: 8.5, font: helvetica, color: rgb(0.4, 0.4, 0.45) });
  page.drawText('Routing Transit Number: 021000021 | Account No: 98741029410 | SWIFT: PAPERPDF33', { x: 40, y: 290, size: 8.5, font: helvetica, color: rgb(0.4, 0.4, 0.45) });

  page.drawText('AUTHORIZED SIGNATURE:', { x: 40, y: 160, size: 9, font: helveticaBold, color: rgb(0.44, 0.44, 0.49) });
  page.drawLine({
    start: { x: 40, y: 110 },
    end: { x: 240, y: 110 },
    thickness: 1,
    color: rgb(0.3, 0.3, 0.35),
  });
  page.drawText('Jonathan Vance, Chief Financial Officer', { x: 40, y: 95, size: 8.5, font: helvetica, color: rgb(0.4, 0.4, 0.45) });

  page.drawText(sanitizeToWinAnsi('Page 1 of 1 — Generated securely with PaperPDF Core Engine'), {
    x: 160,
    y: 35,
    size: 8,
    font: helvetica,
    color: rgb(0.65, 0.65, 0.7),
  });

  return await doc.save();
}
