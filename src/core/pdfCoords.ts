import type { PDFPage } from 'pdf-lib';
import type { ExtractedTextItem, PageDimension } from '../types/pdf';

export interface PageCropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageBoxTransform {
  cropBox: PageCropBox;
  mediaBox: PageCropBox;
  rotation: number;
  viewportWidth: number;
  viewportHeight: number;
}

const WINANSI_EXTRA_CODEPOINTS = new Set<number>([
  0x20ac, // €
  0x201a, // ‚
  0x0192, // ƒ
  0x201e, // „
  0x2020, // †
  0x2021, // ‡
  0x02c6, // ˆ
  0x2030, // ‰
  0x0160, // Š
  0x2039, // ‹
  0x0152, // Œ
  0x017d, // Ž
  0x02dc, // ˜
  0x2122, // ™
  0x0161, // š
  0x203a, // ›
  0x0153, // œ
  0x017e, // ž
  0x0178, // Ÿ
]);

function isWinAnsiCodePoint(cp: number): boolean {
  if (cp === 0x0a) return true;
  if (cp >= 0x20 && cp <= 0x7e) return true;
  if (cp >= 0xa1 && cp <= 0xff && cp !== 0xad) return true;
  return WINANSI_EXTRA_CODEPOINTS.has(cp);
}

/**
 * Normalize common Unicode punctuation/currency symbols to WinAnsi equivalents
 * and safely sanitize any remaining unencodable codepoints so pdf-lib StandardFonts never throw.
 */
export function sanitizeToWinAnsi(text: string): string {
  if (!text) return '';

  const normalized = text
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2022\u00B7]/g, '*')
    .replace(/[\u200B-\u200F\uFEFF\u00AD]/g, '');

  let out = '';
  for (const ch of normalized) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;

    if (isWinAnsiCodePoint(cp)) {
      out += ch;
      continue;
    }

    // Attempt ASCII base extraction for Latin diacritics (e.g. č -> c, ā -> a)
    const stripped = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    let mapped = '';
    for (const baseCh of stripped) {
      const baseCp = baseCh.codePointAt(0);
      if (baseCp !== undefined && isWinAnsiCodePoint(baseCp)) {
        mapped += baseCh;
      }
    }

    if (mapped.length > 0) {
      out += mapped;
    } else if (cp >= 0x20) {
      out += '?';
    }
  }

  return out;
}

export function normalizePageRotation(angle: number): number {
  const mod = ((Math.round(angle) % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

export function getPageBoxTransform(page: PDFPage): PageBoxTransform {
  const mediaBox = page.getMediaBox();
  const cropBox = page.getCropBox();
  const rotation = normalizePageRotation(page.getRotation().angle);
  const isRotated90 = rotation === 90 || rotation === 270;

  return {
    cropBox,
    mediaBox,
    rotation,
    viewportWidth: isRotated90 ? cropBox.height : cropBox.width,
    viewportHeight: isRotated90 ? cropBox.width : cropBox.height,
  };
}

/**
 * Convert unzoomed upright DOM coordinates (origin top-left of visible CropBox)
 * into raw PDF user-space coordinates, accounting for CropBox offsets and inherent /Rotate.
 */
export function domToPdfPoint(
  domX: number,
  domY: number,
  pageDim: Pick<PageDimension, 'width' | 'height' | 'rotation' | 'cropBox'>,
  cropBoxOverride?: PageCropBox
): { x: number; y: number } {
  const rot = normalizePageRotation(pageDim.rotation || 0);
  const isRotated90 = rot === 90 || rot === 270;

  const cropBox: PageCropBox = cropBoxOverride ?? pageDim.cropBox ?? {
    x: 0,
    y: 0,
    width: isRotated90 ? pageDim.height : pageDim.width,
    height: isRotated90 ? pageDim.width : pageDim.height,
  };

  const cx = cropBox.x;
  const cy = cropBox.y;
  const cw = cropBox.width;
  const ch = cropBox.height;

  let pdfX: number;
  let pdfY: number;

  if (rot === 90) {
    pdfX = cx + domY;
    pdfY = cy + domX;
  } else if (rot === 180) {
    pdfX = cx + cw - domX;
    pdfY = cy + domY;
  } else if (rot === 270) {
    pdfX = cx + cw - domY;
    pdfY = cy + ch - domX;
  } else {
    pdfX = cx + domX;
    pdfY = cy + ch - domY;
  }

  return {
    x: Math.round(pdfX * 100) / 100,
    y: Math.round(pdfY * 100) / 100,
  };
}

/**
 * Keep PDF baseline coordinates synchronized with DOM box (domX, domY) and fontSize.
 * Uses baselineDomY = domY + fontSize * 0.85 so fontSize growth pushes text downward consistently.
 */
export function syncTextItemPdfCoords(
  item: Pick<ExtractedTextItem, 'domX' | 'domY' | 'fontSize'>,
  pageDim: Pick<PageDimension, 'width' | 'height' | 'rotation' | 'cropBox'>
): Pick<ExtractedTextItem, 'x' | 'y'> {
  const fontSize = Math.max(6, item.fontSize || 12);
  const baselineDomY = item.domY + fontSize * 0.85;
  return domToPdfPoint(item.domX, baselineDomY, pageDim, pageDim.cropBox);
}
