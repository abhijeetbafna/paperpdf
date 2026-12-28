import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePDFStore } from '../store/pdfStore';
import { WorkspaceViewportContext } from './Workspace';
import {
  computeClampedToolbarPosition,
  type RectBox,
  type ViewportBounds,
} from '../core/toolbarPosition';
import { syncTextItemPdfCoords } from '../core/pdfCoords';
import type {
  TextAnnotation,
  RectAnnotation,
  FreehandHighlightAnnotation,
  DrawAnnotation,
  ShapeAnnotation,
  SignatureAnnotation,
  ImageAnnotation,
  FormFieldAnnotation,
  ExtractedTextItem,
} from '../types/pdf';
import {
  Trash2,
  Move,
  Check,
  RotateCcw,
  RotateCw,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Minus,
  Plus,
  Copy,
  Lock,
  Unlock,
  ImagePlus,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';

interface PageViewProps {
  pageNumber: number;
}

interface AlignmentGuide {
  type: 'x' | 'y';
  pos: number;
}

type ImageResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface TextEditDraft {
  id: string;
  isAnnotation: boolean; // true = user-added text annotation, false = extracted PDF text item
  originalText: string;
  originalFontFamily: string;
  originalFontName?: string;
  originalFontSize: number;
  originalIsBold?: boolean;
  originalIsItalic?: boolean;
  originalIsUnderline?: boolean;
  originalAlign?: 'left' | 'center' | 'right';
  originalColor: string;
  originalWidth: number;
  originalDomX: number;
  originalDomY: number;

  // Working interactive draft state
  text: string;
  fontFamily: string;
  fontName?: string;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  align: 'left' | 'center' | 'right';
  color: string;
  width: number;
  domX: number;
  domY: number;
  height?: number;
}

const FALLBACK_TEXT_TOOLBAR_SIZE = { width: 560, height: 42 };
const FALLBACK_IMAGE_TOOLBAR_SIZE = { width: 480, height: 40 };
const MIN_IMAGE_SIZE = 16;

function measureWorkspaceViewportBounds(container: HTMLElement | null): ViewportBounds {
  if (!container) {
    return {
      left: 0,
      top: 56,
      right: typeof window !== 'undefined' ? window.innerWidth : 1200,
      bottom: typeof window !== 'undefined' ? Math.max(176, window.innerHeight - 64) : 800,
    };
  }

  const rect = container.getBoundingClientRect();
  const left = rect.left;
  const top = rect.top;
  const right = rect.left + container.clientWidth;

  let bottomReserve = 64;
  const vpBar = document.querySelector('[data-viewport-bar]') as HTMLElement | null;
  if (vpBar) {
    const barRect = vpBar.getBoundingClientRect();
    if (barRect.height > 0 && barRect.top < rect.top + container.clientHeight) {
      bottomReserve = Math.max(64, Math.ceil(rect.top + container.clientHeight - barRect.top + 8));
    }
  }

  const bottom = Math.max(top + 120, rect.top + container.clientHeight - bottomReserve);
  return { left, top, right, bottom };
}

function applyFixedToolbarPosition(
  el: HTMLElement | null,
  anchorRect: RectBox | null,
  fallbackSize: { width: number; height: number },
  lastSizeRef: React.MutableRefObject<{ width: number; height: number }>,
  workspaceContainer: HTMLElement | null
) {
  if (!el || !anchorRect) return;
  const measured = el.getBoundingClientRect();
  const toolbarSize =
    measured.width > 10 && measured.height > 10
      ? { width: measured.width, height: measured.height }
      : lastSizeRef.current.width > 10
        ? lastSizeRef.current
        : fallbackSize;

  if (measured.width > 10 && measured.height > 10) {
    lastSizeRef.current = { width: measured.width, height: measured.height };
  }

  const viewportBounds = measureWorkspaceViewportBounds(workspaceContainer);
  const pos = computeClampedToolbarPosition({
    anchorRect,
    toolbarSize,
    viewportBounds,
    padding: 8,
    gap: 8,
  });

  el.style.left = `${Math.round(pos.left)}px`;
  el.style.top = `${Math.round(pos.top)}px`;
  el.style.maxWidth = `${Math.round(pos.maxWidth)}px`;
  el.style.visibility = pos.isAnchorVisible ? 'visible' : 'hidden';
  el.style.pointerEvents = pos.isAnchorVisible ? 'auto' : 'none';
  el.dataset.placement = pos.placement;
  el.dataset.anchorVisible = String(pos.isAnchorVisible);
}

let idSeq = 0;
function nextEntityId(prefix: string): string {
  idSeq += 1;
  return `${prefix}-${Date.now()}-${idSeq}`;
}

const IMAGE_RESIZE_HANDLES: Array<{
  handle: ImageResizeHandle;
  className: string;
  label: string;
}> = [
  { handle: 'nw', className: '-top-1.5 -left-1.5 cursor-nwse-resize', label: 'Resize top-left' },
  { handle: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize', label: 'Resize top' },
  { handle: 'ne', className: '-top-1.5 -right-1.5 cursor-nesw-resize', label: 'Resize top-right' },
  { handle: 'e', className: 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize', label: 'Resize right' },
  { handle: 'se', className: '-bottom-1.5 -right-1.5 cursor-nwse-resize', label: 'Resize bottom-right' },
  { handle: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize', label: 'Resize bottom' },
  { handle: 'sw', className: '-bottom-1.5 -left-1.5 cursor-nesw-resize', label: 'Resize bottom-left' },
  { handle: 'w', className: 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize', label: 'Resize left' },
];

export const PageView: React.FC<PageViewProps> = ({ pageNumber }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useContext(WorkspaceViewportContext);

  const textAnchorRef = useRef<HTMLDivElement | null>(null);
  const textToolbarRef = useRef<HTMLDivElement | null>(null);
  const textToolbarSizeRef = useRef(FALLBACK_TEXT_TOOLBAR_SIZE);

  const selectedImageRef = useRef<HTMLDivElement | null>(null);
  const imageToolbarRef = useRef<HTMLDivElement | null>(null);
  const imageToolbarSizeRef = useRef(FALLBACK_IMAGE_TOOLBAR_SIZE);
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);

  const {
    pdfDocProxy,
    pageDimensions,
    extractedTextByPage,
    textModifications,
    annotations,
    pageRotations,
    deletedPages,
    zoom,
    activeTool,
    drawColor,
    drawStrokeWidth,
    highlightColor,
    shapeType,
    selectedTextItemId,
    selectedAnnotationId,
    selectTextItem,
    selectAnnotation,
    beginHistoryTransaction,
    commitHistoryTransaction,
    discardHistoryTransaction,
    updateTextItem,
    deleteTextItem,
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
    bringAnnotationForward,
    sendAnnotationBackward,
    replaceImageAnnotation,
  } = usePDFStore();

  // Deterministic Text Editing Session State
  const [textEditDraft, setTextEditDraft] = useState<TextEditDraft | null>(null);
  const textEditDraftRef = useRef<TextEditDraft | null>(null);

  useEffect(() => {
    textEditDraftRef.current = textEditDraft;
  }, [textEditDraft]);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);

  // Active Alignment Guide lines (both Vertical & Horizontal)
  const [activeGuides, setActiveGuides] = useState<AlignmentGuide[]>([]);

  // Unified Element Dragging State
  const [draggingItem, setDraggingItem] = useState<{
    type: 'annotation' | 'textItem' | 'drawing';
    id: string;
    isTextAnnotation?: boolean;
    fontSize?: number;
    startX: number;
    startY: number;
    initialDomX: number;
    initialDomY: number;
    initialPdfX?: number;
    initialPdfY?: number;
    width: number;
    height: number;
    initialPoints?: { x: number; y: number }[];
  } | null>(null);

  // Text Box Horizontal Resize Drag State
  const [resizingTextItem, setResizingTextItem] = useState<{
    id: string;
    isAnnotation: boolean;
    startX: number;
    initialWidth: number;
  } | null>(null);

  // Image 8-Handle Resize Drag State
  const [resizingImage, setResizingImage] = useState<{
    id: string;
    handle: ImageResizeHandle;
    startX: number;
    startY: number;
    initialDomX: number;
    initialDomY: number;
    initialWidth: number;
    initialHeight: number;
    aspectRatio: number;
    aspectRatioLocked: boolean;
  } | null>(null);

  // Auto-straightening straight highlighter state
  const [isHighlightDrawing, setIsHighlightDrawing] = useState(false);
  const [highlightStart, setHighlightStart] = useState<{ x: number; y: number } | null>(null);
  const [highlightCurrent, setHighlightCurrent] = useState<{ x: number; y: number } | null>(null);

  // Drag-to-rect state for Whiteout and Redaction
  const [isRectDragging, setIsRectDragging] = useState(false);
  const [rectStart, setRectStart] = useState<{ x: number; y: number } | null>(null);
  const [rectCurrent, setRectCurrent] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  // Freehand Pen Drawing state
  const [isPenDrawing, setIsPenDrawing] = useState(false);
  const [penPoints, setPenPoints] = useState<{ x: number; y: number }[]>([]);

  // Vector Shape Dragging state
  const [isShapeDragging, setIsShapeDragging] = useState(false);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [shapeCurrent, setShapeCurrent] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  const pageIndex = pageNumber - 1;
  const txOwnerId = `page-${pageNumber}`;
  const isDeleted = deletedPages.includes(pageIndex);
  const pageDim = pageDimensions.find((p) => p.pageNumber === pageNumber);
  const userRotation = pageRotations[pageIndex] || 0;
  const isUserRotated90 = (userRotation % 180) !== 0;
  const totalCanvasRotation = ((pageDim?.rotation || 0) + userRotation) % 360;

  const unzoomedPageWidth = pageDim ? (isUserRotated90 ? pageDim.height : pageDim.width) : 595;
  const unzoomedPageHeight = pageDim ? (isUserRotated90 ? pageDim.width : pageDim.height) : 842;

  // Helper to map PDF font names accurately to CSS font-family
  const getFontFamilyCss = (fontFamily?: string, fontName?: string) => {
    if (fontName) {
      const cleanFontName = fontName.replace(/^[A-Z]{6}\+/, '');
      if (cleanFontName) {
        if (/times|serif/i.test(cleanFontName)) return '"Times New Roman", Times, Georgia, serif';
        if (/courier|mono/i.test(cleanFontName)) return '"Courier New", Courier, monospace';
        if (/helvetica/i.test(cleanFontName)) return 'Helvetica, Arial, sans-serif';
        if (/arial/i.test(cleanFontName)) return 'Arial, Helvetica, sans-serif';
        if (/georgia/i.test(cleanFontName)) return 'Georgia, serif';
        if (/garamond/i.test(cleanFontName)) return 'Garamond, serif';
        if (/calibri/i.test(cleanFontName)) return 'Calibri, sans-serif';
        if (/roboto/i.test(cleanFontName)) return 'Roboto, sans-serif';
        return `"${cleanFontName}", sans-serif`;
      }
    }
    if (fontFamily === 'Times-Roman' || fontFamily === 'serif') return '"Times New Roman", Times, Georgia, serif';
    if (fontFamily === 'Courier' || fontFamily === 'monospace') return '"Courier New", Courier, monospace';
    if (fontFamily === 'Helvetica' || fontFamily === 'sans-serif') return 'Helvetica, Arial, sans-serif';
    return fontFamily || 'sans-serif';
  };

  // Sync draft changes into store (without pushing intermediate history snapshots)
  const syncDraftToStore = (draft: TextEditDraft) => {
    const synced = pageDim
      ? syncTextItemPdfCoords({ domX: draft.domX, domY: draft.domY, fontSize: draft.fontSize }, pageDim)
      : null;

    if (draft.isAnnotation) {
      updateAnnotation(
        draft.id,
        {
          text: draft.text,
          fontFamily: draft.fontFamily,
          fontName: draft.fontName,
          fontSize: draft.fontSize,
          isBold: draft.isBold,
          isItalic: draft.isItalic,
          isUnderline: draft.isUnderline,
          align: draft.align,
          color: draft.color,
          width: draft.width,
          domX: draft.domX,
          domY: draft.domY,
          ...(synced ? { x: synced.x, y: synced.y } : {}),
        },
        { recordHistory: false }
      );
    } else {
      updateTextItem(
        draft.id,
        {
          text: draft.text,
          fontFamily: draft.fontFamily,
          fontName: draft.fontName,
          fontSize: draft.fontSize,
          isBold: draft.isBold,
          isItalic: draft.isItalic,
          isUnderline: draft.isUnderline,
          align: draft.align,
          color: draft.color,
          width: draft.width,
          domX: draft.domX,
          domY: draft.domY,
          ...(synced ? { x: synced.x, y: synced.y } : {}),
          isModified: true,
        },
        { recordHistory: false }
      );
    }
  };

  const closeLocalDraftOnly = (commit: boolean) => {
    const draft = textEditDraftRef.current;
    if (!draft) return;

    const hasDraftChanges =
      draft.text !== draft.originalText ||
      draft.fontFamily !== draft.originalFontFamily ||
      draft.fontName !== draft.originalFontName ||
      draft.fontSize !== draft.originalFontSize ||
      Boolean(draft.isBold) !== Boolean(draft.originalIsBold) ||
      Boolean(draft.isItalic) !== Boolean(draft.originalIsItalic) ||
      Boolean(draft.isUnderline) !== Boolean(draft.originalIsUnderline) ||
      (draft.align || 'left') !== (draft.originalAlign || 'left') ||
      draft.color !== draft.originalColor ||
      draft.width !== draft.originalWidth ||
      draft.domX !== draft.originalDomX ||
      draft.domY !== draft.originalDomY;

    if (commit) {
      if (!draft.isAnnotation && !hasDraftChanges) {
        discardHistoryTransaction(txOwnerId);
      } else {
        if (hasDraftChanges) {
          syncDraftToStore(draft);
        }
        commitHistoryTransaction(txOwnerId);
      }
    } else {
      discardHistoryTransaction(txOwnerId);
    }

    textEditDraftRef.current = null;
    setTextEditDraft(null);
    setEditingItemId(null);
    setEditingAnnotationId(null);
  };

  const commitEditDraft = () => {
    if (!textEditDraftRef.current) return;
    closeLocalDraftOnly(true);
    selectTextItem(null);
    selectAnnotation(null);
  };

  const discardEditDraft = () => {
    if (!textEditDraftRef.current) return;
    closeLocalDraftOnly(false);
    selectTextItem(null);
    selectAnnotation(null);
  };

  const deleteActiveDraft = () => {
    const draft = textEditDraftRef.current;
    if (!draft) return;

    // Discard/close active transaction cleanly first, then delete as 1 undoable step
    discardHistoryTransaction(txOwnerId);
    if (draft.isAnnotation) {
      deleteAnnotation(draft.id);
    } else {
      deleteTextItem(draft.id);
    }

    textEditDraftRef.current = null;
    setTextEditDraft(null);
    setEditingItemId(null);
    setEditingAnnotationId(null);
    selectTextItem(null);
    selectAnnotation(null);
  };

  const closeLocalDraftRef = useRef(closeLocalDraftOnly);
  const commitEditDraftRef = useRef(commitEditDraft);
  const discardEditDraftRef = useRef(discardEditDraft);
  useEffect(() => {
    closeLocalDraftRef.current = closeLocalDraftOnly;
    commitEditDraftRef.current = commitEditDraft;
    discardEditDraftRef.current = discardEditDraft;
  });

  // Render Canvas with exact 1:1 scale
  useEffect(() => {
    if (!pdfDocProxy || !canvasRef.current || isDeleted || !pageDim) return;

    let renderTask: any = null;
    let isCancelled = false;

    const render = async () => {
      try {
        const page = await pdfDocProxy.getPage(pageNumber);
        if (isCancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale: zoom, rotation: totalCanvasRotation });
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) return;

        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.save();
        context.scale(outputScale, outputScale);

        context.fillStyle = '#FFFFFF';
        context.fillRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({
          canvasContext: context,
          viewport: viewport,
        });

        await renderTask.promise;
        context.restore();
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.warn(`Render error on page ${pageNumber}:`, err);
        }
      }
    };

    render();

    return () => {
      isCancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {}
      }
    };
  }, [pdfDocProxy, pageNumber, zoom, totalCanvasRotation, isDeleted, pageDim]);

  // Clean up any active text editing session when active tool changes away
  useEffect(() => {
    if (activeTool !== 'edit-text' && activeTool !== 'add-text' && activeTool !== 'select') {
      if (textEditDraftRef.current) {
        commitEditDraftRef.current();
      }
    }
  }, [activeTool]);

  // Global Escape & click-outside handler so users can always exit editing mode cleanly
  useEffect(() => {
    if (!textEditDraft) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        discardEditDraftRef.current();
      }
    };

    const handleGlobalMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('textarea') || target.closest('[data-testid="rich-text-toolbar"]')) {
        return;
      }
      commitEditDraftRef.current();
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('mousedown', handleGlobalMouseDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('mousedown', handleGlobalMouseDown);
    };
  }, [textEditDraft]);

  // Multi-page auto-commit: close & commit local draft when selection moves to another item/page
  useEffect(() => {
    const draft = textEditDraftRef.current;
    if (!draft) return;
    const stillSelected = draft.isAnnotation
      ? selectedAnnotationId === draft.id
      : selectedTextItemId === draft.id;
    if (!stillSelected) {
      closeLocalDraftRef.current(true);
    }
  }, [selectedTextItemId, selectedAnnotationId]);

  // Selected ImageAnnotation on this page (for clamped fixed HUD)
  const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
  const orderedPageAnnotations = pageAnnotations
    .map((ann, idx) => ({
      ann,
      z: (ann as { zIndex?: number }).zIndex ?? idx,
      idx,
    }))
    .sort((a, b) => (a.z !== b.z ? a.z - b.z : a.idx - b.idx))
    .map((entry) => entry.ann);

  const selectedImageAnn =
    pageAnnotations.find(
      (a): a is ImageAnnotation => a.type === 'image' && a.id === selectedAnnotationId
    ) ?? null;

  // Clamped Floating Rich-Text Toolbar Positioning (useLayoutEffect + ResizeObserver)
  const getTextAnchorRect = (): RectBox | null => {
    const draft = textEditDraftRef.current;
    if (!draft) return null;
    const anchorElRect = textAnchorRef.current?.getBoundingClientRect();
    if (anchorElRect && anchorElRect.width > 0 && anchorElRect.height > 0) {
      return {
        left: anchorElRect.left,
        top: anchorElRect.top,
        width: anchorElRect.width,
        height: anchorElRect.height,
      };
    }
    const pageRect = pageContainerRef.current?.getBoundingClientRect();
    if (!pageRect) return null;
    return {
      left: pageRect.left + draft.domX * zoom,
      top: pageRect.top + draft.domY * zoom,
      width: Math.max(60, (draft.width || 80) * zoom),
      height: Math.max(20, (draft.height || 20) * zoom),
    };
  };

  const getTextAnchorRectRef = useRef(getTextAnchorRect);
  useEffect(() => {
    getTextAnchorRectRef.current = getTextAnchorRect;
  });

  useLayoutEffect(() => {
    if (!textEditDraft || isDeleted || !pageDim) return;
    const toolbarEl = textToolbarRef.current;
    const workspaceEl =
      workspaceRef?.current ??
      (document.querySelector('[data-workspace-viewport]') as HTMLElement | null);

    const updatePosition = () => {
      const anchor = getTextAnchorRectRef.current();
      applyFixedToolbarPosition(
        toolbarEl,
        anchor,
        FALLBACK_TEXT_TOOLBAR_SIZE,
        textToolbarSizeRef,
        workspaceEl
      );
    };

    updatePosition();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            updatePosition();
          })
        : null;
    if (ro) {
      if (toolbarEl) ro.observe(toolbarEl);
      if (workspaceEl) ro.observe(workspaceEl);
    }

    workspaceEl?.addEventListener('scroll', updatePosition, { passive: true });
    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);

    return () => {
      ro?.disconnect();
      workspaceEl?.removeEventListener('scroll', updatePosition);
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
    };
  }, [textEditDraft, zoom, userRotation, isDeleted, pageDim, workspaceRef]);

  // Clamped Floating Image HUD Positioning (useLayoutEffect + ResizeObserver)
  const getImageAnchorRect = (): RectBox | null => {
    if (!selectedImageAnn) return null;
    const imgElRect = selectedImageRef.current?.getBoundingClientRect();
    if (imgElRect && imgElRect.width > 0 && imgElRect.height > 0) {
      return {
        left: imgElRect.left,
        top: imgElRect.top,
        width: imgElRect.width,
        height: imgElRect.height,
      };
    }
    const pageRect = pageContainerRef.current?.getBoundingClientRect();
    if (!pageRect) return null;
    return {
      left: pageRect.left + selectedImageAnn.domX * zoom,
      top: pageRect.top + selectedImageAnn.domY * zoom,
      width: selectedImageAnn.width * zoom,
      height: selectedImageAnn.height * zoom,
    };
  };

  const getImageAnchorRectRef = useRef(getImageAnchorRect);
  useEffect(() => {
    getImageAnchorRectRef.current = getImageAnchorRect;
  });

  useLayoutEffect(() => {
    if (!selectedImageAnn || isDeleted || !pageDim) return;
    const toolbarEl = imageToolbarRef.current;
    const workspaceEl =
      workspaceRef?.current ??
      (document.querySelector('[data-workspace-viewport]') as HTMLElement | null);

    const updatePosition = () => {
      const anchor = getImageAnchorRectRef.current();
      applyFixedToolbarPosition(
        toolbarEl,
        anchor,
        FALLBACK_IMAGE_TOOLBAR_SIZE,
        imageToolbarSizeRef,
        workspaceEl
      );
    };

    updatePosition();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            updatePosition();
          })
        : null;
    if (ro) {
      if (toolbarEl) ro.observe(toolbarEl);
      if (workspaceEl) ro.observe(workspaceEl);
    }

    workspaceEl?.addEventListener('scroll', updatePosition, { passive: true });
    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);

    return () => {
      ro?.disconnect();
      workspaceEl?.removeEventListener('scroll', updatePosition);
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
    };
  }, [selectedImageAnn, zoom, userRotation, isDeleted, pageDim, workspaceRef]);

  const textItems = extractedTextByPage[pageNumber] || [];
  const currentHighlightColor = highlightColor || '#fef08a';

  // Window-level mousemove / mouseup listeners during active pointer interactions
  const pointerMoveRef = useRef<(e: MouseEvent) => void>(() => {});
  const pointerUpRef = useRef<() => void>(() => {});

  const handleWindowMouseMove = (e: MouseEvent) => {
    if (!pageDim) return;
    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!rect) return;

    // 1. Image 8-handle resizing
    if (resizingImage) {
      const deltaX = (e.clientX - resizingImage.startX) / zoom;
      const deltaY = (e.clientY - resizingImage.startY) / zoom;
      const {
        handle,
        initialDomX,
        initialDomY,
        initialWidth,
        initialHeight,
        aspectRatio,
        aspectRatioLocked,
      } = resizingImage;

      const maxPageW = unzoomedPageWidth;
      const maxPageH = unzoomedPageHeight;
      const initialRight = initialDomX + initialWidth;
      const initialBottom = initialDomY + initialHeight;
      const isCorner = handle === 'nw' || handle === 'ne' || handle === 'sw' || handle === 'se';
      const lockAspect = isCorner && (e.shiftKey ? !aspectRatioLocked : aspectRatioLocked);

      let nextDomX = initialDomX;
      let nextDomY = initialDomY;
      let nextWidth = initialWidth;
      let nextHeight = initialHeight;

      if (lockAspect && aspectRatio > 0) {
        const minW = Math.max(MIN_IMAGE_SIZE, MIN_IMAGE_SIZE * aspectRatio);
        const minH = Math.max(MIN_IMAGE_SIZE, MIN_IMAGE_SIZE / aspectRatio);

        if (handle === 'se') {
          const maxW = Math.max(minW, maxPageW - initialDomX);
          const maxH = Math.max(minH, maxPageH - initialDomY);
          const candW = Math.max(minW, Math.min(maxW, initialWidth + deltaX));
          const candH = Math.max(minH, Math.min(maxH, initialHeight + deltaY));
          if (Math.abs(deltaX) >= Math.abs(deltaY * aspectRatio)) {
            nextWidth = candW;
            nextHeight = nextWidth / aspectRatio;
            if (nextHeight > maxH) {
              nextHeight = maxH;
              nextWidth = nextHeight * aspectRatio;
            }
          } else {
            nextHeight = candH;
            nextWidth = nextHeight * aspectRatio;
            if (nextWidth > maxW) {
              nextWidth = maxW;
              nextHeight = nextWidth / aspectRatio;
            }
          }
          nextDomX = initialDomX;
          nextDomY = initialDomY;
        } else if (handle === 'nw') {
          const anchorX = initialRight;
          const anchorY = initialBottom;
          const maxW = Math.max(minW, anchorX);
          const maxH = Math.max(minH, anchorY);
          const candW = Math.max(minW, Math.min(maxW, initialWidth - deltaX));
          const candH = Math.max(minH, Math.min(maxH, initialHeight - deltaY));
          if (Math.abs(deltaX) >= Math.abs(deltaY * aspectRatio)) {
            nextWidth = candW;
            nextHeight = nextWidth / aspectRatio;
            if (nextHeight > maxH) {
              nextHeight = maxH;
              nextWidth = nextHeight * aspectRatio;
            }
          } else {
            nextHeight = candH;
            nextWidth = nextHeight * aspectRatio;
            if (nextWidth > maxW) {
              nextWidth = maxW;
              nextHeight = nextWidth / aspectRatio;
            }
          }
          nextDomX = anchorX - nextWidth;
          nextDomY = anchorY - nextHeight;
        } else if (handle === 'ne') {
          const anchorX = initialDomX;
          const anchorY = initialBottom;
          const maxW = Math.max(minW, maxPageW - anchorX);
          const maxH = Math.max(minH, anchorY);
          const candW = Math.max(minW, Math.min(maxW, initialWidth + deltaX));
          const candH = Math.max(minH, Math.min(maxH, initialHeight - deltaY));
          if (Math.abs(deltaX) >= Math.abs(deltaY * aspectRatio)) {
            nextWidth = candW;
            nextHeight = nextWidth / aspectRatio;
            if (nextHeight > maxH) {
              nextHeight = maxH;
              nextWidth = nextHeight * aspectRatio;
            }
          } else {
            nextHeight = candH;
            nextWidth = nextHeight * aspectRatio;
            if (nextWidth > maxW) {
              nextWidth = maxW;
              nextHeight = nextWidth / aspectRatio;
            }
          }
          nextDomX = anchorX;
          nextDomY = anchorY - nextHeight;
        } else if (handle === 'sw') {
          const anchorX = initialRight;
          const anchorY = initialDomY;
          const maxW = Math.max(minW, anchorX);
          const maxH = Math.max(minH, maxPageH - anchorY);
          const candW = Math.max(minW, Math.min(maxW, initialWidth - deltaX));
          const candH = Math.max(minH, Math.min(maxH, initialHeight + deltaY));
          if (Math.abs(deltaX) >= Math.abs(deltaY * aspectRatio)) {
            nextWidth = candW;
            nextHeight = nextWidth / aspectRatio;
            if (nextHeight > maxH) {
              nextHeight = maxH;
              nextWidth = nextHeight * aspectRatio;
            }
          } else {
            nextHeight = candH;
            nextWidth = nextHeight * aspectRatio;
            if (nextWidth > maxW) {
              nextWidth = maxW;
              nextHeight = nextWidth / aspectRatio;
            }
          }
          nextDomX = anchorX - nextWidth;
          nextDomY = anchorY;
        }
      } else {
        let left = initialDomX;
        let top = initialDomY;
        let right = initialRight;
        let bottom = initialBottom;

        if (handle.includes('w')) {
          left = Math.max(0, Math.min(initialRight - MIN_IMAGE_SIZE, initialDomX + deltaX));
        }
        if (handle.includes('e')) {
          right = Math.min(maxPageW, Math.max(initialDomX + MIN_IMAGE_SIZE, initialRight + deltaX));
        }
        if (handle.includes('n')) {
          top = Math.max(0, Math.min(initialBottom - MIN_IMAGE_SIZE, initialDomY + deltaY));
        }
        if (handle.includes('s')) {
          bottom = Math.min(maxPageH, Math.max(initialDomY + MIN_IMAGE_SIZE, initialBottom + deltaY));
        }

        nextDomX = left;
        nextDomY = top;
        nextWidth = Math.max(MIN_IMAGE_SIZE, right - left);
        nextHeight = Math.max(MIN_IMAGE_SIZE, bottom - top);
      }

      updateAnnotation(
        resizingImage.id,
        {
          domX: Math.round(nextDomX),
          domY: Math.round(nextDomY),
          width: Math.round(nextWidth),
          height: Math.round(nextHeight),
        },
        { recordHistory: false }
      );
      return;
    }

    // 2. Text Box Width Resizing
    if (resizingTextItem) {
      const deltaX = (e.clientX - resizingTextItem.startX) / zoom;
      const newWidth = Math.max(40, Math.round(resizingTextItem.initialWidth + deltaX));
      if (resizingTextItem.isAnnotation) {
        updateAnnotation(resizingTextItem.id, { width: newWidth }, { recordHistory: false });
      } else {
        updateTextItem(resizingTextItem.id, { width: newWidth }, { recordHistory: false });
      }
      if (textEditDraftRef.current && textEditDraftRef.current.id === resizingTextItem.id) {
        setTextEditDraft((prev) => (prev ? { ...prev, width: newWidth } : null));
      }
      return;
    }

    // 3. Dragging of Elements with Horizontal & Vertical Alignment Snapping
    if (draggingItem) {
      const deltaX = (e.clientX - draggingItem.startX) / zoom;
      const deltaY = (e.clientY - draggingItem.startY) / zoom;

      let rawDomX = draggingItem.initialDomX + deltaX;
      let rawDomY = draggingItem.initialDomY + deltaY;

      const w = draggingItem.width || 60;
      const h = draggingItem.height || 20;

      const guides: AlignmentGuide[] = [];
      const snapThreshold = 5.0;

      const pageCenterX = unzoomedPageWidth / 2;
      const pageCenterY = unzoomedPageHeight / 2;

      if (Math.abs(rawDomX + w / 2 - pageCenterX) < snapThreshold) {
        rawDomX = pageCenterX - w / 2;
        guides.push({ type: 'x', pos: pageCenterX });
      } else if (Math.abs(rawDomX - pageCenterX) < snapThreshold) {
        rawDomX = pageCenterX;
        guides.push({ type: 'x', pos: pageCenterX });
      } else if (Math.abs(rawDomX + w - pageCenterX) < snapThreshold) {
        rawDomX = pageCenterX - w;
        guides.push({ type: 'x', pos: pageCenterX });
      }

      if (Math.abs(rawDomY + h / 2 - pageCenterY) < snapThreshold) {
        rawDomY = pageCenterY - h / 2;
        guides.push({ type: 'y', pos: pageCenterY });
      } else if (Math.abs(rawDomY - pageCenterY) < snapThreshold) {
        rawDomY = pageCenterY;
        guides.push({ type: 'y', pos: pageCenterY });
      } else if (Math.abs(rawDomY + h - pageCenterY) < snapThreshold) {
        rawDomY = pageCenterY - h;
        guides.push({ type: 'y', pos: pageCenterY });
      }

      for (const item of textItems) {
        if (item.id === draggingItem.id || item.isDeleted) continue;
        const itemW = item.width || 50;
        const itemH = item.height || 16;

        if (Math.abs(rawDomX - item.domX) < snapThreshold) {
          rawDomX = item.domX;
          guides.push({ type: 'x', pos: item.domX });
        } else if (Math.abs(rawDomX + w - (item.domX + itemW)) < snapThreshold) {
          rawDomX = item.domX + itemW - w;
          guides.push({ type: 'x', pos: item.domX + itemW });
        } else if (Math.abs(rawDomX + w / 2 - (item.domX + itemW / 2)) < snapThreshold) {
          rawDomX = item.domX + itemW / 2 - w / 2;
          guides.push({ type: 'x', pos: item.domX + itemW / 2 });
        }

        if (Math.abs(rawDomY - item.domY) < snapThreshold) {
          rawDomY = item.domY;
          guides.push({ type: 'y', pos: item.domY });
        } else if (Math.abs(rawDomY + h - (item.domY + itemH)) < snapThreshold) {
          rawDomY = item.domY + itemH - h;
          guides.push({ type: 'y', pos: item.domY + itemH });
        } else if (Math.abs(rawDomY + h / 2 - (item.domY + itemH / 2)) < snapThreshold) {
          rawDomY = item.domY + itemH / 2 - h / 2;
          guides.push({ type: 'y', pos: item.domY + itemH / 2 });
        }
      }

      for (const ann of pageAnnotations) {
        if (ann.id === draggingItem.id) continue;
        if (!('domX' in ann) || !('domY' in ann)) continue;
        const domAnn = ann as { domX: number; domY: number; width?: number; height?: number };
        const annW = domAnn.width || 50;
        const annH = domAnn.height || 16;

        if (Math.abs(rawDomX - domAnn.domX) < snapThreshold) {
          rawDomX = domAnn.domX;
          guides.push({ type: 'x', pos: domAnn.domX });
        } else if (Math.abs(rawDomX + w / 2 - (domAnn.domX + annW / 2)) < snapThreshold) {
          rawDomX = domAnn.domX + annW / 2 - w / 2;
          guides.push({ type: 'x', pos: domAnn.domX + annW / 2 });
        }

        if (Math.abs(rawDomY - domAnn.domY) < snapThreshold) {
          rawDomY = domAnn.domY;
          guides.push({ type: 'y', pos: domAnn.domY });
        } else if (Math.abs(rawDomY + h / 2 - (domAnn.domY + annH / 2)) < snapThreshold) {
          rawDomY = domAnn.domY + annH / 2 - h / 2;
          guides.push({ type: 'y', pos: domAnn.domY + annH / 2 });
        }
      }

      setActiveGuides(guides);

      if (draggingItem.type === 'annotation') {
        const maxX = Math.max(0, unzoomedPageWidth - Math.min(w, unzoomedPageWidth));
        const maxY = Math.max(0, unzoomedPageHeight - Math.min(h, unzoomedPageHeight));
        const nextDomX = Math.round(Math.max(0, Math.min(maxX, rawDomX)));
        const nextDomY = Math.round(Math.max(0, Math.min(maxY, rawDomY)));

        const synced = draggingItem.isTextAnnotation
          ? syncTextItemPdfCoords(
              { domX: nextDomX, domY: nextDomY, fontSize: draggingItem.fontSize || 12 },
              pageDim
            )
          : null;

        updateAnnotation(
          draggingItem.id,
          {
            domX: nextDomX,
            domY: nextDomY,
            ...(synced ? { x: synced.x, y: synced.y } : {}),
          },
          { recordHistory: false }
        );
        if (textEditDraftRef.current && textEditDraftRef.current.id === draggingItem.id) {
          setTextEditDraft((prev) => (prev ? { ...prev, domX: nextDomX, domY: nextDomY } : null));
        }
      } else if (draggingItem.type === 'textItem') {
        const nextDomX = Math.round(Math.max(0, Math.min(unzoomedPageWidth - 10, rawDomX)));
        const nextDomY = Math.round(Math.max(0, Math.min(unzoomedPageHeight - 10, rawDomY)));
        const synced = syncTextItemPdfCoords(
          { domX: nextDomX, domY: nextDomY, fontSize: draggingItem.fontSize || 12 },
          pageDim
        );
        updateTextItem(
          draggingItem.id,
          {
            domX: nextDomX,
            domY: nextDomY,
            x: synced.x,
            y: synced.y,
          },
          { recordHistory: false }
        );
        if (textEditDraftRef.current && textEditDraftRef.current.id === draggingItem.id) {
          setTextEditDraft((prev) => (prev ? { ...prev, domX: nextDomX, domY: nextDomY } : null));
        }
      } else if (draggingItem.type === 'drawing' && draggingItem.initialPoints) {
        const translatedPoints = draggingItem.initialPoints.map((p) => ({
          x: Math.round(p.x + deltaX),
          y: Math.round(p.y + deltaY),
        }));
        updateAnnotation(
          draggingItem.id,
          { points: translatedPoints },
          { recordHistory: false }
        );
      }
      return;
    }

    // 4. Freehand Pen Drawing
    if (isPenDrawing) {
      const currentX = (e.clientX - rect.left) / zoom;
      const currentY = (e.clientY - rect.top) / zoom;
      setPenPoints((prev) => [...prev, { x: Math.round(currentX), y: Math.round(currentY) }]);
      return;
    }

    // 5. Vector Shape Dragging
    if (isShapeDragging && shapeStart) {
      const currentX = (e.clientX - rect.left) / zoom;
      const currentY = (e.clientY - rect.top) / zoom;

      const minX = Math.min(shapeStart.x, currentX);
      const minY = Math.min(shapeStart.y, currentY);
      const width = Math.abs(currentX - shapeStart.x);
      const height = Math.abs(currentY - shapeStart.y);

      setShapeCurrent({ x: minX, y: minY, width, height });
      return;
    }

    // 6. Auto-straightening highlighter drag
    if (isHighlightDrawing && highlightStart) {
      const currentX = (e.clientX - rect.left) / zoom;
      const hitItem = textItems.find(
        (item) =>
          currentX >= item.domX - 8 &&
          currentX <= item.domX + item.width + 8 &&
          Math.abs(highlightStart.y - (item.domY + item.height / 2)) < 12
      );
      const lockedY = hitItem ? hitItem.domY + hitItem.height / 2 : highlightStart.y;
      setHighlightCurrent({ x: currentX, y: lockedY });
      return;
    }

    // 7. Drag for Whiteout / Redact
    if (isRectDragging && rectStart) {
      const currentX = (e.clientX - rect.left) / zoom;
      const currentY = (e.clientY - rect.top) / zoom;

      const minX = Math.min(rectStart.x, currentX);
      const minY = Math.min(rectStart.y, currentY);
      const width = Math.abs(currentX - rectStart.x);
      const height = Math.abs(currentY - rectStart.y);

      setRectCurrent({ x: minX, y: minY, width, height });
    }
  };

  const handleWindowMouseUp = () => {
    if (resizingImage) {
      setResizingImage(null);
      commitHistoryTransaction(txOwnerId);
    }

    if (resizingTextItem) {
      const isEditingSame = textEditDraftRef.current?.id === resizingTextItem.id;
      setResizingTextItem(null);
      if (!isEditingSame) {
        commitHistoryTransaction(txOwnerId);
      }
    }

    if (draggingItem) {
      const isEditingSame = textEditDraftRef.current?.id === draggingItem.id;
      setDraggingItem(null);
      setActiveGuides([]);
      if (!isEditingSame) {
        commitHistoryTransaction(txOwnerId);
      }
    }

    if (isPenDrawing) {
      if (penPoints.length > 1) {
        const newAnn: DrawAnnotation = {
          id: nextEntityId('ann-draw'),
          type: 'draw',
          pageIndex,
          points: penPoints,
          color: drawColor || '#2563eb',
          strokeWidth: drawStrokeWidth || 3,
          opacity: 1.0,
        };
        addAnnotation(newAnn);
      }
      setIsPenDrawing(false);
      setPenPoints([]);
    }

    if (isShapeDragging) {
      if (shapeCurrent && shapeCurrent.width > 4 && shapeCurrent.height > 4) {
        const newAnn: ShapeAnnotation = {
          id: nextEntityId('ann-shape'),
          type: 'shape',
          shapeType: shapeType || 'rectangle',
          pageIndex,
          domX: Math.round(shapeCurrent.x),
          domY: Math.round(shapeCurrent.y),
          width: Math.round(shapeCurrent.width),
          height: Math.round(shapeCurrent.height),
          strokeColor: drawColor || '#2563eb',
          fillColor: undefined,
          strokeWidth: drawStrokeWidth || 2,
          opacity: 1.0,
        };
        addAnnotation(newAnn);
      }
      setIsShapeDragging(false);
      setShapeStart(null);
      setShapeCurrent(null);
    }

    if (isHighlightDrawing) {
      if (highlightStart && highlightCurrent) {
        const minX = Math.min(highlightStart.x, highlightCurrent.x);
        const maxX = Math.max(highlightStart.x, highlightCurrent.x);
        const strokeY = highlightStart.y;

        if (maxX - minX > 4) {
          const newAnn: FreehandHighlightAnnotation = {
            id: nextEntityId('ann-freehand'),
            type: 'freehand-highlight',
            pageIndex,
            points: [
              { x: Math.round(minX), y: Math.round(strokeY) },
              { x: Math.round(maxX), y: Math.round(strokeY) },
            ],
            color: currentHighlightColor,
            strokeWidth: 16,
            opacity: 0.55,
          };
          addAnnotation(newAnn);
        }
      }
      setIsHighlightDrawing(false);
      setHighlightStart(null);
      setHighlightCurrent(null);
    }

    if (isRectDragging) {
      if (rectCurrent && rectCurrent.width > 4 && rectCurrent.height > 4) {
        const isRedact = activeTool === 'redact';
        const newAnn: RectAnnotation = {
          id: nextEntityId(isRedact ? 'ann-redact' : 'ann-whiteout'),
          type: isRedact ? 'redact' : 'whiteout',
          pageIndex,
          domX: Math.round(rectCurrent.x),
          domY: Math.round(rectCurrent.y),
          width: Math.round(rectCurrent.width),
          height: Math.round(rectCurrent.height),
          color: isRedact ? '#000000' : '#ffffff',
          opacity: 1.0,
        };
        addAnnotation(newAnn);
      }
      setIsRectDragging(false);
      setRectStart(null);
      setRectCurrent(null);
    }
  };

  useEffect(() => {
    pointerMoveRef.current = handleWindowMouseMove;
    pointerUpRef.current = handleWindowMouseUp;
  });

  const hasActivePointerOp = Boolean(
    draggingItem ||
      resizingTextItem ||
      resizingImage ||
      isPenDrawing ||
      isShapeDragging ||
      isHighlightDrawing ||
      isRectDragging
  );

  useEffect(() => {
    if (!hasActivePointerOp) return;
    const onMove = (e: MouseEvent) => pointerMoveRef.current(e);
    const onUp = () => pointerUpRef.current();
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [hasActivePointerOp]);

  if (isDeleted || !pageDim) return null;

  // Scaled dimensions
  const pageWidth = Math.floor(unzoomedPageWidth * zoom);
  const pageHeight = Math.floor(unzoomedPageHeight * zoom);

  // Find nearest typography characteristics to inherit styling on "Add Text"
  const findNearestTypography = (clickX: number, clickY: number) => {
    let nearest: ExtractedTextItem | null = null;
    let minDistance = 250;

    for (const item of textItems) {
      if (item.isDeleted) continue;
      const dist = Math.hypot(item.domX - clickX, item.domY - clickY);
      if (dist < minDistance) {
        minDistance = dist;
        nearest = item;
      }
    }

    if (nearest) {
      return {
        fontFamily: nearest.fontFamily || 'Helvetica',
        fontName: nearest.fontName,
        fontSize: nearest.fontSize || 14,
        color: nearest.color || '#000000',
        isBold: nearest.isBold || false,
        isItalic: nearest.isItalic || false,
        isUnderline: nearest.isUnderline || false,
      };
    }

    return {
      fontFamily: 'Helvetica',
      fontName: undefined,
      fontSize: 14,
      color: '#000000',
      isBold: false,
      isItalic: false,
      isUnderline: false,
    };
  };

  // =========================================================================
  // Text Editing Lifecycle State Machine (Start, Update, Commit, Discard)
  // =========================================================================
  const startEditingText = (
    item: ExtractedTextItem | TextAnnotation,
    isAnnotation: boolean,
    options?: { preserveTransaction?: boolean }
  ) => {
    if (textEditDraftRef.current && textEditDraftRef.current.id !== item.id) {
      closeLocalDraftOnly(true);
    }

    if (!options?.preserveTransaction) {
      if (usePDFStore.getState().activeTransactionSnapshot !== null) {
        commitHistoryTransaction();
      }
      beginHistoryTransaction(txOwnerId);
    }

    const draft: TextEditDraft = {
      id: item.id,
      isAnnotation,
      originalText: item.text,
      originalFontFamily: item.fontFamily || 'Helvetica',
      originalFontName: item.fontName,
      originalFontSize: item.fontSize || 12,
      originalIsBold: item.isBold || false,
      originalIsItalic: item.isItalic || false,
      originalIsUnderline: item.isUnderline || false,
      originalAlign: item.align || 'left',
      originalColor: item.color || '#000000',
      originalWidth: item.width || 120,
      originalDomX: item.domX,
      originalDomY: item.domY,

      text: item.text,
      fontFamily: item.fontFamily || 'Helvetica',
      fontName: item.fontName,
      fontSize: item.fontSize || 12,
      isBold: item.isBold || false,
      isItalic: item.isItalic || false,
      isUnderline: item.isUnderline || false,
      align: item.align || 'left',
      color: item.color || '#000000',
      width: item.width || 120,
      domX: item.domX,
      domY: item.domY,
      height: item.height || 20,
    };

    textEditDraftRef.current = draft;
    setTextEditDraft(draft);
    if (isAnnotation) {
      selectAnnotation(item.id);
      setEditingAnnotationId(item.id);
      setEditingItemId(null);
    } else {
      selectTextItem(item.id);
      setEditingItemId(item.id);
      setEditingAnnotationId(null);
    }
  };

  const updateDraft = (updates: Partial<TextEditDraft>) => {
    setTextEditDraft((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...updates };
      textEditDraftRef.current = updated;
      syncDraftToStore(updated);
      return updated;
    });
  };

  // Drag Initializer
  const startDrag = (
    e: React.MouseEvent,
    type: 'annotation' | 'textItem' | 'drawing',
    id: string,
    initialData: {
      domX?: number;
      domY?: number;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      fontSize?: number;
      isTextAnnotation?: boolean;
      points?: { x: number; y: number }[];
    }
  ) => {
    e.stopPropagation();
    if (type === 'annotation' || type === 'drawing') selectAnnotation(id);
    if (type === 'textItem') selectTextItem(id);

    beginHistoryTransaction(txOwnerId);

    setDraggingItem({
      type,
      id,
      isTextAnnotation: initialData.isTextAnnotation,
      fontSize: initialData.fontSize,
      startX: e.clientX,
      startY: e.clientY,
      initialDomX: initialData.domX || 0,
      initialDomY: initialData.domY || 0,
      initialPdfX: initialData.x,
      initialPdfY: initialData.y,
      width: initialData.width || 80,
      height: initialData.height || 20,
      initialPoints: initialData.points ? [...initialData.points] : undefined,
    });
  };

  // Mouse Down handler on Page Canvas
  const handlePageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (hasActivePointerOp) return;

    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const clickDomX = (e.clientX - rect.left) / zoom;
    const clickDomY = (e.clientY - rect.top) / zoom;

    if (activeTool === 'highlight') {
      const hitItem = textItems.find(
        (item) =>
          clickDomX >= item.domX - 8 &&
          clickDomX <= item.domX + item.width + 8 &&
          clickDomY >= item.domY - 4 &&
          clickDomY <= item.domY + item.height + 4
      );

      const startY = hitItem ? hitItem.domY + hitItem.height / 2 : clickDomY;

      setIsHighlightDrawing(true);
      setHighlightStart({ x: clickDomX, y: startY });
      setHighlightCurrent({ x: clickDomX, y: startY });
    } else if (activeTool === 'draw') {
      setIsPenDrawing(true);
      setPenPoints([{ x: Math.round(clickDomX), y: Math.round(clickDomY) }]);
    } else if (activeTool === 'shape') {
      setIsShapeDragging(true);
      setShapeStart({ x: clickDomX, y: clickDomY });
      setShapeCurrent({ x: clickDomX, y: clickDomY, width: 0, height: 0 });
    } else if (activeTool === 'whiteout' || activeTool === 'redact') {
      setIsRectDragging(true);
      setRectStart({ x: clickDomX, y: clickDomY });
      setRectCurrent({ x: clickDomX, y: clickDomY, width: 0, height: 0 });
    } else if (activeTool === 'add-text' || activeTool === 'text') {
      e.stopPropagation();
      if (textEditDraftRef.current) {
        closeLocalDraftOnly(true);
      } else if (usePDFStore.getState().activeTransactionSnapshot !== null) {
        commitHistoryTransaction();
      }

      const inherited = findNearestTypography(clickDomX, clickDomY);
      const newId = nextEntityId('ann-text');
      const domX = Math.round(clickDomX);
      const domY = Math.round(clickDomY);
      const synced = syncTextItemPdfCoords(
        { domX, domY, fontSize: inherited.fontSize },
        pageDim
      );

      const newAnn: TextAnnotation = {
        id: newId,
        type: 'text',
        pageIndex,
        x: synced.x,
        y: synced.y,
        domX,
        domY,
        width: 160,
        height: Math.round(inherited.fontSize * 1.5),
        text: 'Type text here',
        fontSize: inherited.fontSize,
        fontFamily: inherited.fontFamily,
        fontName: inherited.fontName,
        color: inherited.color,
        backgroundColor: undefined,
        isBold: inherited.isBold,
        isItalic: inherited.isItalic,
        isUnderline: inherited.isUnderline,
        align: 'left',
      };

      beginHistoryTransaction(txOwnerId);
      addAnnotation(newAnn, { recordHistory: false });
      startEditingText(newAnn, true, { preserveTransaction: true });
    } else if (activeTool === 'form-field') {
      e.stopPropagation();
      const newId = nextEntityId('form');
      const newAnn: FormFieldAnnotation = {
        id: newId,
        type: 'form-field',
        pageIndex,
        fieldType: 'text',
        name: `field_${newId.slice(-4)}`,
        value: '',
        placeholder: 'Type here...',
        domX: Math.round(clickDomX),
        domY: Math.round(clickDomY),
        width: 140,
        height: 28,
        fontSize: 12,
        color: '#1f1633',
        borderColor: '#6a5fc1',
        backgroundColor: '#ffffff',
      };
      addAnnotation(newAnn);
      selectAnnotation(newId);
    } else if (activeTool === 'select' || activeTool === 'edit-text') {
      if (textEditDraftRef.current) {
        commitEditDraft();
      } else {
        selectTextItem(null);
        selectAnnotation(null);
      }
    }
  };

  // =========================================================================
  // Clamped Floating Rich-Text Editing Toolbar (Sentri Dark HUD)
  // =========================================================================
  const renderRichTextToolbar = (
    itemData: TextEditDraft,
    isAddedText: boolean,
    onUpdate: (updates: Partial<TextEditDraft>) => void,
    onDelete: () => void,
    onDone: () => void,
    onDiscard: () => void
  ) => {
    const colors = ['#000000', '#1f1633', '#6a5fc1', '#dc2626', '#16a34a', '#ffffff'];
    const cleanFontName = itemData.fontName ? itemData.fontName.replace(/^[A-Z]{6}\+/, '') : undefined;

    return (
      <div
        ref={textToolbarRef}
        data-testid="rich-text-toolbar"
        onMouseDown={(e) => e.stopPropagation()}
        className="fixed z-[60] pointer-events-auto flex flex-wrap items-center gap-1 bg-[#150f23]/95 backdrop-blur-md border border-[#362d59] text-white rounded-[12px] px-2.5 py-1.5 shadow-2xl text-[11px] font-sans select-none animate-fade-in w-max"
      >
        {/* Drag / Move Handle */}
        <div
          onMouseDown={(e) =>
            startDrag(e, isAddedText ? 'annotation' : 'textItem', itemData.id, {
              domX: itemData.domX,
              domY: itemData.domY,
              width: itemData.width || 80,
              height: itemData.height || 20,
              fontSize: itemData.fontSize,
              isTextAnnotation: isAddedText,
            })
          }
          className="flex items-center gap-1 px-1.5 py-1 hover:bg-[#3f3849] rounded-[6px] cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white transition-colors shrink-0"
          title="Drag to reposition text"
        >
          <Move className="w-3.5 h-3.5 text-[#c2ef4e]" />
          <span className="text-[10px] font-mono-code font-medium hidden sm:inline">Move</span>
        </div>

        <div className="w-[1px] h-4 bg-[#362d59] mx-0.5 shrink-0" />

        {/* Font Family Selector */}
        <select
          value={itemData.fontFamily || 'Helvetica'}
          onChange={(e) => onUpdate({ fontFamily: e.target.value })}
          className="bg-[#281d40] text-white text-[10px] rounded-[6px] px-1.5 py-1 border border-[#362d59] outline-none cursor-pointer font-medium max-w-[115px] truncate shrink-0 focus:ring-1 focus:ring-[#9dc1f5]"
          aria-label="Font family"
        >
          {cleanFontName && (
            <option value={itemData.fontFamily}>Original ({cleanFontName})</option>
          )}
          <option value="Helvetica">Sans-Serif (Helvetica)</option>
          <option value="Times-Roman">Serif (Times)</option>
          <option value="Courier">Monospace (Courier)</option>
        </select>

        {/* Font Size Steppers */}
        <div className="flex items-center bg-[#281d40] rounded-[6px] border border-[#362d59] px-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onUpdate({ fontSize: Math.max(6, Math.round(itemData.fontSize - 1)) })}
            className="p-1 hover:bg-[#3f3849] rounded-[4px] text-[#bdb8c0] hover:text-white transition-colors cursor-pointer"
            title="Decrease size"
            aria-label="Decrease font size"
          >
            <Minus className="w-2.5 h-2.5" />
          </button>
          <span className="font-mono-code text-[10px] px-1.5 font-bold min-w-[22px] text-center text-white">
            {Math.round(itemData.fontSize)}
          </span>
          <button
            type="button"
            onClick={() => onUpdate({ fontSize: Math.min(72, Math.round(itemData.fontSize + 1)) })}
            className="p-1 hover:bg-[#3f3849] rounded-[4px] text-[#bdb8c0] hover:text-white transition-colors cursor-pointer"
            title="Increase size"
            aria-label="Increase font size"
          >
            <Plus className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* Bold, Italic, Underline */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onUpdate({ isBold: !itemData.isBold })}
            className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
              itemData.isBold
                ? 'bg-[#6a5fc1] text-white'
                : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
            }`}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
          >
            <Bold className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ isItalic: !itemData.isItalic })}
            className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
              itemData.isItalic
                ? 'bg-[#6a5fc1] text-white'
                : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
            }`}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
          >
            <Italic className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ isUnderline: !itemData.isUnderline })}
            className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
              itemData.isUnderline
                ? 'bg-[#6a5fc1] text-white'
                : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
            }`}
            title="Underline (Ctrl+U)"
            aria-label="Underline"
          >
            <Underline className="w-3 h-3" />
          </button>
        </div>

        <div className="w-[1px] h-4 bg-[#362d59] mx-0.5 shrink-0" />

        {/* Text Alignment */}
        <div className="flex items-center gap-0.5 bg-[#281d40] rounded-[6px] p-0.5 border border-[#362d59] shrink-0">
          <button
            type="button"
            onClick={() => onUpdate({ align: 'left' })}
            className={`p-1 rounded-[4px] transition-colors cursor-pointer ${
              itemData.align === 'left' || !itemData.align
                ? 'bg-[#6a5fc1] text-white'
                : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
            }`}
            title="Align Left"
            aria-label="Align Left"
          >
            <AlignLeft className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: 'center' })}
            className={`p-1 rounded-[4px] transition-colors cursor-pointer ${
              itemData.align === 'center'
                ? 'bg-[#6a5fc1] text-white'
                : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
            }`}
            title="Align Center"
            aria-label="Align Center"
          >
            <AlignCenter className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: 'right' })}
            className={`p-1 rounded-[4px] transition-colors cursor-pointer ${
              itemData.align === 'right'
                ? 'bg-[#6a5fc1] text-white'
                : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
            }`}
            title="Align Right"
            aria-label="Align Right"
          >
            <AlignRight className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* Color Palette Dots */}
        <div className="flex items-center gap-1 px-0.5 shrink-0">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdate({ color: c })}
              style={{ backgroundColor: c }}
              className={`w-3.5 h-3.5 rounded-full border border-[#79628c] transition-transform cursor-pointer ${
                (itemData.color || '#000000').toLowerCase() === c
                  ? 'scale-115 ring-2 ring-[#9dc1f5]'
                  : 'hover:scale-110'
              }`}
              title={`Color ${c}`}
              aria-label={`Color ${c}`}
            />
          ))}
          {/* Custom Hex Color Picker */}
          <label
            className="w-3.5 h-3.5 rounded-full border border-dashed border-[#bdb8c0] flex items-center justify-center cursor-pointer relative overflow-hidden shrink-0 hover:border-white"
            title="Custom Color"
          >
            <input
              type="color"
              value={itemData.color || '#000000'}
              onChange={(e) => onUpdate({ color: e.target.value })}
              className="opacity-0 absolute inset-0 cursor-pointer"
            />
            <span className="text-[8px] font-bold text-[#bdb8c0] leading-none">+</span>
          </label>
        </div>

        <div className="w-[1px] h-4 bg-[#362d59] mx-0.5 shrink-0" />

        {/* Done / Commit Icon Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDone();
          }}
          className="flex items-center justify-center w-6 h-6 bg-[#6a5fc1] hover:bg-[#584db0] rounded-[6px] text-white shadow-sm transition-transform active:scale-95 shrink-0 cursor-pointer"
          title="Done / Save changes (Ctrl+Enter)"
          aria-label="Done"
        >
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>

        {/* Discard / Revert Icon Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDiscard();
          }}
          className="flex items-center justify-center w-6 h-6 bg-[#281d40] hover:bg-[#3f3849] rounded-[6px] text-[#bdb8c0] hover:text-white border border-[#362d59] transition-transform active:scale-95 shrink-0 cursor-pointer"
          title="Discard changes (Escape)"
          aria-label="Discard changes"
        >
          <RotateCcw className="w-3 h-3" />
        </button>

        {/* Delete Icon Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="flex items-center justify-center w-6 h-6 hover:bg-rose-500/20 rounded-[6px] text-rose-400 hover:text-rose-300 transition-colors shrink-0 cursor-pointer"
          title="Delete text element (Delete)"
          aria-label="Delete text element"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  // =========================================================================
  // Clamped Floating Image Contextual HUD (Sentri Dark HUD)
  // =========================================================================
  const renderImageFloatingToolbar = (imageAnn: ImageAnnotation) => {
    const imgRotation = imageAnn.rotation || 0;
    const imgOpacity = imageAnn.opacity !== undefined ? imageAnn.opacity : 1.0;
    const isLocked = imageAnn.aspectRatioLocked !== false;

    return (
      <div
        ref={imageToolbarRef}
        data-testid="image-floating-toolbar"
        onMouseDown={(e) => e.stopPropagation()}
        className="fixed z-[60] pointer-events-auto flex flex-wrap items-center gap-1.5 bg-[#150f23]/95 backdrop-blur-md border border-[#362d59] text-white rounded-[12px] px-2.5 py-1.5 shadow-2xl text-[11px] font-sans select-none animate-fade-in w-max"
      >
        <input
          ref={replaceImageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
              const dataUrl = ev.target?.result as string;
              if (!dataUrl) return;
              const img = new Image();
              img.onload = () => {
                replaceImageAnnotation(imageAnn.id, {
                  dataUrl,
                  name: file.name,
                  naturalWidth: img.naturalWidth || imageAnn.width,
                  naturalHeight: img.naturalHeight || imageAnn.height,
                });
              };
              img.src = dataUrl;
            };
            reader.readAsDataURL(file);
            e.target.value = '';
          }}
        />

        {/* Drag Handle */}
        <div
          onMouseDown={(e) =>
            startDrag(e, 'annotation', imageAnn.id, {
              domX: imageAnn.domX,
              domY: imageAnn.domY,
              width: imageAnn.width,
              height: imageAnn.height,
            })
          }
          className="flex items-center gap-1 px-1.5 py-1 rounded-[6px] cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white hover:bg-[#3f3849] font-mono-code transition-colors"
          title="Drag to reposition image"
        >
          <Move className="w-3 h-3 text-[#c2ef4e]" />
          <span>Move</span>
        </div>

        <div className="w-[1px] h-4 bg-[#362d59]" />

        {/* Replace Image */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            replaceImageInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[#bdb8c0] hover:text-white hover:bg-[#3f3849] transition-colors cursor-pointer"
          title="Replace image file"
          aria-label="Replace image"
        >
          <ImagePlus className="w-3.5 h-3.5 text-[#c2ef4e]" />
          <span className="text-[10px] font-medium">Replace</span>
        </button>

        {/* Aspect Ratio Lock */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            updateAnnotation(imageAnn.id, { aspectRatioLocked: !isLocked });
          }}
          className={`p-1.5 rounded-[6px] transition-colors cursor-pointer ${
            isLocked
              ? 'bg-[#6a5fc1] text-white'
              : 'text-[#bdb8c0] hover:text-white hover:bg-[#3f3849]'
          }`}
          title={isLocked ? 'Aspect ratio locked (hold Shift to unlock)' : 'Aspect ratio unlocked'}
          aria-label="Toggle aspect ratio lock"
        >
          {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        </button>

        <div className="w-[1px] h-4 bg-[#362d59]" />

        {/* Opacity Slider (10% - 100%) */}
        <div
          className="flex items-center gap-1.5 text-[10px] text-[#bdb8c0]"
          title="Image Opacity (10% - 100%)"
        >
          <span>Opacity</span>
          <input
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={imgOpacity}
            onPointerDown={() => beginHistoryTransaction(txOwnerId)}
            onChange={(e) =>
              updateAnnotation(
                imageAnn.id,
                { opacity: parseFloat(e.target.value) },
                { recordHistory: false }
              )
            }
            onPointerUp={() => commitHistoryTransaction(txOwnerId)}
            onMouseUp={() => commitHistoryTransaction(txOwnerId)}
            onBlur={() => commitHistoryTransaction(txOwnerId)}
            className="w-14 accent-[#c2ef4e] h-1 cursor-pointer"
            aria-label="Image opacity"
          />
          <span className="font-mono-code text-[10px] text-white min-w-[30px]">
            {Math.round(imgOpacity * 100)}%
          </span>
        </div>

        <div className="w-[1px] h-4 bg-[#362d59]" />

        {/* Rotate 90° */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            updateAnnotation(imageAnn.id, { rotation: (imgRotation + 90) % 360 });
          }}
          className="p-1.5 rounded-[6px] text-[#bdb8c0] hover:text-white hover:bg-[#3f3849] transition-colors cursor-pointer"
          title="Rotate 90°"
          aria-label="Rotate 90 degrees"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>

        {/* Bring Forward / Send Backward */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            bringAnnotationForward(imageAnn.id);
          }}
          className="p-1.5 rounded-[6px] text-[#bdb8c0] hover:text-white hover:bg-[#3f3849] transition-colors cursor-pointer"
          title="Bring Forward"
          aria-label="Bring Forward"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sendAnnotationBackward(imageAnn.id);
          }}
          className="p-1.5 rounded-[6px] text-[#bdb8c0] hover:text-white hover:bg-[#3f3849] transition-colors cursor-pointer"
          title="Send Backward"
          aria-label="Send Backward"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>

        {/* Duplicate */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const copyId = nextEntityId('img');
            addAnnotation({
              ...imageAnn,
              id: copyId,
              domX: Math.min(unzoomedPageWidth - imageAnn.width, imageAnn.domX + 20),
              domY: Math.min(unzoomedPageHeight - imageAnn.height, imageAnn.domY + 20),
              zIndex: annotations.length,
            });
            selectAnnotation(copyId);
          }}
          className="p-1.5 rounded-[6px] text-[#bdb8c0] hover:text-white hover:bg-[#3f3849] transition-colors cursor-pointer"
          title="Duplicate Image"
          aria-label="Duplicate Image"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>

        {/* Delete */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            deleteAnnotation(imageAnn.id);
          }}
          className="p-1.5 rounded-[6px] hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
          title="Delete Image"
          aria-label="Delete Image"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div
      id={`pdf-page-${pageNumber}`}
      data-page-number={pageNumber}
      className="relative my-4 flex flex-col items-center select-none"
    >
      {/* Page Info Header */}
      <div className="w-full flex items-center justify-between px-1 mb-1 text-[11px] font-mono-code text-[var(--text-muted)]">
        <span className="font-semibold text-[var(--text-secondary)]">PAGE {pageNumber}</span>
        <span>
          {Math.round(unzoomedPageWidth)} × {Math.round(unzoomedPageHeight)} pt
        </span>
      </div>

      {/* Main Page Canvas Container */}
      <div
        ref={pageContainerRef}
        onMouseDown={handlePageMouseDown}
        onDragOver={(e) => {
          const items = Array.from(e.dataTransfer?.items ?? []);
          const isImageDrag = items.some((item) => item.kind === 'file' && item.type.startsWith('image/'));
          if (isImageDrag) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(e) => {
          const file = e.dataTransfer.files?.[0];
          if (file && file.type.startsWith('image/')) {
            e.preventDefault();
            e.stopPropagation();
            const reader = new FileReader();
            reader.onload = (event) => {
              const dataUrl = event.target?.result as string;
              if (!dataUrl) return;
              const img = new Image();
              img.onload = () => {
                const rect = pageContainerRef.current?.getBoundingClientRect();
                const mouseX = rect ? (e.clientX - rect.left) / zoom : 50;
                const mouseY = rect ? (e.clientY - rect.top) / zoom : 50;
                const maxDim = 180;
                const naturalW = img.naturalWidth || 180;
                const naturalH = img.naturalHeight || 180;
                const scale = Math.min(maxDim / naturalW, maxDim / naturalH, 1.0);
                const w = Math.max(MIN_IMAGE_SIZE, Math.round(naturalW * scale));
                const h = Math.max(MIN_IMAGE_SIZE, Math.round(naturalH * scale));

                const newImageAnn: ImageAnnotation = {
                  id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  type: 'image',
                  pageIndex,
                  domX: Math.max(0, Math.min(unzoomedPageWidth - w, Math.round(mouseX - w / 2))),
                  domY: Math.max(0, Math.min(unzoomedPageHeight - h, Math.round(mouseY - h / 2))),
                  width: w,
                  height: h,
                  dataUrl,
                  name: file.name,
                  opacity: 1.0,
                  rotation: 0,
                  aspectRatioLocked: true,
                  naturalWidth: naturalW,
                  naturalHeight: naturalH,
                  zIndex: annotations.length,
                };
                addAnnotation(newImageAnn);
                selectAnnotation(newImageAnn.id);
              };
              img.src = dataUrl;
            };
            reader.readAsDataURL(file);
          }
          // Non-image drops (e.g. .pdf) bubble cleanly out to Workspace.tsx
        }}
        style={{
          width: `${pageWidth}px`,
          height: `${pageHeight}px`,
          boxShadow: '0 4px 20px -2px rgba(21, 15, 35, 0.14), 0 2px 6px -1px rgba(21, 15, 35, 0.08)',
        }}
        className="relative bg-white border border-[var(--border-hairline)] rounded-[2px] transition-shadow hover:shadow-xl select-none"
      >
        {/* Layer 1: Raster Canvas Layer */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block pointer-events-none z-10"
        />

        {/* Layer 2: Vector Drawing & SVG Annotations Overlay */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"
          style={{ width: `${pageWidth}px`, height: `${pageHeight}px` }}
        >
          {/* Dynamic Smart Alignment Guides (Both Horizontal and Vertical) */}
          {activeGuides.map((guide, idx) =>
            guide.type === 'x' ? (
              <line
                key={`guide-x-${idx}`}
                x1={guide.pos * zoom}
                y1={0}
                x2={guide.pos * zoom}
                y2={pageHeight}
                stroke="#6a5fc1"
                strokeWidth={1}
                strokeDasharray="4 3"
                opacity={0.9}
              />
            ) : (
              <line
                key={`guide-y-${idx}`}
                x1={0}
                y1={guide.pos * zoom}
                x2={pageWidth}
                y2={guide.pos * zoom}
                stroke="#6a5fc1"
                strokeWidth={1}
                strokeDasharray="4 3"
                opacity={0.9}
              />
            )
          )}

          {/* Highlights & Freehand Drawings */}
          {orderedPageAnnotations.map((ann) => {
            if (ann.type === 'freehand-highlight') {
              const isSelected = selectedAnnotationId === ann.id;
              if (ann.points.length < 2) return null;
              return (
                <g
                  key={ann.id}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                >
                  <polyline
                    points={ann.points.map((p) => `${p.x * zoom},${p.y * zoom}`).join(' ')}
                    fill="none"
                    stroke={isSelected ? '#6a5fc1' : ann.color || '#fef08a'}
                    strokeWidth={(ann.strokeWidth || 16) * zoom}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.55}
                    style={{ mixBlendMode: 'multiply' }}
                  />
                </g>
              );
            }
            if (ann.type === 'draw') {
              const isSelected = selectedAnnotationId === ann.id;
              if (ann.points.length < 2) return null;
              return (
                <g
                  key={ann.id}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                >
                  <polyline
                    points={ann.points.map((p) => `${p.x * zoom},${p.y * zoom}`).join(' ')}
                    fill="none"
                    stroke={ann.color || '#2563eb'}
                    strokeWidth={(ann.strokeWidth || 3) * zoom}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={ann.opacity ?? 1.0}
                    className={isSelected ? 'filter drop-shadow-md' : ''}
                  />
                </g>
              );
            }
            return null;
          })}

          {/* Active Live Highlight Stroke */}
          {isHighlightDrawing && highlightStart && highlightCurrent && (
            <line
              x1={highlightStart.x * zoom}
              y1={highlightStart.y * zoom}
              x2={highlightCurrent.x * zoom}
              y2={highlightCurrent.y * zoom}
              stroke={currentHighlightColor}
              strokeWidth={16 * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.65}
              style={{ mixBlendMode: 'multiply' }}
            />
          )}

          {/* Active Live Freehand Pen Drawing Stroke */}
          {isPenDrawing && penPoints.length > 1 && (
            <polyline
              points={penPoints.map((p) => `${p.x * zoom},${p.y * zoom}`).join(' ')}
              fill="none"
              stroke={drawColor || '#2563eb'}
              strokeWidth={(drawStrokeWidth || 3) * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.9}
            />
          )}

          {/* Active Live Vector Shape Dragging Preview */}
          {isShapeDragging && shapeCurrent && (
            <rect
              x={shapeCurrent.x * zoom}
              y={shapeCurrent.y * zoom}
              width={shapeCurrent.width * zoom}
              height={shapeCurrent.height * zoom}
              fill="rgba(106, 95, 193, 0.08)"
              stroke="#6a5fc1"
              strokeWidth={2 * zoom}
              strokeDasharray="4 3"
              rx={2}
            />
          )}
        </svg>

        {/* Layer 3: Annotations Layer (Ordered by zIndex) */}
        <div className="absolute inset-0 overflow-visible pointer-events-none">
          {orderedPageAnnotations.map((ann) => {
            if (ann.type === 'freehand-highlight') return null;

            // Freehand Drawing HUD & Dragging
            if (ann.type === 'draw') {
              const isSelected = selectedAnnotationId === ann.id;
              if (!isSelected || ann.points.length === 0) return null;
              const firstPt = ann.points[0];
              return (
                <div
                  key={`hud-${ann.id}`}
                  style={{
                    left: `${firstPt.x * zoom}px`,
                    top: `${Math.max(0, firstPt.y * zoom - 30)}px`,
                  }}
                  className="absolute flex items-center gap-1.5 bg-[#150f23]/95 border border-[#362d59] text-white rounded-[8px] px-2 py-1 shadow-2xl text-[10px] z-50 pointer-events-auto select-none"
                >
                  <div
                    onMouseDown={(e) => startDrag(e, 'drawing', ann.id, { points: ann.points })}
                    className="flex items-center gap-1 cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white"
                    title="Drag drawing"
                  >
                    <Move className="w-3 h-3 text-[#c2ef4e]" />
                    <span className="font-mono-code">Move Drawing</span>
                  </div>
                  <div className="w-[1px] h-3 bg-[#362d59]" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteAnnotation(ann.id);
                    }}
                    className="text-rose-400 hover:text-rose-300 ml-0.5 cursor-pointer"
                    title="Delete drawing"
                  >
                    <Trash2 className="w-3 h-3 inline" />
                  </button>
                </div>
              );
            }

            const isSelected = selectedAnnotationId === ann.id;
            const annLeft = ann.domX * zoom;
            const annTop = ann.domY * zoom;
            const annWidth = (ann.width || 80) * zoom;
            const annHeight = (ann.height || 20) * zoom;

            if (ann.type === 'highlight') {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                    backgroundColor: ann.color,
                    opacity: 0.55,
                    mixBlendMode: 'multiply',
                  }}
                  className={`absolute pointer-events-auto rounded-[3px] cursor-pointer group transition-all ${
                    isSelected ? 'ring-2 ring-[#6a5fc1] shadow-sm' : 'hover:brightness-95'
                  }`}
                  title="Highlight"
                >
                  {isSelected && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteAnnotation(ann.id);
                      }}
                      className="absolute -top-6 right-0 px-1.5 py-0.5 bg-[#150f23] border border-[#362d59] text-rose-400 hover:text-rose-300 rounded-[6px] text-[10px] shadow-lg z-50 flex items-center gap-1 font-sans font-medium cursor-pointer"
                      title="Remove Highlight"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              );
            } else if (ann.type === 'whiteout') {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                    backgroundColor: '#ffffff',
                  }}
                  className={`absolute pointer-events-auto rounded-[1px] transition-all group flex items-center justify-center ${
                    isSelected
                      ? 'ring-2 ring-[#6a5fc1] shadow-xl'
                      : 'hover:ring-1 hover:ring-[#6a5fc1]/60'
                  }`}
                  title="Whiteout Cover"
                >
                  {isSelected && (
                    <div className="absolute -top-6 right-0 flex items-center gap-1.5 bg-[#150f23]/95 border border-[#362d59] text-white rounded-[6px] px-2 py-0.5 shadow-xl text-[10px] font-mono-code z-50">
                      <div
                        onMouseDown={(e) =>
                          startDrag(e, 'annotation', ann.id, {
                            domX: ann.domX,
                            domY: ann.domY,
                            width: ann.width,
                            height: ann.height,
                          })
                        }
                        className="cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white"
                        title="Drag to reposition"
                      >
                        <Move className="w-3 h-3 inline text-[#c2ef4e]" />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAnnotation(ann.id);
                        }}
                        className="text-rose-400 hover:text-rose-300 ml-1 cursor-pointer"
                        title="Delete Whiteout"
                      >
                        <Trash2 className="w-3 h-3 inline" />
                      </button>
                    </div>
                  )}
                </div>
              );
            } else if (ann.type === 'redact') {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                    backgroundColor: '#000000',
                  }}
                  className={`absolute pointer-events-auto rounded-[1px] transition-all group flex items-center justify-center ${
                    isSelected ? 'ring-2 ring-rose-500 shadow-xl' : 'hover:ring-1 hover:ring-rose-400'
                  }`}
                  title="Redacted Confidential Content"
                >
                  {isSelected && (
                    <div className="absolute -top-6 right-0 flex items-center gap-1.5 bg-[#150f23]/95 border border-rose-500/60 text-white rounded-[6px] px-2 py-0.5 shadow-xl text-[10px] font-mono-code z-50">
                      <span className="text-rose-400 font-bold uppercase tracking-wider">REDACTION</span>
                      <div
                        onMouseDown={(e) =>
                          startDrag(e, 'annotation', ann.id, {
                            domX: ann.domX,
                            domY: ann.domY,
                            width: ann.width,
                            height: ann.height,
                          })
                        }
                        className="cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white"
                        title="Drag to reposition"
                      >
                        <Move className="w-3 h-3 inline text-[#c2ef4e]" />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAnnotation(ann.id);
                        }}
                        className="text-rose-400 hover:text-rose-300 ml-1 cursor-pointer"
                        title="Delete Redaction"
                      >
                        <Trash2 className="w-3 h-3 inline" />
                      </button>
                    </div>
                  )}
                </div>
              );
            } else if (ann.type === 'text') {
              const textAnn = ann as TextAnnotation;
              const isEditing = editingAnnotationId === ann.id;
              const fontSize = (textAnn.fontSize || 14) * zoom;
              const fontCss = getFontFamilyCss(textAnn.fontFamily, textAnn.fontName);
              const lines = (textAnn.text || '').split('\n');

              return (
                <div
                  key={ann.id}
                  ref={isEditing ? textAnchorRef : undefined}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    zIndex: isEditing ? 55 : isSelected ? 48 : 32,
                    width: textAnn.width ? `${textAnn.width * zoom}px` : 'auto',
                    minWidth: `${Math.max(60, (textAnn.width || 120) * zoom)}px`,
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isEditing) {
                      selectAnnotation(ann.id);
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    startEditingText(textAnn, true);
                  }}
                  className={`absolute pointer-events-auto rounded-[3px] transition-all select-none group/addedtext ${
                    isEditing
                      ? 'ring-2 ring-[#6a5fc1] shadow-2xl bg-transparent'
                      : isSelected
                        ? 'ring-[1.5px] ring-[#6a5fc1] shadow-md bg-[#6a5fc1]/8'
                        : 'hover:ring-1 hover:ring-[#6a5fc1]/70 bg-transparent'
                  }`}
                >
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={textEditDraft?.text ?? textAnn.text}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => updateDraft({ text: e.target.value })}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.select();
                          return;
                        }
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                          e.preventDefault();
                          updateDraft({ isBold: !textEditDraft?.isBold });
                          return;
                        }
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                          e.preventDefault();
                          updateDraft({ isItalic: !textEditDraft?.isItalic });
                          return;
                        }
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
                          e.preventDefault();
                          updateDraft({ isUnderline: !textEditDraft?.isUnderline });
                          return;
                        }
                        if (e.key === 'Enter') {
                          if (e.ctrlKey || e.metaKey) {
                            e.preventDefault();
                            commitEditDraft();
                          } else {
                            e.stopPropagation();
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          discardEditDraft();
                        }
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      style={{
                        fontSize: `${fontSize}px`,
                        fontFamily: fontCss,
                        fontWeight: textAnn.isBold ? 700 : 400,
                        fontStyle: textAnn.isItalic ? 'italic' : 'normal',
                        textDecoration: textAnn.isUnderline ? 'underline' : 'none',
                        textAlign: textAnn.align || 'left',
                        color: textAnn.color || '#000000',
                        lineHeight: 1.25,
                        width: '100%',
                        minWidth: '60px',
                        whiteSpace: lines.length > 1 ? 'pre-wrap' : 'pre',
                        wordBreak: 'break-word',
                        userSelect: 'text',
                        WebkitUserSelect: 'text',
                      }}
                      className="bg-transparent border-none outline-none p-1 resize-none overflow-hidden select-text"
                      rows={Math.max(1, lines.length)}
                    />
                  ) : (
                    <div
                      style={{
                        fontSize: `${fontSize}px`,
                        fontFamily: fontCss,
                        fontWeight: textAnn.isBold ? 700 : 400,
                        fontStyle: textAnn.isItalic ? 'italic' : 'normal',
                        textDecoration: textAnn.isUnderline ? 'underline' : 'none',
                        textAlign: textAnn.align || 'left',
                        color: textAnn.color || '#000000',
                        lineHeight: 1.25,
                        whiteSpace: lines.length > 1 ? 'pre-wrap' : 'pre',
                        wordBreak: 'break-word',
                      }}
                      className="p-1 rounded cursor-pointer"
                    >
                      {textAnn.text || 'Type text here'}
                    </div>
                  )}

                  {/* Horizontal Width Resize Handle */}
                  {(isSelected || isEditing) && (
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        beginHistoryTransaction(txOwnerId);
                        setResizingTextItem({
                          id: ann.id,
                          isAnnotation: true,
                          startX: e.clientX,
                          initialWidth: textAnn.width || 120,
                        });
                      }}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#6a5fc1]/40 rounded-r transition-colors"
                      title="Drag to resize text width"
                    />
                  )}
                </div>
              );
            } else if (ann.type === 'signature') {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                  }}
                  className={`absolute pointer-events-auto group cursor-move select-none ${
                    isSelected
                      ? 'ring-2 ring-[#6a5fc1] bg-[#6a5fc1]/5'
                      : 'hover:ring-1 hover:ring-[#6a5fc1]/70'
                  }`}
                >
                  {isSelected && (
                    <div className="absolute -top-7 left-0 right-0 flex items-center justify-between bg-[#150f23]/95 border border-[#362d59] text-white rounded-[6px] px-2 py-0.5 shadow-lg text-[11px] z-50">
                      <div
                        onMouseDown={(e) =>
                          startDrag(e, 'annotation', ann.id, {
                            domX: ann.domX,
                            domY: ann.domY,
                            width: ann.width,
                            height: ann.height,
                          })
                        }
                        className="flex items-center gap-1 cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white font-mono-code"
                      >
                        <Move className="w-3 h-3 text-[#c2ef4e]" />
                        <span>Move Signature</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAnnotation(ann.id);
                        }}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <img
                    src={(ann as SignatureAnnotation).dataUrl}
                    alt="Signature"
                    onMouseDown={(e) =>
                      startDrag(e, 'annotation', ann.id, {
                        domX: ann.domX,
                        domY: ann.domY,
                        width: ann.width,
                        height: ann.height,
                      })
                    }
                    className="w-full h-full object-contain pointer-events-auto select-none"
                  />
                </div>
              );
            } else if (ann.type === 'image') {
              const imageAnn = ann as ImageAnnotation;
              const imgRotation = imageAnn.rotation || 0;
              const imgOpacity = imageAnn.opacity !== undefined ? imageAnn.opacity : 1.0;

              return (
                <div
                  key={ann.id}
                  ref={isSelected ? selectedImageRef : undefined}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                    transform: `rotate(${imgRotation}deg)`,
                    transformOrigin: 'center center',
                    opacity: imgOpacity,
                  }}
                  className={`absolute pointer-events-auto group select-none ${
                    isSelected
                      ? 'ring-2 ring-[#6a5fc1] dark:ring-[#9dc1f5] rounded-[2px]'
                      : 'hover:ring-1 hover:ring-[#6a5fc1]/80'
                  }`}
                >
                  <img
                    src={imageAnn.dataUrl}
                    alt={imageAnn.name || 'Image'}
                    onMouseDown={(e) =>
                      startDrag(e, 'annotation', ann.id, {
                        domX: ann.domX,
                        domY: ann.domY,
                        width: ann.width,
                        height: ann.height,
                      })
                    }
                    className="w-full h-full object-contain pointer-events-auto cursor-move select-none"
                  />

                  {/* 8 Resize Handles when selected */}
                  {isSelected &&
                    IMAGE_RESIZE_HANDLES.map(({ handle, className, label }) => (
                      <div
                        key={handle}
                        role="button"
                        tabIndex={-1}
                        aria-label={label}
                        data-resize-handle={handle}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          beginHistoryTransaction(txOwnerId);
                          setResizingImage({
                            id: imageAnn.id,
                            handle,
                            startX: e.clientX,
                            startY: e.clientY,
                            initialDomX: imageAnn.domX,
                            initialDomY: imageAnn.domY,
                            initialWidth: imageAnn.width,
                            initialHeight: imageAnn.height,
                            aspectRatio:
                              imageAnn.height > 0 ? imageAnn.width / imageAnn.height : 1,
                            aspectRatioLocked: imageAnn.aspectRatioLocked !== false,
                          });
                        }}
                        className={`absolute pointer-events-auto w-2.5 h-2.5 bg-white border-2 border-[#6a5fc1] dark:border-[#9dc1f5] rounded-full shadow-sm z-50 ${className}`}
                        title={label}
                      />
                    ))}
                </div>
              );
            } else if (ann.type === 'form-field') {
              const formAnn = ann as FormFieldAnnotation;
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                  }}
                  className={`absolute pointer-events-auto group select-none ${
                    isSelected
                      ? 'ring-2 ring-[#6a5fc1] rounded-[4px]'
                      : 'hover:ring-1 hover:ring-[#6a5fc1]/70'
                  }`}
                >
                  {/* Floating Form Field Inspector */}
                  {isSelected && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute -top-8 left-0 flex items-center gap-1.5 bg-[#150f23]/95 border border-[#362d59] text-white rounded-[8px] px-2 py-0.5 shadow-2xl text-[10px] z-50 pointer-events-auto whitespace-nowrap"
                    >
                      <div
                        onMouseDown={(e) =>
                          startDrag(e, 'annotation', ann.id, {
                            domX: ann.domX,
                            domY: ann.domY,
                            width: ann.width,
                            height: ann.height,
                          })
                        }
                        className="flex items-center gap-1 cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white font-mono-code mr-1"
                      >
                        <Move className="w-3 h-3 text-[#c2ef4e]" />
                        <span>Field</span>
                      </div>

                      <div className="w-[1px] h-3 bg-[#362d59]" />

                      <input
                        type="text"
                        value={formAnn.name}
                        onChange={(e) => updateAnnotation(ann.id, { name: e.target.value })}
                        placeholder="Name"
                        className="bg-[#281d40] border border-[#362d59] rounded-[4px] px-1.5 py-0.5 text-[10px] text-white w-16 focus:outline-none focus:ring-1 focus:ring-[#9dc1f5]"
                      />

                      <select
                        value={formAnn.fieldType}
                        onChange={(e) => updateAnnotation(ann.id, { fieldType: e.target.value as any })}
                        className="bg-[#281d40] border border-[#362d59] rounded-[4px] px-1 py-0.5 text-[10px] text-[#bdb8c0] focus:outline-none"
                      >
                        <option value="text">Text</option>
                        <option value="checkbox">Checkbox</option>
                        <option value="dropdown">Dropdown</option>
                      </select>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAnnotation(ann.id);
                        }}
                        className="text-rose-400 hover:text-rose-300 ml-1 cursor-pointer"
                        title="Delete Form Field"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Field Render by Type */}
                  {formAnn.fieldType === 'text' && (
                    <input
                      type="text"
                      value={String(formAnn.value || '')}
                      onChange={(e) => updateAnnotation(ann.id, { value: e.target.value })}
                      placeholder={formAnn.placeholder || 'Type here...'}
                      style={{
                        fontSize: `${(formAnn.fontSize || 12) * zoom}px`,
                        color: formAnn.color || '#1f1633',
                        borderColor: formAnn.borderColor || '#6a5fc1',
                      }}
                      className="w-full h-full px-1.5 bg-[#6a5fc1]/8 border rounded-[4px] border-dashed focus:border-solid focus:bg-white focus:outline-none transition-all font-sans"
                    />
                  )}

                  {formAnn.fieldType === 'checkbox' && (
                    <label className="w-full h-full flex items-center justify-center cursor-pointer bg-[#6a5fc1]/8 border border-dashed border-[#6a5fc1] rounded-[4px]">
                      <input
                        type="checkbox"
                        checked={formAnn.value === true || formAnn.value === 'true'}
                        onChange={(e) => updateAnnotation(ann.id, { value: e.target.checked })}
                        className="w-4 h-4 rounded cursor-pointer accent-[#6a5fc1]"
                      />
                    </label>
                  )}

                  {formAnn.fieldType === 'dropdown' && (
                    <select
                      value={String(formAnn.value || '')}
                      onChange={(e) => updateAnnotation(ann.id, { value: e.target.value })}
                      style={{
                        fontSize: `${(formAnn.fontSize || 11) * zoom}px`,
                      }}
                      className="w-full h-full px-1 bg-[#6a5fc1]/8 border border-[#6a5fc1] border-dashed rounded-[4px] focus:border-solid focus:bg-white focus:outline-none text-xs"
                    >
                      {(formAnn.options || ['Option 1', 'Option 2', 'Option 3']).map((opt, i) => (
                        <option key={i} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            } else if (ann.type === 'shape') {
              const shapeAnn = ann as ShapeAnnotation;
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectAnnotation(ann.id);
                  }}
                  style={{
                    left: `${annLeft}px`,
                    top: `${annTop}px`,
                    width: `${annWidth}px`,
                    height: `${annHeight}px`,
                    zIndex: isSelected ? 48 : 32,
                  }}
                  className={`absolute pointer-events-auto group cursor-move select-none ${
                    isSelected
                      ? 'ring-2 ring-[#6a5fc1] rounded-sm'
                      : 'hover:ring-1 hover:ring-[#6a5fc1]/70'
                  }`}
                >
                  {isSelected && (
                    <div className="absolute -top-7 left-0 right-0 flex items-center justify-between bg-[#150f23]/95 border border-[#362d59] text-white rounded-[6px] px-2 py-0.5 shadow-lg text-[10px] z-50">
                      <div
                        onMouseDown={(e) =>
                          startDrag(e, 'annotation', ann.id, {
                            domX: ann.domX,
                            domY: ann.domY,
                            width: ann.width,
                            height: ann.height,
                          })
                        }
                        className="flex items-center gap-1 cursor-grab active:cursor-grabbing text-[#bdb8c0] hover:text-white font-mono-code"
                      >
                        <Move className="w-3 h-3 text-[#c2ef4e]" />
                        <span className="capitalize">{shapeAnn.shapeType}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAnnotation(ann.id);
                        }}
                        className="text-rose-400 hover:text-rose-300 ml-1 cursor-pointer"
                        title="Delete Shape"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <svg
                    width="100%"
                    height="100%"
                    className="overflow-visible"
                    onMouseDown={(e) =>
                      startDrag(e, 'annotation', ann.id, {
                        domX: ann.domX,
                        domY: ann.domY,
                        width: ann.width,
                        height: ann.height,
                      })
                    }
                  >
                    {shapeAnn.shapeType === 'rectangle' && (
                      <rect
                        x={0}
                        y={0}
                        width={annWidth}
                        height={annHeight}
                        stroke={shapeAnn.strokeColor || '#2563eb'}
                        strokeWidth={(shapeAnn.strokeWidth || 2) * zoom}
                        fill={shapeAnn.fillColor || 'rgba(106,95,193,0.05)'}
                        rx={2}
                      />
                    )}
                    {shapeAnn.shapeType === 'ellipse' && (
                      <ellipse
                        cx={annWidth / 2}
                        cy={annHeight / 2}
                        rx={Math.max(2, annWidth / 2)}
                        ry={Math.max(2, annHeight / 2)}
                        stroke={shapeAnn.strokeColor || '#2563eb'}
                        strokeWidth={(shapeAnn.strokeWidth || 2) * zoom}
                        fill={shapeAnn.fillColor || 'rgba(106,95,193,0.05)'}
                      />
                    )}
                    {shapeAnn.shapeType === 'line' && (
                      <line
                        x1={0}
                        y1={0}
                        x2={annWidth}
                        y2={annHeight}
                        stroke={shapeAnn.strokeColor || '#2563eb'}
                        strokeWidth={(shapeAnn.strokeWidth || 2) * zoom}
                      />
                    )}
                    {shapeAnn.shapeType === 'arrow' && (
                      <g>
                        <defs>
                          <marker
                            id={`arrowhead-${ann.id}`}
                            markerWidth="6"
                            markerHeight="6"
                            refX="5"
                            refY="3"
                            orient="auto"
                          >
                            <polygon
                              points="0 0, 6 3, 0 6"
                              fill={shapeAnn.strokeColor || '#2563eb'}
                            />
                          </marker>
                        </defs>
                        <line
                          x1={0}
                          y1={0}
                          x2={annWidth}
                          y2={annHeight}
                          stroke={shapeAnn.strokeColor || '#2563eb'}
                          strokeWidth={(shapeAnn.strokeWidth || 2) * zoom}
                          markerEnd={`url(#arrowhead-${ann.id})`}
                        />
                      </g>
                    )}
                  </svg>
                </div>
              );
            }
            return null;
          })}
        </div>

        {/* ========================================================================= */}
        {/* Layer 4: Interactive In-Place Text Extraction & Direct Editing Layer       */}
        {/* ========================================================================= */}
        <div className="absolute inset-0 overflow-visible pointer-events-none">
          {textItems.map((item) => {
            const modified = textModifications[item.id];
            const currentItem = modified || item;

            const isSelected = selectedTextItemId === item.id;
            const isEditing = editingItemId === item.id;
            const isModified =
              !!modified &&
              (modified.text !== item.originalText ||
                modified.domX !== item.domX ||
                modified.domY !== item.domY ||
                modified.isModified);

            const itemLeft = (currentItem.domX ?? item.domX) * zoom;
            const itemTop = (currentItem.domY ?? item.domY) * zoom;
            const itemWidth = Math.max(
              currentItem.width ? currentItem.width * zoom : item.width * zoom,
              12
            );
            const itemFontSize = Math.max(8, currentItem.fontSize * zoom);
            const fontCss = getFontFamilyCss(currentItem.fontFamily, currentItem.fontName);
            const lines = (currentItem.text || '').split('\n');

            const handleTextClick = (e: React.MouseEvent) => {
              e.stopPropagation();

              if (activeTool === 'highlight') {
                const newAnn: FreehandHighlightAnnotation = {
                  id: `ann-freehand-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                  type: 'freehand-highlight',
                  pageIndex,
                  points: [
                    { x: Math.round(item.domX - 2), y: Math.round(item.domY + item.height / 2) },
                    {
                      x: Math.round(item.domX + item.width + 2),
                      y: Math.round(item.domY + item.height / 2),
                    },
                  ],
                  color: currentHighlightColor,
                  strokeWidth: 16,
                  opacity: 0.55,
                };
                addAnnotation(newAnn);
                return;
              }

              if (activeTool === 'whiteout') {
                const newAnn: RectAnnotation = {
                  id: `ann-whiteout-${Date.now()}-${Math.random()}`,
                  type: 'whiteout',
                  pageIndex,
                  domX: Math.max(0, item.domX - 1),
                  domY: Math.max(0, item.domY - 1),
                  width: item.width + 2,
                  height: item.height + 2,
                  color: '#ffffff',
                  opacity: 1.0,
                };
                addAnnotation(newAnn);
                return;
              }

              if (activeTool === 'redact') {
                const newAnn: RectAnnotation = {
                  id: `ann-redact-${Date.now()}-${Math.random()}`,
                  type: 'redact',
                  pageIndex,
                  domX: Math.max(0, item.domX - 1),
                  domY: Math.max(0, item.domY - 1),
                  width: item.width + 2,
                  height: item.height + 2,
                  color: '#000000',
                  opacity: 1.0,
                };
                addAnnotation(newAnn);
                return;
              }

              if (!isEditing) {
                startEditingText(currentItem, false);
              }
            };

            const bgMaskColor =
              currentItem.backgroundColor ||
              (currentItem.color === '#ffffff' ? '#000000' : '#ffffff');

            return (
              <React.Fragment key={item.id}>
                {/* Mask original raster canvas glyph whenever editing, modified, or deleted */}
                {(isEditing || isModified || currentItem.isDeleted) && (
                  <div
                    style={{
                      left: `${(item.domX - 2) * zoom}px`,
                      top: `${(item.domY - 1) * zoom}px`,
                      width: `${(item.width + 6) * zoom}px`,
                      height: `${Math.max(item.height, item.fontSize * 1.18) * zoom + 2}px`,
                      backgroundColor: bgMaskColor,
                    }}
                    className="absolute pointer-events-none z-[15] rounded-[1px]"
                  />
                )}

                {/* Render the editable / interactive text at current position */}
                {!currentItem.isDeleted && (
                  <div
                    ref={isEditing ? textAnchorRef : undefined}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={handleTextClick}
                    style={{
                      left: `${itemLeft}px`,
                      top: `${itemTop}px`,
                      width:
                        currentItem.align && currentItem.align !== 'left'
                          ? `${Math.max(currentItem.width || item.width, 20) * zoom}px`
                          : isEditing || isModified
                            ? 'max-content'
                            : currentItem.width
                              ? `${currentItem.width * zoom}px`
                              : `${itemWidth}px`,
                      minWidth: `${itemWidth}px`,
                      zIndex: isEditing
                        ? 55
                        : isSelected
                          ? 48
                          : isModified
                            ? 40
                            : activeTool === 'edit-text' ||
                                activeTool === 'highlight' ||
                                activeTool === 'whiteout' ||
                                activeTool === 'redact'
                              ? 38
                              : 30,
                      lineHeight: 1.2,
                      overflow: 'visible',
                    }}
                    className={`absolute transition-all group/text ${
                      activeTool === 'edit-text' ||
                      activeTool === 'select' ||
                      activeTool === 'highlight' ||
                      activeTool === 'whiteout' ||
                      activeTool === 'redact'
                        ? 'pointer-events-auto cursor-pointer'
                        : 'pointer-events-none'
                    } ${
                      isEditing
                        ? 'ring-2 ring-[#6a5fc1] shadow-2xl rounded-[3px] bg-transparent'
                        : isSelected
                          ? 'ring-[1.5px] ring-[#6a5fc1] bg-[#6a5fc1]/8 rounded-[3px]'
                          : activeTool === 'edit-text' || activeTool === 'select'
                            ? 'hover:ring-1 hover:ring-[#6a5fc1]/80 hover:bg-[#6a5fc1]/8 rounded-[3px]'
                            : activeTool === 'whiteout'
                              ? 'hover:ring-1 hover:ring-rose-400 hover:bg-rose-400/25 rounded-[3px]'
                              : activeTool === 'redact'
                                ? 'hover:ring-1 hover:ring-black hover:bg-black/25 rounded-[3px]'
                                : ''
                    }`}
                    title={
                      activeTool === 'highlight'
                        ? 'Click to Highlight this text'
                        : activeTool === 'whiteout'
                          ? 'Click to Whiteout this text'
                          : activeTool === 'redact'
                            ? 'Click to Permanently Redact this text'
                            : 'Click to Edit / Move this text'
                    }
                  >
                    {isEditing ? (
                      <textarea
                        autoFocus
                        value={textEditDraft?.text ?? currentItem.text}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          updateDraft({ text: e.target.value });
                        }}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                            e.preventDefault();
                            e.stopPropagation();
                            e.currentTarget.select();
                            return;
                          }
                          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                            e.preventDefault();
                            updateDraft({ isBold: !textEditDraft?.isBold });
                            return;
                          }
                          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                            e.preventDefault();
                            updateDraft({ isItalic: !textEditDraft?.isItalic });
                            return;
                          }
                          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
                            e.preventDefault();
                            updateDraft({ isUnderline: !textEditDraft?.isUnderline });
                            return;
                          }
                          if (e.key === 'Enter') {
                            if (e.ctrlKey || e.metaKey) {
                              e.preventDefault();
                              commitEditDraft();
                            } else {
                              e.stopPropagation();
                            }
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            discardEditDraft();
                          }
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          fontSize: `${itemFontSize}px`,
                          fontFamily: fontCss,
                          fontWeight: currentItem.isBold ? 700 : 400,
                          fontStyle: currentItem.isItalic ? 'italic' : 'normal',
                          textDecoration: currentItem.isUnderline ? 'underline' : 'none',
                          textAlign: currentItem.align || 'left',
                          color: currentItem.color || '#000000',
                          backgroundColor: 'transparent',
                          caretColor: currentItem.color || '#000000',
                          lineHeight: 1.25,
                          padding: '0 0 4px 0',
                          margin: 0,
                          width: `${Math.max(
                            itemWidth + 16,
                            Math.max(
                              ...(textEditDraft?.text ?? currentItem.text ?? '')
                                .split('\n')
                                .map((l) => l.length),
                              4
                            ) *
                              itemFontSize *
                              0.64 +
                              20
                          )}px`,
                          minWidth: `${Math.max(80, itemWidth)}px`,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          verticalAlign: 'top',
                          overflow: 'hidden',
                          userSelect: 'text',
                          WebkitUserSelect: 'text',
                        }}
                        className="border-none outline-none resize-none block select-text"
                        rows={Math.max(1, lines.length)}
                      />
                    ) : isModified ? (
                      <span
                        style={{
                          fontSize: `${itemFontSize}px`,
                          fontFamily: fontCss,
                          fontWeight: currentItem.isBold ? 700 : 400,
                          fontStyle: currentItem.isItalic ? 'italic' : 'normal',
                          textDecoration: currentItem.isUnderline ? 'underline' : 'none',
                          textAlign: currentItem.align || 'left',
                          color: currentItem.color || '#000000',
                          lineHeight: 1.2,
                          display: 'block',
                          overflow: 'visible',
                          whiteSpace: lines.length > 1 ? 'pre-wrap' : 'pre',
                          wordBreak: 'break-word',
                        }}
                      >
                        {currentItem.text}
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: `${itemFontSize}px`,
                          lineHeight: 1.25,
                          display: 'inline-block',
                          whiteSpace: lines.length > 1 ? 'pre-wrap' : 'pre',
                          wordBreak: 'break-word',
                        }}
                        className="opacity-0 select-none"
                      >
                        {currentItem.text}
                      </span>
                    )}

                    {/* Horizontal Width Resize Handle */}
                    {(isSelected || isEditing) && (
                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          beginHistoryTransaction(txOwnerId);
                          setResizingTextItem({
                            id: item.id,
                            isAnnotation: false,
                            startX: e.clientX,
                            initialWidth: currentItem.width || item.width,
                          });
                        }}
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#6a5fc1]/40 rounded-r transition-colors"
                        title="Drag to resize text width"
                      />
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* ========================================================================= */}
        {/* Layer 5: Clamped Viewport-Fixed Contextual Floating Toolbars (z-index 60) */}
        {/* ========================================================================= */}
        {textEditDraft &&
          renderRichTextToolbar(
            textEditDraft,
            textEditDraft.isAnnotation,
            (updates) => updateDraft(updates),
            () => deleteActiveDraft(),
            () => commitEditDraft(),
            () => discardEditDraft()
          )}

        {selectedImageAnn && renderImageFloatingToolbar(selectedImageAnn)}
      </div>
    </div>
  );
};
