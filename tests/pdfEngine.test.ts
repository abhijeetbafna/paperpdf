import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  loadPDFDocument,
  extractPageTextItems,
  exportModifiedPDF,
  applyPageNumbers,
  generateSampleInvoicePDF,
} from '../src/core/pdfEngine';
import { syncTextItemPdfCoords } from '../src/core/pdfCoords';
import { injectSearchableOcrTextLayer } from '../src/core/ocrEngine';
import type { ExtractedTextItem, ImageAnnotation, TextAnnotation } from '../src/types/pdf';

// Minimal valid 1x1 red PNG as base64 data URL
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

describe('pdfEngine', () => {
  it('generateSampleInvoicePDF uses PAPERPDF33 and never LEXUS33', async () => {
    const bytes = await generateSampleInvoicePDF();
    const { pdfDoc } = await loadPDFDocument(bytes);
    const items = await extractPageTextItems(pdfDoc, 1);
    const joined = items.map((i) => i.text).join('\n');
    assert.ok(joined.includes('PAPERPDF33'), 'Sample invoice must contain PAPERPDF33');
    assert.ok(!joined.includes('LEXUS33'), 'Sample invoice must not contain LEXUS33');
  });

  it('extracts grouped lines, paragraphs, and vector underlines', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    page.drawText('First line of a grouped prose paragraph here.', { x: 50, y: 700, size: 12, font });
    page.drawText('Second line of the same prose paragraph.', { x: 50, y: 685, size: 12, font });

    page.drawText('Underlined Header', { x: 50, y: 620, size: 14, font });
    page.drawLine({ start: { x: 50, y: 618 }, end: { x: 165, y: 618 }, thickness: 1 });

    const bytes = await doc.save();
    const { pdfDoc } = await loadPDFDocument(bytes);
    const items = await extractPageTextItems(pdfDoc, 1);

    const para = items.find((i) => i.text.includes('First line'));
    assert.ok(para, 'Paragraph block should be extracted');
    assert.ok(para.text.includes('Second line'), 'Consecutive prose lines should merge');
    assert.ok(para.originalLines && para.originalLines.length === 2, 'Should preserve originalLines');

    const underlined = items.find((i) => i.text.includes('Underlined Header'));
    assert.ok(underlined, 'Underlined header should be extracted');
    assert.equal(underlined.isUnderline, true, 'Underline stroke should be detected');
  });

  it('preserves vector content and round-trips edited text (styles, align, underline, WinAnsi)', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    page.drawText('Replace Target Line', { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) });
    page.drawText('Untouched Vector Text', { x: 50, y: 650, size: 12, font, color: rgb(0, 0, 0) });
    page.drawText('Delete Me Completely', { x: 50, y: 600, size: 12, font, color: rgb(0, 0, 0) });

    const originalBytes = await doc.save();
    const { pdfDoc } = await loadPDFDocument(originalBytes);
    const extracted = await extractPageTextItems(pdfDoc, 1);

    const replaceItem = extracted.find((i) => i.text.includes('Replace Target Line'));
    const deleteItem = extracted.find((i) => i.text.includes('Delete Me Completely'));
    assert.ok(replaceItem && deleteItem);

    const mods: Record<string, ExtractedTextItem> = {
      [replaceItem.id]: {
        ...replaceItem,
        text: 'Total ₹1,500 — Paid',
        fontFamily: 'Times-Roman',
        isBold: true,
        isItalic: true,
        isUnderline: true,
        align: 'right',
        color: '#dc2626',
        isModified: true,
      },
      [deleteItem.id]: {
        ...deleteItem,
        text: '',
        isDeleted: true,
        isModified: true,
      },
    };

    const exportedBytes = await exportModifiedPDF(originalBytes, mods, []);

    // Verify no whole-page raster image XObject was injected for untouched page preservation
    const exportedPdfLib = await PDFDocument.load(exportedBytes);
    const exportedPage = exportedPdfLib.getPages()[0];
    const xObjects = exportedPage.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    assert.equal(xObjects ? xObjects.entries().length : 0, 0, 'Vector page should not be replaced by a full-page raster image');

    // Reload exported PDF and verify text content
    const { pdfDoc: reloadedDoc } = await loadPDFDocument(exportedBytes);
    const reloadedItems = await extractPageTextItems(reloadedDoc, 1);
    const allText = reloadedItems.map((i) => i.text).join('\n');

    assert.ok(!allText.includes('Replace Target Line'), 'Old replaced text must be purged');
    assert.ok(!allText.includes('Delete Me Completely'), 'Deleted text must be purged');
    assert.ok(allText.includes('Untouched Vector Text'), 'Untouched text must remain intact');
    assert.ok(allText.includes('Rs.1,500'), 'Non-WinAnsi ₹ should normalize to Rs.');
  });

  it('handles CropBox + /Rotate 90 pages and syncTextItemPdfCoords downward fontSize growth', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([500, 700]);
    page.setCropBox(40, 80, 320, 440);
    page.setRotation(degrees(90));
    const font = await doc.embedFont(StandardFonts.Courier);
    // Upright text on Rotate 90 page
    page.drawText('RotatedCropText', { x: 160, y: 200, size: 12, font, rotate: degrees(90) });

    const originalBytes = await doc.save();
    const { pdfDoc, pageDimensions } = await loadPDFDocument(originalBytes);
    assert.ok(pageDimensions[0].cropBox, 'pageDimensions should include cropBox');
    assert.equal(pageDimensions[0].rotation, 90);

    const extracted = await extractPageTextItems(pdfDoc, 1);
    const item = extracted.find((i) => i.text.includes('RotatedCropText'));
    assert.ok(item, 'Should extract upright text on rotated/cropped page');

    // Grow fontSize and sync PDF coords
    const grownFontSize = 24;
    const synced = syncTextItemPdfCoords({ domX: item.domX, domY: item.domY, fontSize: grownFontSize }, pageDimensions[0]);
    assert.notEqual(synced.x, item.x, 'Growing fontSize on Rotate 90 should shift baseline PDF X downward in DOM');

    const mods: Record<string, ExtractedTextItem> = {
      [item.id]: {
        ...item,
        text: 'UpdatedRotated',
        fontFamily: 'Courier',
        isBold: true,
        isItalic: true,
        fontSize: grownFontSize,
        x: synced.x,
        y: synced.y,
        isModified: true,
      },
    };

    const exportedBytes = await exportModifiedPDF(originalBytes, mods, []);
    const { pdfDoc: reloadedDoc } = await loadPDFDocument(exportedBytes);
    const reloadedItems = await extractPageTextItems(reloadedDoc, 1);
    const allText = reloadedItems.map((i) => i.text).join('\n');

    assert.ok(!allText.includes('RotatedCropText'), 'Old rotated text should be purged');
    assert.ok(allText.includes('UpdatedRotated'), 'Updated rotated text should be present');
  });

  it('exports added text, rotated images, zIndex order, AcroForm non-WinAnsi, and page numbers safely', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    const originalBytes = await doc.save();

    const textAnn: TextAnnotation = {
      id: 'txt-1',
      type: 'text',
      pageIndex: 0,
      x: 100,
      y: 680,
      domX: 100,
      domY: 100,
      width: 200,
      height: 24,
      text: 'Added ₹500 — Note',
      fontSize: 14,
      fontFamily: 'Courier',
      color: '#150f23',
      isBold: false,
      isItalic: true,
      isUnderline: true,
      align: 'center',
    };

    const imgAnn: ImageAnnotation = {
      id: 'img-1',
      type: 'image',
      pageIndex: 0,
      domX: 150,
      domY: 250,
      width: 100,
      height: 60,
      dataUrl: TINY_PNG_DATA_URL,
      name: 'logo.png',
      opacity: 0.85,
      rotation: 90,
      zIndex: 2,
    };

    const svgImgAnn: ImageAnnotation = {
      id: 'img-svg',
      type: 'image',
      pageIndex: 0,
      domX: 50,
      domY: 250,
      width: 40,
      height: 40,
      dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>').toString('base64'),
      name: 'vector.svg',
      opacity: 1,
      rotation: 0,
      zIndex: 1,
    };

    const exportedBytes = await exportModifiedPDF(originalBytes, {}, [
      textAnn,
      imgAnn,
      svgImgAnn,
      {
        id: 'ff-1',
        type: 'form-field',
        pageIndex: 0,
        fieldType: 'text',
        name: 'Amount',
        value: '₹999',
        domX: 100,
        domY: 400,
        width: 120,
        height: 24,
        fontSize: 12,
        color: '#000000',
      },
      {
        id: 'ff-2',
        type: 'form-field',
        pageIndex: 0,
        fieldType: 'dropdown',
        name: 'Currency',
        value: '₹ INR',
        options: ['₹ INR', '$ USD — US'],
        domX: 100,
        domY: 440,
        width: 120,
        height: 24,
        fontSize: 12,
        color: '#000000',
      },
    ]);

    // Verify valid PNG image was embedded as an XObject on the exported page
    const exportedPdfLib = await PDFDocument.load(exportedBytes);
    const xObjects = exportedPdfLib.getPages()[0].node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    assert.ok(xObjects && xObjects.entries().length >= 1, 'PNG ImageAnnotation must embed an Image XObject');

    const numberedBytes = await applyPageNumbers(exportedBytes, {
      enabled: true,
      format: 'Page {n} of {total} — ₹',
      position: 'bottom-center',
      fontSize: 10,
      color: '#150f23',
    });

    const { pdfDoc } = await loadPDFDocument(numberedBytes);
    const items = await extractPageTextItems(pdfDoc, 1);
    const allText = items.map((i) => i.text).join('\n');
    assert.ok(allText.includes('Added Rs.500 - Note'));
    assert.ok(allText.includes('Page 1 of 1 - Rs.'));
  });

  it('keeps centered/right-aligned multi-line block centered when Line 0 is shorter than Line 1', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    // Line 0 short ("Hi") centered at X=250; Line 1 wider ("Much Longer Centered Line") centered at X=250
    const w0 = font.widthOfTextAtSize('Hi', 12);
    const w1 = font.widthOfTextAtSize('Much Longer Centered Line', 12);
    page.drawText('Hi', { x: 250 - w0 / 2, y: 700, size: 12, font });
    page.drawText('Much Longer Centered Line', { x: 250 - w1 / 2, y: 685, size: 12, font });

    const originalBytes = await doc.save();
    const { pdfDoc } = await loadPDFDocument(originalBytes);
    const items = await extractPageTextItems(pdfDoc, 1);
    const block = items.find((i) => i.text.includes('Much Longer Centered Line'));
    assert.ok(block);
    assert.equal(block.align, 'center');

    const exportedBytes = await exportModifiedPDF(
      originalBytes,
      {
        [block.id]: {
          ...block,
          text: 'Yo\nMuch Longer Centered Line',
          isModified: true,
        },
      },
      []
    );

    const { pdfDoc: reloadedDoc } = await loadPDFDocument(exportedBytes);
    const reloaded = await extractPageTextItems(reloadedDoc, 1);
    const reBlock = reloaded.find((i) => i.text.includes('Much Longer Centered Line'));
    assert.ok(reBlock);
    const originalCenter = block.domX + block.width / 2;
    const exportedCenter = reBlock.domX + reBlock.width / 2;
    assert.ok(
      Math.abs(exportedCenter - originalCenter) < 3,
      `Exported centered block center (${exportedCenter}) should match original (${originalCenter})`
    );
  });

  it('sanitizes non-WinAnsi glyphs in injectSearchableOcrTextLayer', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    const bytes = await doc.save();

    const out = await injectSearchableOcrTextLayer(bytes, [
      {
        pageNumber: 1,
        pageIndex: 0,
        text: 'Total ₹500 — Paid',
        confidence: 95,
        lines: [],
        words: [
          { text: '₹500', confidence: 95, bbox: { x0: 50, y0: 100, x1: 90, y1: 115 } },
          { text: '—', confidence: 95, bbox: { x0: 95, y0: 100, x1: 105, y1: 115 } },
        ],
        pageWidth: 600,
        pageHeight: 800,
      },
    ]);

    const { pdfDoc } = await loadPDFDocument(out);
    const items = await extractPageTextItems(pdfDoc, 1);
    const joined = items.map((i) => i.text).join(' ');
    assert.ok(joined.includes('Rs.500'));
  });

  it('exports annotations on user-rotated pages (pageRotations: { 0: 90 }) at matching rotated coords', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]); // portrait 600x800 -> rotated 90 becomes 800x600
    const bytes = await doc.save();

    const textAnn: TextAnnotation = {
      id: 'rot-txt',
      type: 'text',
      pageIndex: 0,
      x: 100,
      y: 500,
      domX: 100,
      domY: 100,
      width: 150,
      height: 20,
      text: 'RotatedPageNote',
      fontSize: 12,
      fontFamily: 'Helvetica',
      color: '#000000',
      isBold: false,
      isItalic: false,
      align: 'left',
    };

    const exported = await exportModifiedPDF(bytes, {}, [textAnn], { 0: 90 });
    const { pdfDoc, pageDimensions } = await loadPDFDocument(exported);
    assert.equal(pageDimensions[0].rotation, 90);
    assert.equal(pageDimensions[0].width, 800);
    assert.equal(pageDimensions[0].height, 600);

    const items = await extractPageTextItems(pdfDoc, 1);
    const found = items.find((i) => i.text.includes('RotatedPageNote'));
    assert.ok(found, 'TextAnnotation must appear on user-rotated page');
    assert.ok(
      Math.abs(found.domX - 100) < 3 && Math.abs(found.domY - 100) < 5,
      `Expected domX~100, domY~100 on rotated page, got (${found.domX}, ${found.domY})`
    );
  });
});
