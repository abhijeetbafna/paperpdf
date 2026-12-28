import { create } from 'zustand';
import { useToastStore } from './toastStore';
import type {
  ToolMode,
  PageDimension,
  ExtractedTextItem,
  AnnotationItem,
  HistoryState,
} from '../types/pdf';
import {
  loadPDFDocument,
  extractPageTextItems,
  exportModifiedPDF,
  generateSampleInvoicePDF,
} from '../core/pdfEngine';

export type ActiveModalType =
  | 'merge'
  | 'split'
  | 'organize'
  | 'signature'
  | 'compress'
  | 'pageNumbers'
  | 'pdfToImages'
  | 'imagesToPdf'
  | 'protect'
  | 'wordConverter'
  | 'ocr'
  | 'formResponses'
  | 'pdfDiff'
  | 'tableExtractor'
  | 'pdfToPpt'
  | 'barcodeGenerator'
  | 'batchStudio'
  | 'ttsReader'
  | 'export'
  | 'compliance'
  | null;

export interface PendingDocumentImport {
  bytes: Uint8Array;
  fileName: string;
}

export interface HistoryMutationOptions {
  recordHistory?: boolean;
}

export interface ReplaceImagePayload {
  dataUrl: string;
  name?: string;
  naturalWidth: number;
  naturalHeight: number;
}

export interface PDFState {
  // Document State
  documentBytes: Uint8Array | null;
  fileName: string;
  fileSize: number;
  pdfDocProxy: any | null;
  pageDimensions: PageDimension[];
  extractedTextByPage: Record<number, ExtractedTextItem[]>;
  isLoading: boolean;
  loadingMessage: string;
  pendingDocumentImport: PendingDocumentImport | null;

  // Edit State
  textModifications: Record<string, ExtractedTextItem>;
  annotations: AnnotationItem[];
  pageRotations: Record<number, number>;
  deletedPages: number[];

  // Workspace & View State
  activeTool: ToolMode;
  selectedTextItemId: string | null;
  selectedAnnotationId: string | null;
  currentPage: number;
  zoom: number;
  theme: 'dark' | 'light';

  // Tool Specific Customization
  drawColor: string;
  drawStrokeWidth: number;
  highlightColor: string;
  shapeType: 'rectangle' | 'ellipse' | 'arrow' | 'line';

  // Export State
  isExporting: boolean;
  exportProgress: string;

  // History for Undo/Redo
  undoStack: HistoryState[];
  redoStack: HistoryState[];
  activeTransactionSnapshot: HistoryState | null;
  activeTransactionOwner: string | null;

  // Modals
  activeModal: ActiveModalType;

  // Actions
  loadDocument: (bytes: Uint8Array, fileName: string) => Promise<void>;
  loadSampleDocument: () => Promise<void>;
  hasUnsavedChanges: () => boolean;
  requestDocumentImport: (bytes: Uint8Array, fileName: string) => void;
  confirmPendingImport: () => Promise<void>;
  cancelPendingImport: () => void;

  setActiveTool: (tool: ToolMode) => void;
  setDrawColor: (color: string) => void;
  setDrawStrokeWidth: (width: number) => void;
  setHighlightColor: (color: string) => void;
  setShapeType: (shapeType: 'rectangle' | 'ellipse' | 'arrow' | 'line') => void;
  setZoom: (zoom: number) => void;
  setCurrentPage: (page: number) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setActiveModal: (modal: ActiveModalType) => void;

  selectTextItem: (id: string | null) => void;
  selectAnnotation: (id: string | null) => void;

  beginHistoryTransaction: (ownerId?: string) => void;
  commitHistoryTransaction: (ownerId?: string) => void;
  discardHistoryTransaction: (ownerId?: string) => void;

  updateTextItem: (id: string, updates: Partial<ExtractedTextItem>, options?: HistoryMutationOptions) => void;
  deleteTextItem: (id: string) => void;

  addAnnotation: (annotation: AnnotationItem, options?: HistoryMutationOptions) => void;
  updateAnnotation: (id: string, updates: Partial<AnnotationItem>, options?: HistoryMutationOptions) => void;
  deleteAnnotation: (id: string) => void;
  bringAnnotationForward: (id: string) => void;
  sendAnnotationBackward: (id: string) => void;
  replaceImageAnnotation: (id: string, payload: ReplaceImagePayload) => void;

  rotatePage: (pageIndex: number, deltaAngle: number) => void;
  deletePage: (pageIndex: number) => void;

  undo: () => void;
  redo: () => void;
  exportPDF: () => Promise<void>;
  resetWorkspace: () => void;
}

const HISTORY_LIMIT = 50;

export function hasDocumentUnsavedChanges(
  state: Pick<PDFState, 'textModifications' | 'annotations' | 'pageRotations' | 'deletedPages'>
): boolean {
  return (
    Object.keys(state.textModifications).length > 0 ||
    state.annotations.length > 0 ||
    Object.keys(state.pageRotations).length > 0 ||
    state.deletedPages.length > 0
  );
}

function cloneExtractedTextItem(item: ExtractedTextItem): ExtractedTextItem {
  return {
    ...item,
    originalLines: item.originalLines ? item.originalLines.map((line) => ({ ...line })) : undefined,
  };
}

function cloneAnnotationItem(ann: AnnotationItem): AnnotationItem {
  if (ann.type === 'draw' || ann.type === 'freehand-highlight') {
    return {
      ...ann,
      points: ann.points.map((p) => ({ ...p })),
    };
  }
  if (ann.type === 'form-field') {
    return {
      ...ann,
      options: ann.options ? [...ann.options] : undefined,
    };
  }
  return { ...ann };
}

export function cloneHistoryState(state: HistoryState): HistoryState {
  const textModifications: Record<string, ExtractedTextItem> = {};
  for (const [id, item] of Object.entries(state.textModifications)) {
    textModifications[id] = cloneExtractedTextItem(item);
  }

  return {
    textModifications,
    annotations: state.annotations.map(cloneAnnotationItem),
    pageRotations: { ...state.pageRotations },
    deletedPages: [...state.deletedPages],
  };
}

function deepEqualValues(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualValues(a[i], b[i])) return false;
    }
    return true;
  }
  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(recB, key)) return false;
    if (!deepEqualValues(recA[key], recB[key])) return false;
  }
  return true;
}

function areHistoryStatesEqual(a: HistoryState, b: HistoryState): boolean {
  return (
    deepEqualValues(a.textModifications, b.textModifications) &&
    deepEqualValues(a.annotations, b.annotations) &&
    deepEqualValues(a.pageRotations, b.pageRotations) &&
    deepEqualValues(a.deletedPages, b.deletedPages)
  );
}

function pushUndoSnapshot(undoStack: HistoryState[], snapshot: HistoryState): HistoryState[] {
  const next = [...undoStack, snapshot];
  return next.length > HISTORY_LIMIT ? next.slice(-HISTORY_LIMIT) : next;
}

const initialTheme: 'dark' | 'light' =
  typeof window !== 'undefined' && localStorage.getItem('paperpdf_theme_v2') === 'light'
    ? 'light'
    : 'dark';

if (typeof document !== 'undefined') {
  if (initialTheme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

// Compute responsive fit zoom based on available window width
const calculateDefaultFitZoom = (pageWidth: number = 595) => {
  if (typeof window === 'undefined') return 0.85;
  const availableWidth = Math.max(360, window.innerWidth - 240 - 48);
  const fitZoom = Math.max(0.5, Math.min(0.95, (availableWidth * 0.88) / pageWidth));
  return Math.round(fitZoom * 100) / 100;
};

export const usePDFStore = create<PDFState>((set, get) => ({
  documentBytes: null,
  fileName: '',
  fileSize: 0,
  pdfDocProxy: null,
  pageDimensions: [],
  extractedTextByPage: {},
  isLoading: false,
  loadingMessage: '',
  pendingDocumentImport: null,

  textModifications: {},
  annotations: [],
  pageRotations: {},
  deletedPages: [],

  activeTool: 'select',
  selectedTextItemId: null,
  selectedAnnotationId: null,
  currentPage: 1,
  zoom: calculateDefaultFitZoom(),
  theme: initialTheme,

  drawColor: '#2563eb',
  drawStrokeWidth: 3,
  highlightColor: '#fef08a',
  shapeType: 'rectangle',

  isExporting: false,
  exportProgress: '',

  undoStack: [],
  redoStack: [],
  activeTransactionSnapshot: null,
  activeTransactionOwner: null,
  activeModal: null,

  loadDocument: async (bytes: Uint8Array, fileName: string) => {
    set({ isLoading: true, loadingMessage: 'Parsing PDF structures and glyph layers...' });
    try {
      const { pdfDoc, pageDimensions } = await loadPDFDocument(bytes);

      const extractedTextByPage: Record<number, ExtractedTextItem[]> = {};
      for (const pageDim of pageDimensions) {
        const textItems = await extractPageTextItems(pdfDoc, pageDim.pageNumber, pageDim.height);
        extractedTextByPage[pageDim.pageNumber] = textItems;
      }

      const firstPageWidth = pageDimensions[0]?.width || 595;
      const initialFitZoom = calculateDefaultFitZoom(firstPageWidth);

      set({
        documentBytes: bytes,
        fileName,
        fileSize: bytes.byteLength,
        pdfDocProxy: pdfDoc,
        pageDimensions,
        extractedTextByPage,
        textModifications: {},
        annotations: [],
        pageRotations: {},
        deletedPages: [],
        undoStack: [],
        redoStack: [],
        activeTransactionSnapshot: null,
        activeTransactionOwner: null,
        pendingDocumentImport: null,
        currentPage: 1,
        zoom: initialFitZoom,
        selectedTextItemId: null,
        selectedAnnotationId: null,
        isLoading: false,
        loadingMessage: '',
      });
    } catch (error) {
      console.error('Failed to load PDF document:', error);
      set({ isLoading: false, loadingMessage: '' });
      useToastStore.getState().showToast('Error parsing PDF. Please verify this is a valid PDF document.', 'error');
    }
  },

  loadSampleDocument: async () => {
    set({ isLoading: true, loadingMessage: 'Generating commercial vector invoice...' });
    try {
      const sampleBytes = await generateSampleInvoicePDF();
      await get().loadDocument(sampleBytes, 'PaperPDF-Sample-Invoice.pdf');
    } catch (error) {
      console.error('Failed to generate sample PDF:', error);
      set({ isLoading: false, loadingMessage: '' });
    }
  },

  hasUnsavedChanges: () => {
    const state = get();
    return hasDocumentUnsavedChanges(state);
  },

  requestDocumentImport: (bytes: Uint8Array, fileName: string) => {
    const { documentBytes, hasUnsavedChanges, loadDocument } = get();
    if (!documentBytes || !hasUnsavedChanges()) {
      void loadDocument(bytes, fileName);
      return;
    }
    set({ pendingDocumentImport: { bytes, fileName } });
  },

  confirmPendingImport: async () => {
    const pending = get().pendingDocumentImport;
    if (!pending) return;
    set({ pendingDocumentImport: null });
    await get().loadDocument(pending.bytes, pending.fileName);
  },

  cancelPendingImport: () => {
    set({ pendingDocumentImport: null });
  },

  setActiveTool: (tool) => {
    set({
      activeTool: tool,
      selectedTextItemId: null,
      selectedAnnotationId: null,
    });
  },

  setDrawColor: (drawColor) => set({ drawColor }),
  setDrawStrokeWidth: (drawStrokeWidth) => set({ drawStrokeWidth }),
  setHighlightColor: (highlightColor) => set({ highlightColor }),
  setShapeType: (shapeType) => set({ shapeType }),

  setZoom: (zoom) => {
    const clamped = Math.min(Math.max(0.25, zoom), 3.0);
    set({ zoom: Math.round(clamped * 100) / 100 });
  },

  setCurrentPage: (currentPage) => set({ currentPage }),

  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      localStorage.setItem('paperpdf_theme_v2', theme);
    }
    set({ theme });
  },

  toggleTheme: () => {
    const currentTheme = get().theme;
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    get().setTheme(nextTheme);
  },

  setActiveModal: (activeModal) => set({ activeModal }),

  selectTextItem: (id) => set({ selectedTextItemId: id, selectedAnnotationId: null }),
  selectAnnotation: (id) => set({ selectedAnnotationId: id, selectedTextItemId: null }),

  beginHistoryTransaction: (ownerId) => {
    const state = get();
    if (state.activeTransactionSnapshot !== null) return;
    set({
      activeTransactionSnapshot: cloneHistoryState({
        textModifications: state.textModifications,
        annotations: state.annotations,
        pageRotations: state.pageRotations,
        deletedPages: state.deletedPages,
      }),
      activeTransactionOwner: ownerId ?? null,
    });
  },

  commitHistoryTransaction: (ownerId) => {
    const state = get();
    const snapshot = state.activeTransactionSnapshot;
    if (!snapshot) return;
    if (ownerId !== undefined && state.activeTransactionOwner !== ownerId) return;

    const current: HistoryState = {
      textModifications: state.textModifications,
      annotations: state.annotations,
      pageRotations: state.pageRotations,
      deletedPages: state.deletedPages,
    };

    if (areHistoryStatesEqual(snapshot, current)) {
      set({ activeTransactionSnapshot: null, activeTransactionOwner: null });
      return;
    }

    set({
      undoStack: pushUndoSnapshot(state.undoStack, snapshot),
      redoStack: [],
      activeTransactionSnapshot: null,
      activeTransactionOwner: null,
    });
  },

  discardHistoryTransaction: (ownerId) => {
    const state = get();
    const snapshot = state.activeTransactionSnapshot;
    if (!snapshot) return;
    if (ownerId !== undefined && state.activeTransactionOwner !== ownerId) return;

    const restored = cloneHistoryState(snapshot);
    const hasSelectedAnn =
      state.selectedAnnotationId !== null &&
      restored.annotations.some((a) => a.id === state.selectedAnnotationId);

    set({
      textModifications: restored.textModifications,
      annotations: restored.annotations,
      pageRotations: restored.pageRotations,
      deletedPages: restored.deletedPages,
      activeTransactionSnapshot: null,
      activeTransactionOwner: null,
      selectedAnnotationId: hasSelectedAnn ? state.selectedAnnotationId : null,
    });
  },

  updateTextItem: (id, updates, options) => {
    const {
      textModifications,
      extractedTextByPage,
      undoStack,
      annotations,
      pageRotations,
      deletedPages,
    } = get();

    let existing = textModifications[id];
    if (!existing) {
      for (const pageItems of Object.values(extractedTextByPage)) {
        const found = pageItems.find((item) => item.id === id);
        if (found) {
          existing = cloneExtractedTextItem(found);
          break;
        }
      }
    }

    if (!existing) return;

    const recordHistory = options?.recordHistory !== false;
    const updatedItem: ExtractedTextItem = {
      ...existing,
      ...updates,
      isModified: true,
    };

    if (recordHistory) {
      const snapshot = cloneHistoryState({
        textModifications,
        annotations,
        pageRotations,
        deletedPages,
      });
      set({
        textModifications: {
          ...textModifications,
          [id]: updatedItem,
        },
        undoStack: pushUndoSnapshot(undoStack, snapshot),
        redoStack: [],
      });
    } else {
      set({
        textModifications: {
          ...textModifications,
          [id]: updatedItem,
        },
      });
    }
  },

  deleteTextItem: (id) => {
    get().updateTextItem(id, { isDeleted: true, text: '' }, { recordHistory: true });
  },

  addAnnotation: (annotation, options) => {
    const { annotations, undoStack, textModifications, pageRotations, deletedPages } = get();
    const recordHistory = options?.recordHistory !== false;
    const nextAnnotations = [...annotations, cloneAnnotationItem(annotation)];

    if (recordHistory) {
      const snapshot = cloneHistoryState({
        textModifications,
        annotations,
        pageRotations,
        deletedPages,
      });
      set({
        annotations: nextAnnotations,
        selectedAnnotationId: annotation.id,
        selectedTextItemId: null,
        undoStack: pushUndoSnapshot(undoStack, snapshot),
        redoStack: [],
      });
    } else {
      set({
        annotations: nextAnnotations,
        selectedAnnotationId: annotation.id,
        selectedTextItemId: null,
      });
    }
  },

  updateAnnotation: (id, updates, options) => {
    const { annotations, undoStack, textModifications, pageRotations, deletedPages } = get();
    const recordHistory = options?.recordHistory !== false;
    const nextAnnotations = annotations.map((ann) =>
      ann.id === id ? ({ ...ann, ...updates } as AnnotationItem) : ann
    );

    if (recordHistory) {
      const snapshot = cloneHistoryState({
        textModifications,
        annotations,
        pageRotations,
        deletedPages,
      });
      set({
        annotations: nextAnnotations,
        undoStack: pushUndoSnapshot(undoStack, snapshot),
        redoStack: [],
      });
    } else {
      set({ annotations: nextAnnotations });
    }
  },

  deleteAnnotation: (id) => {
    const { annotations, undoStack, textModifications, pageRotations, deletedPages } = get();
    if (!annotations.some((ann) => ann.id === id)) return;

    const snapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    set({
      annotations: annotations.filter((ann) => ann.id !== id),
      selectedAnnotationId: get().selectedAnnotationId === id ? null : get().selectedAnnotationId,
      undoStack: pushUndoSnapshot(undoStack, snapshot),
      redoStack: [],
    });
  },

  bringAnnotationForward: (id) => {
    const { annotations, undoStack, textModifications, pageRotations, deletedPages } = get();
    const currentIdx = annotations.findIndex((a) => a.id === id);
    if (currentIdx === -1) return;

    const targetPage = annotations[currentIdx].pageIndex;
    let nextOnPageIdx = -1;
    for (let i = currentIdx + 1; i < annotations.length; i++) {
      if (annotations[i].pageIndex === targetPage) {
        nextOnPageIdx = i;
        break;
      }
    }
    if (nextOnPageIdx === -1) return;

    const snapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    const reordered = annotations.map(cloneAnnotationItem);
    const tmp = reordered[currentIdx];
    reordered[currentIdx] = reordered[nextOnPageIdx];
    reordered[nextOnPageIdx] = tmp;

    const synced = reordered.map((ann, idx) =>
      ann.type === 'image' ? { ...ann, zIndex: idx } : ann
    );

    set({
      annotations: synced,
      undoStack: pushUndoSnapshot(undoStack, snapshot),
      redoStack: [],
    });
  },

  sendAnnotationBackward: (id) => {
    const { annotations, undoStack, textModifications, pageRotations, deletedPages } = get();
    const currentIdx = annotations.findIndex((a) => a.id === id);
    if (currentIdx === -1) return;

    const targetPage = annotations[currentIdx].pageIndex;
    let prevOnPageIdx = -1;
    for (let i = currentIdx - 1; i >= 0; i--) {
      if (annotations[i].pageIndex === targetPage) {
        prevOnPageIdx = i;
        break;
      }
    }
    if (prevOnPageIdx === -1) return;

    const snapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    const reordered = annotations.map(cloneAnnotationItem);
    const tmp = reordered[currentIdx];
    reordered[currentIdx] = reordered[prevOnPageIdx];
    reordered[prevOnPageIdx] = tmp;

    const synced = reordered.map((ann, idx) =>
      ann.type === 'image' ? { ...ann, zIndex: idx } : ann
    );

    set({
      annotations: synced,
      undoStack: pushUndoSnapshot(undoStack, snapshot),
      redoStack: [],
    });
  },

  replaceImageAnnotation: (id, payload) => {
    const { annotations, undoStack, textModifications, pageRotations, deletedPages } = get();
    const target = annotations.find((a) => a.id === id && a.type === 'image');
    if (!target || target.type !== 'image') return;

    const snapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    const keepRatio = target.aspectRatioLocked !== false && payload.naturalWidth > 0 && payload.naturalHeight > 0;
    const nextHeight = keepRatio
      ? Math.max(16, Math.round((target.width * payload.naturalHeight) / payload.naturalWidth))
      : target.height;

    const nextAnnotations = annotations.map((ann) =>
      ann.id === id && ann.type === 'image'
        ? {
            ...ann,
            dataUrl: payload.dataUrl,
            name: payload.name ?? ann.name,
            naturalWidth: payload.naturalWidth,
            naturalHeight: payload.naturalHeight,
            height: nextHeight,
          }
        : ann
    );

    set({
      annotations: nextAnnotations,
      undoStack: pushUndoSnapshot(undoStack, snapshot),
      redoStack: [],
    });
  },

  rotatePage: (pageIndex, deltaAngle) => {
    const { pageRotations, textModifications, annotations, deletedPages, undoStack } = get();
    const snapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    const current = pageRotations[pageIndex] || 0;
    const nextRot = (current + deltaAngle + 360) % 360;
    const nextRotations = { ...pageRotations };
    if (nextRot === 0) {
      delete nextRotations[pageIndex];
    } else {
      nextRotations[pageIndex] = nextRot;
    }
    set({
      pageRotations: nextRotations,
      undoStack: pushUndoSnapshot(undoStack, snapshot),
      redoStack: [],
    });
  },

  deletePage: (pageIndex) => {
    const { deletedPages, textModifications, annotations, pageRotations, undoStack } = get();
    if (deletedPages.includes(pageIndex)) return;

    const snapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    set({
      deletedPages: [...deletedPages, pageIndex],
      selectedTextItemId: null,
      selectedAnnotationId: null,
      undoStack: pushUndoSnapshot(undoStack, snapshot),
      redoStack: [],
    });
  },

  undo: () => {
    const { undoStack, redoStack, textModifications, annotations, pageRotations, deletedPages } = get();
    if (undoStack.length === 0) return;

    const previous = cloneHistoryState(undoStack[undoStack.length - 1]);
    const newUndo = undoStack.slice(0, -1);

    const currentSnapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    set({
      textModifications: previous.textModifications,
      annotations: previous.annotations,
      pageRotations: previous.pageRotations,
      deletedPages: previous.deletedPages,
      undoStack: newUndo,
      redoStack: pushUndoSnapshot(redoStack, currentSnapshot),
      activeTransactionSnapshot: null,
      activeTransactionOwner: null,
    });
  },

  redo: () => {
    const { redoStack, undoStack, textModifications, annotations, pageRotations, deletedPages } = get();
    if (redoStack.length === 0) return;

    const next = cloneHistoryState(redoStack[redoStack.length - 1]);
    const newRedo = redoStack.slice(0, -1);

    const currentSnapshot = cloneHistoryState({
      textModifications,
      annotations,
      pageRotations,
      deletedPages,
    });

    set({
      textModifications: next.textModifications,
      annotations: next.annotations,
      pageRotations: next.pageRotations,
      deletedPages: next.deletedPages,
      undoStack: pushUndoSnapshot(undoStack, currentSnapshot),
      redoStack: newRedo,
      activeTransactionSnapshot: null,
      activeTransactionOwner: null,
    });
  },

  exportPDF: async () => {
    const { documentBytes, textModifications, annotations, pageRotations, deletedPages, fileName } = get();
    if (!documentBytes) return;

    set({ isExporting: true, exportProgress: 'Embedding font glyphs and compiling PDF stream...' });

    try {
      const outputBytes = await exportModifiedPDF(
        documentBytes,
        textModifications,
        annotations,
        pageRotations,
        deletedPages
      );

      const blob = new Blob([outputBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const baseName = fileName.replace(/\.pdf$/i, '');
      link.href = url;
      link.download = `${baseName}-edited.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      set({ isExporting: false, exportProgress: '' });
    } catch (err) {
      console.error('Export failed:', err);
      alert('Failed to export PDF. Check console for details.');
      set({ isExporting: false, exportProgress: '' });
    }
  },

  resetWorkspace: () => {
    set({
      documentBytes: null,
      fileName: '',
      fileSize: 0,
      pdfDocProxy: null,
      pageDimensions: [],
      extractedTextByPage: {},
      textModifications: {},
      annotations: [],
      pageRotations: {},
      deletedPages: [],
      undoStack: [],
      redoStack: [],
      activeTransactionSnapshot: null,
      activeTransactionOwner: null,
      pendingDocumentImport: null,
      selectedTextItemId: null,
      selectedAnnotationId: null,
    });
  },
}));
