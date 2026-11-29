import React from 'react';
import { usePDFStore } from '../store/pdfStore';
import {
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  MagnifyingGlassPlus as ZoomIn,
  MagnifyingGlassMinus as ZoomOut,
  Lock,
  ArrowsOut as Maximize2,
} from '@phosphor-icons/react';

export const ViewportBar: React.FC = () => {
  const {
    currentPage,
    setCurrentPage,
    pageDimensions,
    deletedPages,
    zoom,
    setZoom,
    activeTool,
  } = usePDFStore();

  const activePages = pageDimensions.filter(
    (p) => !deletedPages.includes(p.pageNumber - 1)
  );
  const totalPages = activePages.length;
  const currentIdx = activePages.findIndex((p) => p.pageNumber === currentPage);

  const goPrev = () => {
    if (currentIdx > 0) {
      setCurrentPage(activePages[currentIdx - 1].pageNumber);
    }
  };

  const goNext = () => {
    if (currentIdx >= 0 && currentIdx < totalPages - 1) {
      setCurrentPage(activePages[currentIdx + 1].pageNumber);
    }
  };

  const handleFitWidth = () => {
    const firstWidth = activePages[0]?.width || 595;
    const available = Math.max(360, window.innerWidth - 520);
    const fit = Math.max(0.5, Math.min(1.5, available / firstWidth));
    setZoom(fit);
  };

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-zinc-200/90 dark:border-zinc-800/90 shadow-2xl text-xs text-zinc-700 dark:text-zinc-200">
        {/* Page Navigation */}
        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={goPrev}
            disabled={currentIdx <= 0}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            title="Previous Page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] font-medium px-1.5 min-w-[64px] text-center">
            {currentPage} / {totalPages || 1}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={currentIdx < 0 || currentIdx >= totalPages - 1}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            title="Next Page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setZoom(zoom - 0.1)}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1.0)}
            className="px-1.5 py-0.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 font-mono text-[11px] font-semibold min-w-[46px] text-center cursor-pointer"
            title="Reset to 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom(zoom + 0.1)}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            title="Fit to Width"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Active Tool & Local Privacy Badge */}
        <div className="hidden sm:flex items-center gap-2 pl-1 text-[11px]">
          <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px] text-zinc-600 dark:text-zinc-300 capitalize">
            {activeTool.replace('-', ' ')}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
            <Lock className="w-3 h-3" /> Local
          </span>
        </div>
      </div>
    </div>
  );
};
