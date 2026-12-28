import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { groupRawTextRunsToBlocks, type RawTextRun, type LineSegment } from '../src/core/textGrouping';

function makeRun(overrides: Partial<RawTextRun> & { str: string; domX: number; domY: number }): RawTextRun {
  const fontSize = overrides.fontSize ?? 12;
  const width = overrides.width ?? overrides.str.length * fontSize * 0.55;
  const height = overrides.height ?? fontSize * 1.2;
  const pageHeight = 792;
  const baselineDomY = overrides.baselineDomY ?? overrides.domY + fontSize * 0.85;
  const pdfX = overrides.pdfX ?? overrides.domX;
  const pdfY = overrides.pdfY ?? pageHeight - baselineDomY;
  return {
    str: overrides.str,
    pdfX,
    pdfY,
    domX: overrides.domX,
    domY: overrides.domY,
    baselineDomY,
    width,
    height,
    fontSize,
    fontFamily: overrides.fontFamily ?? 'Helvetica',
    fontName: overrides.fontName ?? 'Helvetica',
    isBold: overrides.isBold ?? false,
    isItalic: overrides.isItalic ?? false,
    color: overrides.color ?? '#000000',
    backgroundColor: overrides.backgroundColor ?? '#ffffff',
    tx: overrides.tx ?? [fontSize, 0, 0, fontSize, pdfX, pdfY],
  };
}

describe('groupRawTextRunsToBlocks', () => {
  const pageHeight = 792;

  it('merges adjacent words on the same baseline with proper space insertion', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'Hello', domX: 50, domY: 100, width: 28 }),
      makeRun({ str: 'World', domX: 82, domY: 100, width: 32 }), // gap = 4pt (> 12 * 0.16 = 1.92pt)
    ];

    const blocks = groupRawTextRunsToBlocks(runs, pageHeight);
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].text, 'Hello World');
    assert.equal(blocks[0].originalText, 'Hello World');
    assert.equal(blocks[0].domX, 50);
    assert.equal(blocks[0].width, 64); // 82 + 32 - 50
    assert.equal(blocks[0].originalLines.length, 1);
  });

  it('keeps wide tabular column gaps (> 1.5 * fontSize) as separate table cells', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'Item A', domX: 50, domY: 200, width: 40 }),
      makeRun({ str: '$120.00', domX: 350, domY: 200, width: 50 }), // gap = 260pt
    ];

    const blocks = groupRawTextRunsToBlocks(runs, pageHeight);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].text, 'Item A');
    assert.equal(blocks[1].text, '$120.00');
  });

  it('groups wrapped prose lines into a multi-line paragraph block and preserves originalLines', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'This is the first line of a coherent paragraph that wraps cleanly.', domX: 50, domY: 100, width: 340, fontSize: 12 }),
      makeRun({ str: 'And this is the second line continuing the same paragraph.', domX: 50, domY: 115, width: 310, fontSize: 12 }), // deltaY = 15 (1.25x)
      makeRun({ str: 'Short tail.', domX: 50, domY: 130, width: 65, fontSize: 12 }),
    ];

    const blocks = groupRawTextRunsToBlocks(runs, pageHeight);
    assert.equal(blocks.length, 1);
    assert.equal(
      blocks[0].text,
      'This is the first line of a coherent paragraph that wraps cleanly.\nAnd this is the second line continuing the same paragraph.\nShort tail.'
    );
    assert.equal(blocks[0].align, 'left');
    assert.equal(blocks[0].originalLines.length, 3);
    assert.ok(blocks[0].lineHeight >= 14 && blocks[0].lineHeight <= 16);
  });

  it('infers center and right alignment for aligned multi-line paragraphs', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'Centered Title Line One', domX: 150, domY: 100, width: 200, fontSize: 12 }), // center = 250
      makeRun({ str: 'Centered Line Two', domX: 170, domY: 115, width: 160, fontSize: 12 }), // center = 250
    ];

    const centered = groupRawTextRunsToBlocks(runs, pageHeight);
    assert.equal(centered.length, 1);
    assert.equal(centered[0].align, 'center');

    const rightRuns: RawTextRun[] = [
      makeRun({ str: 'Right Aligned Header One', domX: 300, domY: 200, width: 200, fontSize: 12 }), // right = 500
      makeRun({ str: 'Aligned Two', domX: 360, domY: 215, width: 140, fontSize: 12 }), // right = 500
    ];

    const rightAligned = groupRawTextRunsToBlocks(rightRuns, pageHeight);
    assert.equal(rightAligned.length, 1);
    assert.equal(rightAligned[0].align, 'right');
  });

  it('separates paragraphs when style, color, or line-height gap differs, or previous line is short', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'Heading:', domX: 50, domY: 100, width: 50, fontSize: 12, isBold: true }),
      makeRun({ str: 'Body text immediately below with different style.', domX: 50, domY: 115, width: 260, fontSize: 12, isBold: false }),
      makeRun({ str: 'Different color line below body.', domX: 50, domY: 130, width: 240, fontSize: 12, color: '#dc2626' }),
      makeRun({ str: 'Large vertical gap paragraph.', domX: 50, domY: 160, width: 240, fontSize: 12, color: '#dc2626' }),
    ];

    const blocks = groupRawTextRunsToBlocks(runs, pageHeight);
    assert.equal(blocks.length, 4);
  });

  it('excludes rotated runs from horizontal merging and emits them standalone', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'Rotated', domX: 100, domY: 200, width: 40, tx: [0, 12, -12, 0, 100, 592] }),
      makeRun({ str: 'Horizontal', domX: 142, domY: 200, width: 60, tx: [12, 0, 0, 12, 142, 592] }),
    ];

    const blocks = groupRawTextRunsToBlocks(runs, pageHeight);
    assert.equal(blocks.length, 2);
    assert.ok(blocks.some((b) => b.text === 'Rotated'));
    assert.ok(blocks.some((b) => b.text === 'Horizontal'));
  });

  it('detects underline from vector horizontal segments below baseline', () => {
    const runs: RawTextRun[] = [
      makeRun({ str: 'Underlined Title', domX: 50, domY: 100, width: 100, fontSize: 12 }), // baseline = 110.2
    ];
    const underlines: LineSegment[] = [
      { x1: 50, x2: 150, y: 112, height: 1 },
    ];

    const blocks = groupRawTextRunsToBlocks(runs, pageHeight, underlines);
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].isUnderline, true);
  });

  it('anchors centered/right-aligned blocks at minDomX when Line 0 is shorter than Line 1', () => {
    const centeredShortFirst: RawTextRun[] = [
      // Line 0: "Hi" centered at 250 -> domX = 240, width = 20
      makeRun({ str: 'Hi', domX: 240, domY: 100, width: 20, fontSize: 12 }),
      // Line 1: "Longer Line Two" centered at 250 -> domX = 150, width = 200
      makeRun({ str: 'Longer Line Two', domX: 150, domY: 115, width: 200, fontSize: 12 }),
    ];

    const blocks = groupRawTextRunsToBlocks(centeredShortFirst, pageHeight);
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].align, 'center');
    assert.equal(blocks[0].domX, 150);
    assert.equal(blocks[0].width, 200);
    // block.pdfX must reflect minDomX (150), NOT first.domX (240)
    assert.equal(blocks[0].pdfX, 150);
    assert.equal(blocks[0].originalLines[0].pdfX, 240);
    assert.equal(blocks[0].originalLines[1].pdfX, 150);
  });
});
