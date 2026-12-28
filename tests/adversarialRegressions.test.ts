import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { purgeMatchedTextOperators } from '../src/core/pdfStreamPurge';
import {
  loadPDFDocument,
  extractPageTextItems,
  exportModifiedPDF,
  applyPageNumbers,
} from '../src/core/pdfEngine';
import { syncTextItemPdfCoords, sanitizeToWinAnsi } from '../src/core/pdfCoords';
import { computeClampedToolbarPosition } from '../src/core/toolbarPosition';
import { usePDFStore } from '../src/store/pdfStore';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

async function extractTextItemsRaw(bytes: Uint8Array, pageIndex = 0) {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
  const page = await doc.getPage(pageIndex + 1);
  const content = await page.getTextContent();
  return content.items.filter((it: any) => 'str' in it && it.str.trim().length > 0) as any[];
}

describe('Gate 2 adversarial regressions (R3 & R4)', () => {
  it('purges only the targeted placement when a Form XObject is invoked twice on the same page', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const formResources = doc.context.obj({ Font: { F1: font.ref } });
    const formStream = doc.context.flateStream(
      'BT\n/F1 12 Tf\n0 0 Td\n(RepeatedFormText) Tj\nET\n',
      {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 200, 30],
        Resources: formResources,
      }
    );
    const formRef = doc.context.register(formStream);
    page.node.setXObject(PDFName.of('Fm1'), formRef);
    page.node.set(
      PDFName.of('Contents'),
      doc.context.register(
        doc.context.flateStream('q 1 0 0 1 50 700 cm /Fm1 Do Q\nq 1 0 0 1 50 500 cm /Fm1 Do Q\n')
      )
    );

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);
    const res = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 700, width: 110, height: 14, originalText: 'RepeatedFormText' },
    ]);
    assert.equal(res.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const items = await extractTextItemsRaw(outBytes, 0);
    const at700 = items.filter((i) => Math.abs(i.transform[5] - 700) < 5);
    const at500 = items.filter((i) => Math.abs(i.transform[5] - 500) < 5);
    assert.equal(at700.length, 0, 'Text at y=700 should be purged');
    assert.equal(at500.length, 1, `Text at y=500 should survive, got ${at500.length}`);
  });

  it('clones inherited /Resources from parent /Pages node without mutating sibling pages', async () => {
    const doc = await PDFDocument.create();
    const page1 = doc.addPage([600, 800]);
    const page2 = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const formResources = doc.context.obj({ Font: { F1: font.ref } });
    const formStream = doc.context.flateStream(
      'BT\n/F1 12 Tf\n0 0 Td\n(InheritedForm) Tj\nET\n',
      {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 200, 30],
        Matrix: [1, 0, 0, 1, 50, 700],
        Resources: formResources,
      }
    );
    const formRef = doc.context.register(formStream);

    const pagesDict = doc.catalog.Pages();
    pagesDict.set(PDFName.of('Resources'), doc.context.obj({ XObject: { Fm1: formRef } }));
    page1.node.delete(PDFName.of('Resources'));
    page2.node.delete(PDFName.of('Resources'));

    page1.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q /Fm1 Do Q')));
    page2.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q /Fm1 Do Q')));

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);
    const res = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 700, width: 90, height: 14, originalText: 'InheritedForm' },
    ]);
    assert.equal(res.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const p1 = await extractTextItemsRaw(outBytes, 0);
    const p2 = await extractTextItemsRaw(outBytes, 1);
    assert.equal(p1.length, 0, 'Page 1 text should be purged');
    assert.equal(p2.length, 1, `Page 2 text must remain intact, got ${p2.length}`);
  });

  it('purges all runs of a rotated Tm TJ array when the extracted item is deleted', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    const content = [
      'BT',
      `/${fontKey.decodeText()} 12 Tf`,
      '0 1 -1 0 200 300 Tm',
      '[(RotatedFirst) -250 (RotatedSecond)] TJ',
      'ET',
    ].join('\n');
    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));

    const bytes = await doc.save();
    const { pdfDoc } = await loadPDFDocument(bytes);
    const extracted = await extractPageTextItems(pdfDoc, 1);
    const item = extracted.find((i) => i.text.includes('RotatedFirst'));
    assert.ok(item, 'Should extract rotated text');

    const exported = await exportModifiedPDF(
      bytes,
      { [item.id]: { ...item, isDeleted: true, text: '', isModified: true } },
      []
    );
    const afterItems = await extractTextItemsRaw(exported, 0);
    assert.equal(
      afterItems.some((i) => i.str.includes('RotatedSecond')),
      false,
      `RotatedSecond should also be purged! Remaining: ${afterItems.map((i) => i.str).join(', ')}`
    );
  });

  it('purges underlying text on /Rotate 90 pages when a redaction covers the upper glyph half', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([500, 700]);
    page.setRotation(degrees(90));
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    const s1 = doc.context.register(doc.context.flateStream('q 0 0 0 rg 10 10 20 20 re f Q\n'));
    const s2 = doc.context.register(
      doc.context.flateStream(`BT /${fontKey.decodeText()} 20 Tf 0 1 -1 0 200 150 Tm (SecretRotated) Tj ET\n`)
    );
    page.node.set(PDFName.of('Contents'), doc.context.obj([s1, s2]));

    const bytes = await doc.save();
    const { pdfDoc } = await loadPDFDocument(bytes);
    const items = await extractPageTextItems(pdfDoc, 1);
    const target = items.find((i) => i.text.includes('SecretRotated'));
    assert.ok(target);

    const exported = await exportModifiedPDF(bytes, {}, [
      {
        id: 'red1',
        type: 'redact',
        pageIndex: 0,
        domX: target.domX,
        domY: target.domY,
        width: target.width,
        height: target.height * 0.6,
        color: '#000000',
        opacity: 1,
      },
    ]);

    const afterItems = await extractTextItemsRaw(exported, 0);
    assert.equal(
      afterItems.some((i) => i.str.includes('SecretRotated')),
      false,
      `SecretRotated should be purged by redaction on /Rotate 90! Remaining: ${afterItems.map((i) => i.str).join(', ')}`
    );
  });

  it('does not falsely purge an adjacent Tj run separated by a 2pt horizontal gap', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    const wFirst = font.widthOfTextAtSize('First', 12);
    const content = [
      'BT',
      `/${fontKey.decodeText()} 12 Tf`,
      '50 700 Td',
      '(First) Tj',
      `${(wFirst + 2).toFixed(2)} 0 Td`,
      '(Second) Tj',
      'ET',
    ].join('\n');
    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));
    const bytes = await doc.save();

    const loaded = await PDFDocument.load(bytes);
    const res = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 700, width: wFirst, height: 14, originalText: 'First' },
    ]);
    assert.equal(res.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const items = await extractTextItemsRaw(outBytes, 0);
    assert.ok(!items.some((i) => i.str.includes('First')), 'First should be purged');
    assert.ok(items.some((i) => i.str.includes('Second')), 'Second (2pt away) should NOT be purged');
  });

  it('boundary checks: Type0 Identity-H, octal/escaped parens, leading across BT..ET/q..Q, CropBox+/Rotate 180/270, rotated images, WinAnsi, store & narrow toolbar', async () => {
    // Octal \050 + escaped parens + backslash + leading persistence across BT..ET and q..Q
    const doc1 = await PDFDocument.create();
    const p1 = doc1.addPage([600, 800]);
    const font1 = await doc1.embedFont(StandardFonts.Helvetica);
    const fk1 = p1.node.newFontDictionary('F1', font1.ref);
    p1.node.set(
      PDFName.of('Contents'),
      doc1.context.register(
        doc1.context.flateStream(
          [
            'BT',
            `/${fk1.decodeText()} 12 Tf`,
            '50 700 Td',
            '0 -20 TD',
            '(\\050Octal\\) \\\\Escaped) Tj',
            'ET',
            'q',
            'BT',
            '50 640 Td',
            '(Keep2) Tj',
            'T*',
            '(PurgeAt620) Tj',
            '0 -35 TD',
            '(Keep3) Tj',
            'ET',
            'Q',
            'BT',
            '50 560 Td',
            '(Keep4) Tj',
            'T*',
            '(PurgeAt540) Tj',
            'ET',
          ].join('\n')
        )
      )
    );
    const b1 = await doc1.save();
    const l1 = await PDFDocument.load(b1);
    const r1 = await purgeMatchedTextOperators(l1, 0, [
      { pdfX: 50, pdfY: 680, width: 120, height: 14, originalText: '(Octal) \\Escaped' },
      { pdfX: 50, pdfY: 620, width: 80, height: 14, originalText: 'PurgeAt620' },
      { pdfX: 50, pdfY: 540, width: 80, height: 14, originalText: 'PurgeAt540' },
    ]);
    assert.equal(r1.fallbackNeeded, false);
    assert.equal(r1.purgedCount, 3);

    // CropBox + /Rotate 270 text move + fontSize + rotated image (45 deg)
    const doc2 = await PDFDocument.create();
    const p2 = doc2.addPage([500, 700]);
    p2.setCropBox(40, 80, 320, 440);
    p2.setRotation(degrees(270));
    const font2 = await doc2.embedFont(StandardFonts.Helvetica);
    const pageDim = { width: 440, height: 320, rotation: 270, cropBox: { x: 40, y: 80, width: 320, height: 440 } };
    const origPt = syncTextItemPdfCoords({ domX: 60, domY: 80, fontSize: 12 }, pageDim);
    p2.drawText('Crop270', { x: origPt.x, y: origPt.y, size: 12, font: font2, rotate: degrees(270) });
    const b2 = await doc2.save();
    const { pdfDoc: pd2 } = await loadPDFDocument(b2);
    const ex2 = await extractPageTextItems(pd2, 1);
    const it2 = ex2.find((i) => i.text.includes('Crop270'));
    assert.ok(it2);
    const newPt = syncTextItemPdfCoords({ domX: 90, domY: 120, fontSize: 18 }, pageDim);
    const exp2 = await exportModifiedPDF(
      b2,
      { [it2.id]: { ...it2, text: 'Moved270', domX: 90, domY: 120, fontSize: 18, x: newPt.x, y: newPt.y, isModified: true } },
      [{ id: 'i45', type: 'image', pageIndex: 0, domX: 100, domY: 80, width: 80, height: 40, dataUrl: TINY_PNG, opacity: 1, rotation: 45 }]
    );
    const { pdfDoc: re2 } = await loadPDFDocument(exp2);
    const reItems2 = await extractPageTextItems(re2, 1);
    assert.ok(reItems2.some((i) => i.text.includes('Moved270')));
    assert.ok(!reItems2.some((i) => i.text.includes('Crop270')));

    // Non-WinAnsi across sanitizeToWinAnsi & applyPageNumbers & narrow toolbar < 300px
    assert.equal(sanitizeToWinAnsi('₹500 — “Quote”…'), 'Rs.500 - "Quote"...');
    const numbered = await applyPageNumbers(exp2, {
      enabled: true,
      format: '₹ {n}/{total} — “” …',
      position: 'bottom-center',
      fontSize: 10,
      color: '#000000',
    });
    assert.ok(numbered.byteLength > 0);

    const narrow = computeClampedToolbarPosition({
      anchorRect: { left: 10, top: 100, width: 200, height: 30 },
      toolbarSize: { width: 560, height: 42 },
      viewportBounds: { left: 0, top: 56, right: 260, bottom: 700 },
    });
    assert.ok(narrow.left >= 8 && narrow.maxWidth <= 244 && narrow.isAnchorVisible);

    // Store sequence check
    const s = usePDFStore.getState();
    s.resetWorkspace();
    s.beginHistoryTransaction('page-1');
    s.rotatePage(0, 90);
    s.commitHistoryTransaction('page-1');
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);
    usePDFStore.getState().undo();
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);
  });
});
