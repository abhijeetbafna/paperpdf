import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { usePDFStore, hasDocumentUnsavedChanges } from '../src/store/pdfStore';
import { computeClampedToolbarPosition, type ViewportBounds } from '../src/core/toolbarPosition';
import type { ImageAnnotation, TextAnnotation } from '../src/types/pdf';

async function createTestPdf(label: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText(label, { x: 60, y: 720, size: 14, font });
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

function makeTextAnnotation(id: string, text = 'Draft note'): TextAnnotation {
  return {
    id,
    type: 'text',
    pageIndex: 0,
    x: 100,
    y: 650,
    domX: 100,
    domY: 130,
    width: 160,
    height: 22,
    text,
    fontSize: 14,
    fontFamily: 'Helvetica',
    color: '#150f23',
    isBold: false,
    isItalic: false,
    isUnderline: false,
    align: 'left',
  };
}

function makeImageAnnotation(id: string): ImageAnnotation {
  return {
    id,
    type: 'image',
    pageIndex: 0,
    domX: 80,
    domY: 120,
    width: 140,
    height: 90,
    dataUrl: 'data:image/png;base64,AAAA',
    name: `${id}.png`,
    opacity: 1,
    rotation: 0,
    aspectRatioLocked: true,
    zIndex: 0,
  };
}

function computeScrollbarExcludedBounds(params: {
  containerLeft: number;
  containerTop: number;
  clientWidth: number;
  clientHeight: number;
  viewportBarHeight?: number;
}): ViewportBounds {
  const bottomReserve = Math.max(64, params.viewportBarHeight ?? 64);
  return {
    left: params.containerLeft,
    top: params.containerTop,
    right: params.containerLeft + params.clientWidth,
    bottom: Math.max(params.containerTop + 120, params.containerTop + params.clientHeight - bottomReserve),
  };
}

describe('workspaceImport & viewport toolbar clamping', () => {
  beforeEach(() => {
    usePDFStore.getState().resetWorkspace();
  });

  it('detects dirty state across textModifications, annotations, pageRotations, and deletedPages', () => {
    assert.equal(
      hasDocumentUnsavedChanges({
        textModifications: {},
        annotations: [],
        pageRotations: {},
        deletedPages: [],
      }),
      false
    );

    assert.equal(
      hasDocumentUnsavedChanges({
        textModifications: {
          t1: {
            id: 't1',
            pageIndex: 0,
            text: 'Updated',
            originalText: 'Original',
            x: 10,
            y: 700,
            domX: 10,
            domY: 80,
            width: 60,
            height: 14,
            fontSize: 12,
            fontFamily: 'Helvetica',
            color: '#000000',
            isBold: false,
            isItalic: false,
            isModified: true,
          },
        },
        annotations: [],
        pageRotations: {},
        deletedPages: [],
      }),
      true
    );

    assert.equal(
      hasDocumentUnsavedChanges({
        textModifications: {},
        annotations: [makeImageAnnotation('img-1')],
        pageRotations: {},
        deletedPages: [],
      }),
      true
    );

    assert.equal(
      hasDocumentUnsavedChanges({
        textModifications: {},
        annotations: [],
        pageRotations: { 0: 90 },
        deletedPages: [],
      }),
      true
    );

    assert.equal(
      hasDocumentUnsavedChanges({
        textModifications: {},
        annotations: [],
        pageRotations: {},
        deletedPages: [0],
      }),
      true
    );
  });

  it('immediately replaces a clean open workspace PDF without prompting', async () => {
    const firstBytes = await createTestPdf('Workspace First PDF');
    const secondBytes = await createTestPdf('Workspace Replacement PDF');

    await usePDFStore.getState().loadDocument(firstBytes, 'first.pdf');
    assert.equal(usePDFStore.getState().fileName, 'first.pdf');
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);

    usePDFStore.getState().requestDocumentImport(secondBytes, 'replacement.pdf');
    assert.equal(usePDFStore.getState().pendingDocumentImport, null);

    await waitForLoadedFile('replacement.pdf');
    assert.equal(usePDFStore.getState().fileName, 'replacement.pdf');
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);
  });

  it('queues pendingDocumentImport when dirty and supports Cancel, Export-First cancel, and Replace confirmation', async () => {
    const docA = await createTestPdf('Document Alpha');
    const docB = await createTestPdf('Document Beta');

    await usePDFStore.getState().loadDocument(docA, 'alpha.pdf');
    usePDFStore.getState().addAnnotation(makeTextAnnotation('note-1', 'Edited line'));
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), true);

    // Incoming drop / Open PDF queues pending import instead of discarding edits
    usePDFStore.getState().requestDocumentImport(docB, 'beta.pdf');
    const pending = usePDFStore.getState().pendingDocumentImport;
    assert.ok(pending);
    assert.equal(pending.fileName, 'beta.pdf');
    assert.equal(usePDFStore.getState().fileName, 'alpha.pdf');

    // Simulating "Export Current First" -> cancelPendingImport() + setActiveModal('export')
    usePDFStore.getState().cancelPendingImport();
    usePDFStore.getState().setActiveModal('export');
    assert.equal(usePDFStore.getState().pendingDocumentImport, null);
    assert.equal(usePDFStore.getState().activeModal, 'export');
    assert.equal(usePDFStore.getState().fileName, 'alpha.pdf');
    assert.equal(usePDFStore.getState().annotations.length, 1);

    // Close export modal, re-trigger import, and confirm "Replace Document"
    usePDFStore.getState().setActiveModal(null);
    usePDFStore.getState().requestDocumentImport(docB, 'beta.pdf');
    assert.equal(usePDFStore.getState().pendingDocumentImport?.fileName, 'beta.pdf');

    await usePDFStore.getState().confirmPendingImport();
    assert.equal(usePDFStore.getState().pendingDocumentImport, null);
    assert.equal(usePDFStore.getState().fileName, 'beta.pdf');
    assert.equal(usePDFStore.getState().annotations.length, 0);
    assert.equal(usePDFStore.getState().hasUnsavedChanges(), false);
  });

  it('clamps floating text & image toolbars inside scrollbar-excluded ViewportBounds near all 4 edges', () => {
    // Workspace <main> between Sidebar (left=248), TopBar (top=56), InspectorPanel (right=1024)
    // with 15px scrollbar track excluded (offsetWidth 791 -> clientWidth 776) and 64px ViewportBar clearance
    const bounds = computeScrollbarExcludedBounds({
      containerLeft: 248,
      containerTop: 56,
      clientWidth: 776,
      clientHeight: 744,
      viewportBarHeight: 64,
    });
    assert.deepEqual(bounds, { left: 248, top: 56, right: 1024, bottom: 736 });

    const toolbarSize = { width: 560, height: 42 };

    // Right edge (e.g. 135%/150% zoom near InspectorPanel) -> never clips under InspectorPanel or scrollbar
    const nearRight = computeClampedToolbarPosition({
      anchorRect: { left: 950, top: 320, width: 110, height: 26 },
      toolbarSize,
      viewportBounds: bounds,
    });
    assert.equal(nearRight.isAnchorVisible, true);
    assert.ok(nearRight.left + toolbarSize.width <= bounds.right - 8);
    assert.equal(nearRight.left, bounds.right - toolbarSize.width - 8);

    // Left edge near Sidebar / ToolRail
    const nearLeft = computeClampedToolbarPosition({
      anchorRect: { left: 252, top: 320, width: 70, height: 24 },
      toolbarSize,
      viewportBounds: bounds,
    });
    assert.equal(nearLeft.isAnchorVisible, true);
    assert.equal(nearLeft.left, bounds.left + 8);

    // Top edge near TopBar -> flips below anchor
    const nearTop = computeClampedToolbarPosition({
      anchorRect: { left: 560, top: 62, width: 120, height: 24 },
      toolbarSize,
      viewportBounds: bounds,
    });
    assert.equal(nearTop.placement, 'below');
    assert.ok(nearTop.top >= bounds.top + 8);

    // Bottom edge near ViewportBar -> stays above ViewportBar clearance
    const nearBottom = computeClampedToolbarPosition({
      anchorRect: { left: 560, top: 705, width: 120, height: 24 },
      toolbarSize,
      viewportBounds: bounds,
    });
    assert.equal(nearBottom.placement, 'above');
    assert.ok(nearBottom.top + toolbarSize.height <= bounds.bottom - 8);

    // InspectorPanel closed -> viewport widens to right=1280, toolbar can center further right
    const expandedBounds = computeScrollbarExcludedBounds({
      containerLeft: 248,
      containerTop: 56,
      clientWidth: 1032,
      clientHeight: 744,
    });
    const afterInspectorClose = computeClampedToolbarPosition({
      anchorRect: { left: 950, top: 320, width: 110, height: 26 },
      toolbarSize,
      viewportBounds: expandedBounds,
    });
    assert.ok(afterInspectorClose.left > nearRight.left);
    assert.ok(afterInspectorClose.left + toolbarSize.width <= expandedBounds.right - 8);

    // Scrolled completely out of view -> hidden cleanly
    const scrolledOff = computeClampedToolbarPosition({
      anchorRect: { left: 560, top: 10, width: 120, height: 24 },
      toolbarSize,
      viewportBounds: bounds,
    });
    assert.equal(scrolledOff.isAnchorVisible, false);
  });
});
