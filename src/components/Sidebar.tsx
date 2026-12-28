import React, { useState } from 'react';
import { usePDFStore } from '../store/pdfStore';
import { useToastStore } from '../store/toastStore';
import { PageThumbnail } from './PageThumbnail';
import {
  ArrowClockwise as RotateCw,
  Trash as Trash2,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  Stack as Layers,
  SquaresFour as LayoutGrid,
  Check,
} from '@phosphor-icons/react';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onToggle }) => {
  const {
    pdfDocProxy,
    pageDimensions,
    deletedPages,
    currentPage,
    setCurrentPage,
    rotatePage,
    deletePage,
    pageRotations,
    setActiveModal,
  } = usePDFStore();

  const [selectedPageIndices, setSelectedPageIndices] = useState<number[]>([]);

  const activePages = pageDimensions.filter((p) => !deletedPages.includes(p.pageNumber - 1));
  const activeIndices = activePages.map((p) => p.pageNumber - 1);
  const validSelected = selectedPageIndices.filter((idx) => activeIndices.includes(idx));

  const toggleSelectPage = (pageIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedPageIndices((prev) =>
      prev.includes(pageIdx) ? prev.filter((id) => id !== pageIdx) : [...prev, pageIdx]
    );
  };

  const handleBulkDelete = () => {
    if (validSelected.length === 0) return;
    if (validSelected.length >= activePages.length) {
      useToastStore.getState().showToast('At least 1 page must remain in the document.', 'warning');
      return;
    }
    const count = validSelected.length;
    validSelected.forEach((idx) => deletePage(idx));
    setSelectedPageIndices([]);
    useToastStore.getState().showToast(`Deleted ${count} page${count > 1 ? 's' : ''}`, 'info');
  };

  if (!isOpen) {
    return (
      <button
        onClick={onToggle}
        className="absolute left-16 top-16 z-20 p-2 bg-[var(--surface-panel)] border border-[var(--border-hairline)] text-[var(--text-secondary)] rounded-lg hover:bg-[var(--surface-subtle)] shadow-md backdrop-blur transition-all cursor-pointer"
        title="Open Page Thumbnails"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    );
  }

  return (
    <aside className="w-52 border-r border-[var(--border-hairline)] bg-[var(--surface-elevated)]/95 backdrop-blur-md flex flex-col h-full select-none z-20 shrink-0 transition-colors">
      {/* Sidebar Header */}
      <div className="h-10 px-3 border-b border-[var(--border-hairline)] flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-panel)]/80 backdrop-blur">
        <div className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
          <span className="text-[11px] font-mono-code font-semibold tracking-wider">PAGES ({activePages.length})</span>
        </div>
        <button
          onClick={onToggle}
          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
          title="Collapse Sidebar"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Multi-Select Bulk Action Bar */}
      {validSelected.length > 0 && (
        <div className="px-2.5 py-2 border-b border-[var(--border-hairline)] bg-[#6a5fc1]/10 flex items-center justify-between gap-1.5 text-[11px]">
          <span className="font-mono font-semibold text-[#422082] dark:text-[#c2ef4e]">
            {validSelected.length} selected
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedPageIndices([])}
              className="px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-panel)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              title="Delete Selected Pages"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Thumbnails List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {activePages.map((page) => {
          const pageIdx = page.pageNumber - 1;
          const isCurrent = currentPage === page.pageNumber;
          const isSelected = validSelected.includes(pageIdx);
          const rot = pageRotations[pageIdx] || 0;

          return (
            <div
              key={page.pageNumber}
              onClick={() => {
                setCurrentPage(page.pageNumber);
                const targetPage = document.getElementById(`pdf-page-${page.pageNumber}`);
                if (targetPage) {
                  targetPage.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className={`group relative p-1.5 rounded-[10px] border transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 ring-2 ring-[#6a5fc1]/30 shadow-md'
                  : isCurrent
                    ? 'border-[#6a5fc1] dark:border-[#c2ef4e]/80 bg-[var(--surface-panel)] shadow-md ring-1 ring-[#6a5fc1]/25 dark:ring-[#c2ef4e]/25'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-panel)] hover:border-[var(--border-strong)]'
              }`}
            >
              {/* Multi-Select Checkbox */}
              <button
                type="button"
                onClick={(e) => toggleSelectPage(pageIdx, e)}
                className={`absolute top-2.5 left-2.5 z-10 w-5 h-5 rounded-[6px] border flex items-center justify-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#6a5fc1] border-[#6a5fc1] text-white opacity-100'
                    : 'bg-white/95 dark:bg-[#150f23]/95 border-[#cfcfdb] dark:border-[#362d59] text-transparent opacity-0 group-hover:opacity-100'
                }`}
                title="Select page for bulk delete"
              >
                <Check className="w-3 h-3" />
              </button>

              {/* Miniature PDF Render Container */}
              <div className="w-full bg-white rounded-lg overflow-hidden shadow-sm border border-[var(--border-hairline)] flex items-center justify-center">
                <PageThumbnail
                  pdfDoc={pdfDocProxy}
                  pageNumber={page.pageNumber}
                  rotation={rot}
                />
              </div>

              {/* Page Number & Hover Actions */}
              <div className="mt-1.5 flex items-center justify-between px-0.5">
                <span className="text-[11px] font-mono font-medium text-[var(--text-secondary)]">
                  Page {page.pageNumber}
                </span>

                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      rotatePage(pageIdx, 90);
                    }}
                    className="p-1 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activePages.length > 1) {
                        deletePage(pageIdx);
                        useToastStore.getState().showToast(`Removed Page ${page.pageNumber}`, 'info');
                      } else {
                        useToastStore.getState().showToast('Cannot delete the only remaining page.', 'warning');
                      }
                    }}
                    className="p-1 rounded bg-[var(--surface-subtle)] text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="Delete Page"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sidebar Footer */}
      <div className="p-2.5 border-t border-[var(--border-hairline)] bg-[var(--surface-panel)]/70">
        <button
          type="button"
          onClick={() => setActiveModal('organize')}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11px] font-medium bg-[var(--surface-subtle)] hover:bg-[var(--surface-panel)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors cursor-pointer"
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
          <span>Organize Pages Grid</span>
        </button>
      </div>
    </aside>
  );
};
