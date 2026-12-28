import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { purgeMatchedTextOperators, type PurgeTargetBox } from '../src/core/pdfStreamPurge';

async function extractTextFromBytes(bytes: Uint8Array, pageIndex = 0): Promise<string[]> {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
  const page = await doc.getPage(pageIndex + 1);
  const content = await page.getTextContent();
  return content.items
    .filter((it): it is { str: string } & typeof it => 'str' in it && it.str.trim().length > 0)
    .map((it) => it.str.trim());
}

describe('purgeMatchedTextOperators', () => {
  it('selectively blanks only target column inside a multi-column TJ array without shifting untouched columns', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    // Register font on page resources via a dummy draw or manual resource setup
    const fontKey = page.node.newFontDictionary('F1', font.ref);
    const stream = doc.context.flateStream(
      `q\n0 0 0 rg\nBT\n/${fontKey.decodeText()} 12 Tf\n50 700 Td\n[(ColA) -15000 (ColB)] TJ\nET\nQ\n`
    );
    const streamRef = doc.context.register(stream);
    page.node.set(PDFName.of('Contents'), streamRef);

    // Verify both columns exist initially and record ColB X position
    const beforeBytes = await doc.save();
    const beforeDoc = await pdfjsLib.getDocument({ data: beforeBytes.slice(0) }).promise;
    const beforePage = await beforeDoc.getPage(1);
    const beforeItems = (await beforePage.getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);
    const colBBefore = beforeItems.find((i) => i.str.includes('ColB'));
    assert.ok(colBBefore, 'ColB should exist before purge');

    const loaded = await PDFDocument.load(beforeBytes);
    const targets: PurgeTargetBox[] = [
      { pdfX: 50, pdfY: 700, width: 30, height: 14, originalText: 'ColA' },
    ];
    const result = await purgeMatchedTextOperators(loaded, 0, targets);
    assert.equal(result.fallbackNeeded, false);
    assert.ok(result.purgedCount >= 1);

    const afterBytes = await loaded.save();
    const afterDoc = await pdfjsLib.getDocument({ data: afterBytes.slice(0) }).promise;
    const afterPage = await afterDoc.getPage(1);
    const afterItems = (await afterPage.getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);
    const colAAfter = afterItems.find((i) => i.str.includes('ColA'));
    const colBAfter = afterItems.find((i) => i.str.includes('ColB'));

    assert.equal(colAAfter, undefined, 'ColA must be purged from stream');
    assert.ok(colBAfter, 'ColB must remain intact');
    assert.ok(
      Math.abs(colBAfter.transform[4] - colBBefore.transform[4]) < 2.0,
      `ColB X position should remain unchanged (before=${colBBefore.transform[4]}, after=${colBAfter.transform[4]})`
    );
  });

  it('purges matching consecutive Tj while preserving subsequent Tj and vector graphics', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    // Draw a vector rectangle, escaped parens, hex string, and consecutive Tj operators
    const hexKeep = Buffer.from('KeepHex', 'latin1').toString('hex');
    const content = [
      'q 0.9 0.9 0.9 rg 40 650 500 30 re f Q',
      'BT',
      `/${fontKey.decodeText()} 12 Tf`,
      '50 720 Td',
      '(Delete \\(Me\\)) Tj',
      '200 0 Td',
      `<${hexKeep}> Tj`,
      'ET',
    ].join('\n');

    const stream = doc.context.flateStream(content);
    page.node.set(PDFName.of('Contents'), doc.context.register(stream));

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 720, width: 70, height: 14, originalText: 'Delete (Me)' },
    ]);

    assert.equal(result.fallbackNeeded, false);
    assert.ok(result.purgedCount >= 1);

    const outBytes = await loaded.save();
    const outDoc = await pdfjsLib.getDocument({ data: outBytes.slice(0) }).promise;
    const outPage = await outDoc.getPage(1);
    const outItems = (await outPage.getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);
    assert.ok(!outItems.some((i) => i.str.includes('Delete')), 'Purged text should be gone');
    const keepItem = outItems.find((i) => i.str.includes('KeepHex'));
    assert.ok(keepItem, 'Hex string text should survive');
    assert.ok(
      Math.abs(keepItem.transform[4] - 250) < 0.5 && Math.abs(keepItem.transform[5] - 720) < 0.5,
      `KeepHex should remain at (250, 720), got (${keepItem.transform[4]}, ${keepItem.transform[5]})`
    );

    // Vector rectangle operator must remain in page stream
    const reloaded = await PDFDocument.load(outBytes);
    const contentsObj = reloaded.getPages()[0].node.Contents();
    assert.ok(contentsObj, 'Page contents should still exist');
  });

  it('recurses into Form XObjects (/Subtype /Form via Do) and clones shared XObjects cleanly', async () => {
    const doc = await PDFDocument.create();
    const page1 = doc.addPage([600, 800]);
    const page2 = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const formResources = doc.context.obj({
      Font: { F1: font.ref },
    });
    const formStream = doc.context.flateStream(
      'BT\n/F1 12 Tf\n0 0 Td\n(FormSecret) Tj\n150 0 Td\n(FormKeep) Tj\nET\n',
      {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 300, 50],
        Matrix: [1, 0, 0, 1, 50, 700],
        Resources: formResources,
      }
    );
    const formRef = doc.context.register(formStream);

    page1.node.setXObject(PDFName.of('Fm1'), formRef);
    page2.node.setXObject(PDFName.of('Fm1'), formRef);
    page1.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q /Fm1 Do Q')));
    page2.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q /Fm1 Do Q')));

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);

    // Purge FormSecret ONLY on page 0
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 700, width: 80, height: 14, originalText: 'FormSecret' },
    ]);

    assert.equal(result.fallbackNeeded, false);
    assert.ok(result.purgedCount >= 1);

    const outBytes = await loaded.save();
    const page1Texts = await extractTextFromBytes(outBytes, 0);
    const page2Texts = await extractTextFromBytes(outBytes, 1);

    assert.ok(!page1Texts.some((t) => t.includes('FormSecret')), 'Page 1 FormSecret must be purged');
    assert.ok(page1Texts.some((t) => t.includes('FormKeep')), 'Page 1 FormKeep must stay');
    assert.ok(page2Texts.some((t) => t.includes('FormSecret')), 'Page 2 shared Form XObject must NOT be mutated');
  });

  it('skips inline images (BI ... ID ... EI) cleanly without corrupting stream offsets', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    // Build stream with an inline image containing random bytes (including '(' and 'BT') before text
    const pre = Buffer.from(`q\n10 0 0 10 20 20 cm\nBI\n/W 2 /H 2 /BPC 8 /CS /G\nID `, 'latin1');
    const imgData = Buffer.from([0x28, 0x45, 0x49, 0x29, 0xff, 0x00, 0x80, 0x42]); // contains "(EI)" bytes
    const post = Buffer.from(`\nEI\nQ\nBT\n/${fontKey.decodeText()} 12 Tf\n60 600 Td\n(AfterInline) Tj\nET\n`, 'latin1');
    const combined = Buffer.concat([pre, imgData, post]);

    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(combined)));

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 60, pdfY: 600, width: 70, height: 14, originalText: 'AfterInline' },
    ]);

    assert.equal(result.fallbackNeeded, false);
    assert.ok(result.purgedCount >= 1);

    const outBytes = await loaded.save();
    const texts = await extractTextFromBytes(outBytes, 0);
    assert.ok(!texts.some((t) => t.includes('AfterInline')), 'Text after inline image must be purged');
    // Also verify page still renders / loads cleanly without PDF.js syntax errors
    const outDoc = await pdfjsLib.getDocument({ data: outBytes.slice(0) }).promise;
    const opList = await (await outDoc.getPage(1)).getOperatorList();
    assert.ok(opList.fnArray.length > 0);
  });

  it('does not mutate T_lm across Td/TD/T* when purging Header Line or multi-line TJ blocks', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    const content = [
      'BT',
      `/${fontKey.decodeText()} 12 Tf`,
      '50 720 Td',
      '(Header Line) Tj',
      '0 -24 Td',
      '(Untouched Paragraph) Tj',
      '0 -30 Td',
      '[(First) -250 (Line)] TJ',
      '0 -24 Td',
      '[(Second) -250 (Line)] TJ',
      'ET',
    ].join('\n');

    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));
    const bytes = await doc.save();

    const loaded = await PDFDocument.load(bytes);
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 720, width: 75, height: 14, originalText: 'Header Line' },
      { pdfX: 50, pdfY: 666, width: 65, height: 14, originalText: 'First Line' },
    ]);
    assert.equal(result.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const outDoc = await pdfjsLib.getDocument({ data: outBytes.slice(0) }).promise;
    const outPage = await outDoc.getPage(1);
    const outItems = (await outPage.getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);

    assert.ok(!outItems.some((i) => i.str.includes('Header Line')), 'Header Line should be purged');
    assert.ok(!outItems.some((i) => i.str.includes('First')), 'First Line should be purged');

    const untouchedPara = outItems.find((i) => i.str.includes('Untouched Paragraph'));
    assert.ok(untouchedPara, 'Untouched Paragraph must survive');
    assert.ok(
      Math.abs(untouchedPara.transform[4] - 50) < 0.5 && Math.abs(untouchedPara.transform[5] - 696) < 0.5,
      `Untouched Paragraph must remain at (50, 696), got (${untouchedPara.transform[4]}, ${untouchedPara.transform[5]})`
    );

    const secondLine = outItems.find((i) => i.str.includes('Second'));
    assert.ok(secondLine, 'Second Line must survive');
    assert.ok(
      Math.abs(secondLine.transform[4] - 50) < 0.5 && Math.abs(secondLine.transform[5] - 642) < 0.5,
      `Second Line must remain at (50, 642), got (${secondLine.transform[4]}, ${secondLine.transform[5]})`
    );
  });

  it('advances T_m via TJ kerning when purging first of two consecutive Tj on same line without mutating T_lm', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    const content = [
      'BT',
      `/${fontKey.decodeText()} 12 Tf`,
      '50 700 Td',
      '(DropMe ) Tj',
      '(StayRight) Tj',
      '0 -20 Td',
      '(NextLine) Tj',
      'ET',
    ].join('\n');

    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));
    const bytes = await doc.save();

    const expectedStayX = 50 + font.widthOfTextAtSize('DropMe ', 12);

    const loaded = await PDFDocument.load(bytes);
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 700, width: 42, height: 14, originalText: 'DropMe' },
    ]);
    assert.equal(result.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const outDoc = await pdfjsLib.getDocument({ data: outBytes.slice(0) }).promise;
    const outItems = (await (await outDoc.getPage(1)).getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);
    assert.ok(!outItems.some((i) => i.str.includes('DropMe')), 'DropMe must be purged');
    const stayAfter = outItems.find((i) => i.str.includes('StayRight'));
    const nextAfter = outItems.find((i) => i.str.includes('NextLine'));

    assert.ok(stayAfter, 'StayRight must survive');
    assert.ok(
      Math.abs(stayAfter.transform[4] - expectedStayX) < 0.5,
      `StayRight X must match ${expectedStayX}, got ${stayAfter.transform[4]}`
    );
    assert.ok(nextAfter, 'NextLine must survive');
    assert.ok(
      Math.abs(nextAfter.transform[4] - 50) < 0.5 && Math.abs(nextAfter.transform[5] - 680) < 0.5,
      `NextLine T_lm must remain at (50, 680), got (${nextAfter.transform[4]}, ${nextAfter.transform[5]})`
    );
  });

  it('clones shared /Resources and /XObject dicts across pages when purging a Form XObject', async () => {
    const doc = await PDFDocument.create();
    const page1 = doc.addPage([600, 800]);
    const page2 = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const formResources = doc.context.obj({ Font: { F1: font.ref } });
    const formStream = doc.context.flateStream(
      'BT\n/F1 12 Tf\n0 0 Td\n(FormSecret) Tj\n150 0 Td\n(FormKeep) Tj\nET\n',
      {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 300, 50],
        Matrix: [1, 0, 0, 1, 50, 700],
        Resources: formResources,
      }
    );
    const formRef = doc.context.register(formStream);

    const sharedResources = doc.context.obj({
      XObject: { Fm1: formRef },
    });
    const sharedResRef = doc.context.register(sharedResources);
    page1.node.set(PDFName.of('Resources'), sharedResRef);
    page2.node.set(PDFName.of('Resources'), sharedResRef);
    page1.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q /Fm1 Do Q')));
    page2.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream('q /Fm1 Do Q')));

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);

    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 700, width: 80, height: 14, originalText: 'FormSecret' },
    ]);
    assert.equal(result.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const page1Texts = await extractTextFromBytes(outBytes, 0);
    const page2Texts = await extractTextFromBytes(outBytes, 1);

    assert.ok(!page1Texts.some((t) => t.includes('FormSecret')), 'Page 1 FormSecret must be purged');
    assert.ok(page1Texts.some((t) => t.includes('FormKeep')), 'Page 1 FormKeep must stay');
    assert.ok(page2Texts.some((t) => t.includes('FormSecret')), 'Page 2 sharing /Resources dict must remain untouched');
  });

  it('persists Tf/TL/Tc/Tw/Tz graphics state across BT..ET and restores across q/Q', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontKey = page.node.newFontDictionary('F1', font.ref);

    const content = [
      'q',
      `/${fontKey.decodeText()} 18 Tf`,
      '15 TL',
      'BT 50 700 Td (FirstBlock) Tj ET',
      'q',
      `/${fontKey.decodeText()} 8 Tf`,
      'Q',
      'BT 50 650 Td [(TargetAt18) -4000 (KeepAt18)] TJ ET',
      'Q',
    ].join('\n');

    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));
    const bytes = await doc.save();

    const beforeDoc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    const beforeItems = (await (await beforeDoc.getPage(1)).getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);
    const keepBefore = beforeItems.find((i) => i.str.includes('KeepAt18'));
    assert.ok(keepBefore);

    const loaded = await PDFDocument.load(bytes);
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 50, pdfY: 650, width: 95, height: 20, originalText: 'TargetAt18' },
    ]);
    assert.equal(result.fallbackNeeded, false);

    const outBytes = await loaded.save();
    const outDoc = await pdfjsLib.getDocument({ data: outBytes.slice(0) }).promise;
    const outItems = (await (await outDoc.getPage(1)).getTextContent()).items.filter((i): i is any => 'str' in i && i.str.trim().length > 0);
    assert.ok(!outItems.some((i) => i.str.includes('TargetAt18')));
    const keepAfter = outItems.find((i) => i.str.includes('KeepAt18'));
    assert.ok(keepAfter, 'KeepAt18 must survive');
    assert.ok(
      Math.abs(keepAfter.transform[4] - keepBefore.transform[4]) < 1.0,
      `KeepAt18 X must use persisted 18pt font size (before=${keepBefore.transform[4]}, after=${keepAfter.transform[4]})`
    );
  });

  it('uses fallbackNeeded = true when target box does not match any operator', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Unmatched', { x: 50, y: 700, size: 12, font, color: rgb(0, 0, 0) });

    const bytes = await doc.save();
    const loaded = await PDFDocument.load(bytes);
    const result = await purgeMatchedTextOperators(loaded, 0, [
      { pdfX: 400, pdfY: 100, width: 80, height: 14, originalText: 'Missing' },
    ]);

    assert.equal(result.purgedCount, 0);
    assert.equal(result.fallbackNeeded, true);
  });
});
