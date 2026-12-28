import React, { createContext, useEffect, useRef, useState } from 'react';
import { WarningCircle, UploadSimple, DownloadSimple, X } from '@phosphor-icons/react';
import { usePDFStore } from '../store/pdfStore';
import { PageView } from './PageView';
import { ViewportBar } from './ViewportBar';

export const WorkspaceViewportContext = createContext<React.RefObject<HTMLElement | null> | null>(null);

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isImageOnlyDrag(dt: DataTransfer | null): boolean {
  if (!dt?.items || dt.items.length === 0) return false;
  const fileItems = Array.from(dt.items).filter((item) => item.kind === 'file');
  return fileItems.length > 0 && fileItems.every((item) => item.type.startsWith('image/'));
}

function hasFileDragTypes(dt: DataTransfer | null): boolean {
  if (!dt) return false;
  return Array.from(dt.types ?? []).includes('Files');
}

export const Workspace: React.FC = () => {
  const {
    pageDimensions,
    deletedPages,
    selectedTextItemId,
    selectedAnnotationId,
    currentPage,
    setCurrentPage,
    setActiveTool,
    undo,
    redo,
    deleteTextItem,
    deleteAnnotation,
    setActiveModal,
    pendingDocumentImport,
    requestDocumentImport,
    confirmPendingImport,
    cancelPendingImport,
    fileName,
  } = usePDFStore();

  const mainContainerRef = useRef<HTMLElement>(null);
  const isScrollingProgrammatically = useRef(false);
  const dragDepthRef = useRef(0);

  const activePages = pageDimensions.filter((p) => !deletedPages.includes(p.pageNumber - 1));
  const [, setViewportTick] = useState(0);
  const [isPdfDragOver, setIsPdfDragOver] = useState(false);

  // Dynamic Browser Zoom & Viewport Listener (Auto adapts when browser zoom changes 80%-200%)
  useEffect(() => {
    const handleViewportChange = () => {
      setViewportTick((prev) => (prev + 1) % 1000);
    };

    window.addEventListener('resize', handleViewportChange);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
    }

    const mediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const handleMediaChange = () => handleViewportChange();
    try {
      mediaQuery.addEventListener('change', handleMediaChange);
    } catch {}

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
      }
      try {
        mediaQuery.removeEventListener('change', handleMediaChange);
      } catch {}
    };
  }, []);

  // 1. Two-way synchronization: Scroll canvas when currentPage changes (e.g. from sidebar click)
  useEffect(() => {
    if (!currentPage || isScrollingProgrammatically.current) return;
    const targetPage = document.getElementById(`pdf-page-${currentPage}`);
    const container = mainContainerRef.current;
    if (targetPage && container) {
      isScrollingProgrammatically.current = true;
      const containerRect = container.getBoundingClientRect();
      const targetRect = targetPage.getBoundingClientRect();
      const scrollOffset = targetRect.top - containerRect.top + container.scrollTop - 20;
      container.scrollTo({ top: Math.max(0, scrollOffset), behavior: 'smooth' });
      const timer = setTimeout(() => {
        isScrollingProgrammatically.current = false;
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [currentPage]);

  // 2. Two-way synchronization: Update currentPage as user scrolls through pages in the workspace
  useEffect(() => {
    const container = mainContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      if (isScrollingProgrammatically.current) return;
      const containerRect = container.getBoundingClientRect();
      const containerTargetY = containerRect.top + 140;

      let closestPage = currentPage;
      let minDistance = Infinity;

      for (const page of activePages) {
        const el = document.getElementById(`pdf-page-${page.pageNumber}`);
        if (el) {
          const rect = el.getBoundingClientRect();
          const distance = Math.abs(rect.top - containerTargetY);
          if (distance < minDistance) {
            minDistance = distance;
            closestPage = page.pageNumber;
          }
        }
      }

      if (closestPage !== currentPage) {
        setCurrentPage(closestPage);
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [activePages, currentPage, setCurrentPage]);

  // Close dirty-import confirmation modal on Escape
  useEffect(() => {
    if (!pendingDocumentImport) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelPendingImport();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [pendingDocumentImport, cancelPendingImport]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (pendingDocumentImport) return;

      const targetEl = e.target as HTMLElement | null;
      const targetTag = targetEl?.tagName;
      const isTyping =
        targetTag === 'INPUT' ||
        targetTag === 'TEXTAREA' ||
        targetTag === 'SELECT' ||
        Boolean(targetEl?.isContentEditable);

      // Allow Ctrl/Cmd+S export preview even while typing in an input/textarea
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setActiveModal('export');
        return;
      }

      // Skip single-key tool shortcuts & native text undo/backspace while typing
      if (isTyping) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          redo();
        } else {
          e.preventDefault();
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) {
        setActiveTool('select');
      } else if (e.key.toLowerCase() === 'e') {
        setActiveTool('edit-text');
      } else if (e.key.toLowerCase() === 't') {
        setActiveTool('add-text');
      } else if (e.key.toLowerCase() === 'w') {
        setActiveTool('whiteout');
      } else if (e.key.toLowerCase() === 'r') {
        setActiveTool('redact');
      } else if (e.key.toLowerCase() === 'h') {
        setActiveTool('highlight');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTextItemId) {
          e.preventDefault();
          deleteTextItem(selectedTextItemId);
        } else if (selectedAnnotationId) {
          e.preventDefault();
          deleteAnnotation(selectedAnnotationId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    pendingDocumentImport,
    selectedTextItemId,
    selectedAnnotationId,
    undo,
    redo,
    setActiveModal,
    setActiveTool,
    deleteTextItem,
    deleteAnnotation,
  ]);

  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFileDragTypes(e.dataTransfer)) return;
    dragDepthRef.current += 1;
    if (!isImageOnlyDrag(e.dataTransfer)) {
      setIsPdfDragOver(true);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFileDragTypes(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isImageOnlyDrag(e.dataTransfer) && !isPdfDragOver) {
      setIsPdfDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFileDragTypes(e.dataTransfer)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0 || !e.currentTarget.contains(e.relatedTarget as Node | null)) {
      dragDepthRef.current = 0;
      setIsPdfDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    dragDepthRef.current = 0;
    setIsPdfDragOver(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (isPdfFile(file)) {
      e.preventDefault();
      e.stopPropagation();
      void file.arrayBuffer().then((buffer) => {
        requestDocumentImport(new Uint8Array(buffer), file.name);
      });
    }
  };

  return (
    <WorkspaceViewportContext.Provider value={mainContainerRef}>
      <main
        ref={mainContainerRef}
        data-workspace-viewport
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex-1 min-w-0 h-full bg-[var(--surface-canvas)] bg-grid-pattern-light dark:bg-grid-pattern overflow-y-auto overflow-x-auto relative transition-all ${
          isPdfDragOver ? 'ring-2 ring-inset ring-[#6a5fc1] dark:ring-[#c2ef4e]' : ''
        }`}
      >
        {isPdfDragOver && (
          <div className="pointer-events-none sticky top-4 z-40 flex justify-center px-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#150f23]/95 border border-[#362d59] text-white shadow-2xl text-xs font-medium animate-fade-in">
              <UploadSimple className="w-4 h-4 text-[#c2ef4e]" />
              <span>Drop PDF to open in PaperPDF</span>
            </div>
          </div>
        )}

        {/* Pages Container */}
        <div className="flex flex-col items-center w-full min-h-full pt-6 pb-24 px-4">
          {activePages.map((page) => (
            <PageView key={page.pageNumber} pageNumber={page.pageNumber} />
          ))}
        </div>

        {/* Floating Bottom Viewport & Page Pill */}
        <ViewportBar />

        {/* Unsaved Changes Confirmation Modal for Workspace PDF Import */}
        {pendingDocumentImport && (
          <div
            className="fixed inset-0 z-[95] bg-[#150f23]/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={cancelPendingImport}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pending-import-title"
              className="w-full max-w-md bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl overflow-hidden animate-popover"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/30 flex items-center justify-center shrink-0">
                    <WarningCircle className="w-5 h-5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="pending-import-title"
                      className="font-display text-sm font-bold text-[var(--text-primary)]"
                    >
                      Replace Current Document?
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      You have unsaved edits in {fileName || 'your active PDF'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={cancelPendingImport}
                  aria-label="Cancel import"
                  className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                <p>
                  Opening the incoming PDF will replace the active workspace and discard any unexported edits:
                </p>
                <div className="px-3 py-2 rounded-[8px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] font-mono-code text-[11px] text-[var(--text-primary)] truncate">
                  {pendingDocumentImport.fileName}
                </div>
              </div>

              {/* Actions */}
              <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelPendingImport}
                  className="px-3 py-2 rounded-[8px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cancelPendingImport();
                    setActiveModal('export');
                  }}
                  className="btn-cap inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-[11px] uppercase transition-colors cursor-pointer"
                >
                  <DownloadSimple className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
                  <span>Export Current First</span>
                </button>
                <button
                  type="button"
                  onClick={() => void confirmPendingImport()}
                  className="btn-cap inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-[11px] uppercase shadow-sm transition-colors cursor-pointer"
                >
                  <UploadSimple className="w-3.5 h-3.5" />
                  <span>Replace Document</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </WorkspaceViewportContext.Provider>
  );
};
