import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  usePDFStore,
  hasDocumentUnsavedChanges,
  cloneHistoryState,
} from '../src/store/pdfStore';
import type { ExtractedTextItem, ImageAnnotation, DrawAnnotation } from '../src/types/pdf';

async function makeSamplePdfBytes(text = 'Hello Store'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText(text, { x: 50, y: 700, size: 12, font });
  return await doc.save();
}

async function waitForLoadedFile(expectedFileName: string, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { fileName, isLoading } = usePDFStore.getState();
    if (fileName === expectedFileName && !isLoading) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  const { fileName, isLoading } = usePDFStore.getState();
  assert.fail(`Timed out waiting for "${expectedFileName}" to finish loading (fileName="${fileName}", isLoading=${isLoading})`);
}

function makeImageAnn(id: string, domX = 50): ImageAnnotation {
  return {
    id,
    type: 'image',
    pageIndex: 0,
    domX,
    domY: 100,
    width: 120,
    height: 80,
    dataUrl: 'data:image/png;base64,AAAA',
    name: `${id}.png`,
    opacity: 1,
    rotation: 0,
  };
}

describe('pdfStore', () => {
  beforeEach(() => {
    usePDFStore.getState().resetWorkspace();
  });

  it('hasDocumentUnsavedChanges and hasUnsavedChanges accurately detect dirty document state', async () => {
    assert.equal(
      hasDocumentUnsavedChanges({
        textModifications: {},
        annotations: [],
        pageRotations: {},
        deletedPages: [],
      }),
      false
    );
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);

    usePDFStore.getState().addAnnotation(makeImageAnn('img-dirty'));
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);

    usePDFStore.getState().resetWorkspace();
    usePDFStore.getState().rotatePage(0, 90);
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);

    usePDFStore.getState().resetWorkspace();
    usePDFStore.getState().deletePage(0);
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);
  });

  it('requestDocumentImport loads immediately when clean, and queues pendingDocumentImport when dirty', async () => {
    const bytes1 = await makeSamplePdfBytes('Doc One');
    const bytes2 = await makeSamplePdfBytes('Doc Two');

    // Clean workspace: loads immediately without pending modal
    usePDFStore.getState().requestDocumentImport(bytes1, 'doc1.pdf');
    await waitForLoadedFile('doc1.pdf');
    assert.equal(usePDFStore.getState().fileName, 'doc1.pdf');
    assert.equal(usePDFStore.getState().pendingDocumentImport, null);

    // Make document dirty
    usePDFStore.getState().addAnnotation(makeImageAnn('img-1'));
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);

    // Request import while dirty -> queues pendingDocumentImport
    usePDFStore.getState().requestDocumentImport(bytes2, 'doc2.pdf');
    assert.ok(usePDFStore.getState().pendingDocumentImport);
    assert.equal(usePDFStore.getState().pendingDocumentImport?.fileName, 'doc2.pdf');
    assert.equal(usePDFStore.getState().fileName, 'doc1.pdf');

    // Cancel keeps current doc untouched
    usePDFStore.getState().cancelPendingImport();
    assert.equal(usePDFStore.getState().pendingDocumentImport, null);
    assert.equal(usePDFStore.getState().fileName, 'doc1.pdf');

    // Request again and confirm loads new document
    usePDFStore.getState().requestDocumentImport(bytes2, 'doc2.pdf');
    await usePDFStore.getState().confirmPendingImport();
    assert.equal(usePDFStore.getState().pendingDocumentImport, null);
    assert.equal(usePDFStore.getState().fileName, 'doc2.pdf');
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);
  });

  it('batches continuous edits inside beginHistoryTransaction / commitHistoryTransaction / discardHistoryTransaction', () => {
    const store = usePDFStore.getState();
    const img = makeImageAnn('img-tx', 50);
    store.addAnnotation(img);
    const initialUndoCount = usePDFStore.getState().undoStack.length;

    // Begin transaction, perform 20 drag updates without recording intermediate snapshots
    usePDFStore.getState().beginHistoryTransaction();
    for (let x = 55; x <= 150; x += 5) {
      usePDFStore.getState().updateAnnotation('img-tx', { domX: x }, { recordHistory: false });
    }
    usePDFStore.getState().commitHistoryTransaction();

    assert.equal(usePDFStore.getState().undoStack.length, initialUndoCount + 1, 'Commit should push exactly 1 undo step');
    assert.equal((usePDFStore.getState().annotations[0] as ImageAnnotation).domX, 150);

    // Undo reverts all 20 drag steps at once
    usePDFStore.getState().undo();
    assert.equal((usePDFStore.getState().annotations[0] as ImageAnnotation).domX, 50);

    // No-op commit does NOT pollute undoStack
    const countBeforeNoop = usePDFStore.getState().undoStack.length;
    usePDFStore.getState().beginHistoryTransaction();
    usePDFStore.getState().commitHistoryTransaction();
    assert.equal(usePDFStore.getState().undoStack.length, countBeforeNoop);

    // Discard restores snapshot cleanly without pushing to undo/redo
    usePDFStore.getState().beginHistoryTransaction();
    usePDFStore.getState().addAnnotation(makeImageAnn('temp-uncommitted'), { recordHistory: false });
    assert.equal(usePDFStore.getState().annotations.length, 2);
    usePDFStore.getState().discardHistoryTransaction();
    assert.equal(usePDFStore.getState().annotations.length, 1);
    assert.equal(usePDFStore.getState().undoStack.length, countBeforeNoop);
  });

  it('records rotatePage and deletePage in undoStack and supports undo/redo', () => {
    usePDFStore.getState().rotatePage(0, 90);
    assert.equal(usePDFStore.getState().pageRotations[0], 90);

    usePDFStore.getState().deletePage(1);
    assert.deepEqual(usePDFStore.getState().deletedPages, [1]);

    usePDFStore.getState().undo();
    assert.deepEqual(usePDFStore.getState().deletedPages, []);
    assert.equal(usePDFStore.getState().pageRotations[0], 90);

    usePDFStore.getState().undo();
    assert.equal(usePDFStore.getState().pageRotations[0], undefined);

    usePDFStore.getState().redo();
    assert.equal(usePDFStore.getState().pageRotations[0], 90);
  });

  it('supports bringAnnotationForward, sendAnnotationBackward, and replaceImageAnnotation with undo', () => {
    const img1 = makeImageAnn('img-1', 50);
    const img2 = makeImageAnn('img-2', 100);
    usePDFStore.getState().addAnnotation(img1);
    usePDFStore.getState().addAnnotation(img2);

    assert.equal(usePDFStore.getState().annotations[0].id, 'img-1');
    assert.equal(usePDFStore.getState().annotations[1].id, 'img-2');

    usePDFStore.getState().bringAnnotationForward('img-1');
    assert.equal(usePDFStore.getState().annotations[0].id, 'img-2');
    assert.equal(usePDFStore.getState().annotations[1].id, 'img-1');

    usePDFStore.getState().sendAnnotationBackward('img-1');
    assert.equal(usePDFStore.getState().annotations[0].id, 'img-1');
    assert.equal(usePDFStore.getState().annotations[1].id, 'img-2');

    usePDFStore.getState().replaceImageAnnotation('img-1', {
      dataUrl: 'data:image/png;base64,BBBB',
      name: 'replaced.png',
      naturalWidth: 240,
      naturalHeight: 120,
    });
    const replaced = usePDFStore.getState().annotations[0] as ImageAnnotation;
    assert.equal(replaced.name, 'replaced.png');
    assert.equal(replaced.naturalWidth, 240);
    assert.equal(replaced.naturalHeight, 120);
    assert.equal(replaced.height, 60); // width 120 * (120/240)

    usePDFStore.getState().undo();
    const reverted = usePDFStore.getState().annotations[0] as ImageAnnotation;
    assert.equal(reverted.name, 'img-1.png');
  });

  it('cloneHistoryState deep-clones nested points and originalLines arrays', () => {
    const draw: DrawAnnotation = {
      id: 'd1',
      type: 'draw',
      pageIndex: 0,
      points: [{ x: 10, y: 20 }],
      color: '#000000',
      strokeWidth: 2,
      opacity: 1,
    };
    const txt: ExtractedTextItem = {
      id: 't1',
      pageIndex: 0,
      text: 'hi',
      originalText: 'hi',
      x: 10,
      y: 700,
      domX: 10,
      domY: 80,
      width: 20,
      height: 14,
      fontSize: 12,
      fontFamily: 'Helvetica',
      color: '#000000',
      isBold: false,
      isItalic: false,
      originalLines: [
        { text: 'hi', pdfX: 10, pdfY: 700, domX: 10, domY: 80, width: 20, height: 14, fontSize: 12 },
      ],
    };

    const cloned = cloneHistoryState({
      textModifications: { t1: txt },
      annotations: [draw],
      pageRotations: { 0: 90 },
      deletedPages: [2],
    });

    // Mutate originals
    draw.points[0].x = 999;
    txt.originalLines![0].text = 'mutated';

    assert.equal((cloned.annotations[0] as DrawAnnotation).points[0].x, 10);
    assert.equal(cloned.textModifications.t1.originalLines![0].text, 'hi');
  });

  it('rotatePage 4x90 clears pageRotations entry and clears hasUnsavedChanges', () => {
    usePDFStore.getState().rotatePage(0, 90);
    usePDFStore.getState().rotatePage(0, 90);
    usePDFStore.getState().rotatePage(0, 90);
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);

    usePDFStore.getState().rotatePage(0, 90);
    assert.equal(usePDFStore.getState().pageRotations[0], undefined);
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);
  });

  it('ownerId prevents cross-page commitHistoryTransaction or discardHistoryTransaction from clobbering another page transaction', () => {
    const img = makeImageAnn('img-owner', 50);
    usePDFStore.getState().addAnnotation(img);
    const undoBefore = usePDFStore.getState().undoStack.length;

    usePDFStore.getState().beginHistoryTransaction('page-1');
    usePDFStore.getState().updateAnnotation('img-owner', { domX: 120 }, { recordHistory: false });

    // Mismatched ownerId must NOT commit or discard page-1's transaction
    usePDFStore.getState().commitHistoryTransaction('page-2');
    assert.equal(usePDFStore.getState().undoStack.length, undoBefore);
    assert.ok(usePDFStore.getState().activeTransactionSnapshot !== null);

    usePDFStore.getState().discardHistoryTransaction('page-2');
    assert.ok(usePDFStore.getState().activeTransactionSnapshot !== null);
    assert.equal((usePDFStore.getState().annotations[0] as ImageAnnotation).domX, 120);

    // Matching ownerId commits cleanly
    usePDFStore.getState().commitHistoryTransaction('page-1');
    assert.equal(usePDFStore.getState().activeTransactionSnapshot, null);
    assert.equal(usePDFStore.getState().undoStack.length, undoBefore + 1);
  });
});
