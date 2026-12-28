import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { useToastStore } from '../../store/toastStore';
import { PageThumbnail } from '../PageThumbnail';
import { PagePreviewLightbox } from '../PagePreviewLightbox';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';
import {
  X,
  ArrowClockwise as RotateCw,
  Trash as Trash2,
  SquaresFour as LayoutGrid,
  Check,
  ArrowSquareOut as ExternalLink,
  Eye,
} from '@phosphor-icons/react';

export const OrganizeModal: React.FC = () => {
  const { 
    activeModal,
    setActiveModal, 
    documentBytes,
    pdfDocProxy,
    pageDimensions, 
    deletedPages, 
    pageRotations, 
    rotatePage, 
    deletePage,
    setCurrentPage 
  } = usePDFStore();

  const [previewPageNumber, setPreviewPageNumber] = useState<number | null>(null);
  const [selectedPageIndices, setSelectedPageIndices] = useState<number[]>([]);

  useEffect(() => {
    if (activeModal !== 'organize' || previewPageNumber !== null) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, previewPageNumber, setActiveModal]);

  if (activeModal !== 'organize') return null;

  const activePages = pageDimensions.filter(p => !deletedPages.includes(p.pageNumber - 1));
  const activeIndices = activePages.map(p => p.pageNumber - 1);
  const validSelected = selectedPageIndices.filter(idx => activeIndices.includes(idx));

  const toggleSelect = (pageIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedPageIndices(prev =>
      prev.includes(pageIdx) ? prev.filter(id => id !== pageIdx) : [...prev, pageIdx]
    );
  };

  const handleBulkDelete = () => {
    if (validSelected.length === 0) return;
    if (validSelected.length >= activePages.length) {
      useToastStore.getState().showToast('At least 1 page must remain in the document.', 'warning');
      return;
    }
    const count = validSelected.length;
    validSelected.forEach(idx => deletePage(idx));
    setSelectedPageIndices([]);
    useToastStore.getState().showToast(`Deleted ${count} page${count > 1 ? 's' : ''}`, 'info');
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-[#150f23]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fade-in">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="organize-modal-title"
          className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] transition-colors"
        >
          {/* Modal Header */}
          <div className="px-7 py-5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 bg-[var(--surface-canvas)] backdrop-blur shrink-0">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-[10px] bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e] border border-[#6a5fc1]/25 flex items-center justify-center font-bold shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <h2 id="organize-modal-title" className="font-display text-base font-bold text-[var(--text-primary)]">
                  Organize Document Pages
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Click any thumbnail to Quick Preview, or rotate and delete pages
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="p-2 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Body: Scrollable Grid with Real PDF Page Previews */}
          <div className="p-7 overflow-y-auto flex-1 bg-[var(--surface-canvas)]">
            {!documentBytes || activePages.length === 0 ? (
              <ModalDocumentDropzone
                title="Select a PDF to organize and rotate pages"
                subtitle="Upload any document to reorder, delete, and manage its visual page structure."
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {activePages.map((page) => {
                  const pageIdx = page.pageNumber - 1;
                  const rot = pageRotations[pageIdx] || 0;

                return (
                  <div
                    key={page.pageNumber}
                    className={`bg-[var(--surface-panel)] border rounded-[10px] p-3 flex flex-col items-center group relative hover:shadow-md transition-all ${
                      validSelected.includes(pageIdx)
                        ? 'border-[#6a5fc1] ring-2 ring-[#6a5fc1]/30'
                        : 'border-[var(--border-hairline)] hover:border-[#6a5fc1]'
                    }`}
                  >
                    {/* Multi-Select Checkbox */}
                    <button
                      type="button"
                      onClick={(e) => toggleSelect(pageIdx, e)}
                      className={`absolute top-4 left-4 z-20 w-5 h-5 rounded-[6px] border flex items-center justify-center transition-all cursor-pointer ${
                        validSelected.includes(pageIdx)
                          ? 'bg-[#6a5fc1] border-[#6a5fc1] text-white opacity-100'
                          : 'bg-white/95 dark:bg-[#150f23]/95 border-[#cfcfdb] dark:border-[#362d59] text-transparent opacity-0 group-hover:opacity-100'
                      }`}
                      title="Select page for bulk delete"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    {/* Rendered PDF Page Thumbnail with Quick Preview Hover Overlay */}
                    <div 
                      onClick={() => setPreviewPageNumber(page.pageNumber)}
                      className="relative w-full flex items-center justify-center p-1 bg-[var(--surface-canvas)] rounded-[8px] border border-[var(--border-hairline)] overflow-hidden cursor-pointer group/thumb"
                      title="Click to Quick Preview page"
                    >
                      <PageThumbnail
                        pdfDoc={pdfDocProxy}
                        pageNumber={page.pageNumber}
                        rotation={rot}
                      />

                      {/* Hover Quick Preview Action Pill */}
                      <div className="absolute inset-0 bg-[#150f23]/50 backdrop-blur-[1px] opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="flex items-center gap-1 px-2.5 py-1 bg-[#150f23] text-white border border-[#362d59] rounded-[8px] text-[11px] font-bold shadow-lg transform translate-y-1 group-hover/thumb:translate-y-0 transition-transform">
                          <Eye className="w-3.5 h-3.5 text-[#c2ef4e]" />
                          <span>Quick Preview</span>
                        </span>
                      </div>
                    </div>

                    {/* Card Controls */}
                    <div className="mt-3 w-full flex flex-col gap-2.5 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Page {page.pageNumber}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {Math.round(page.width)}×{Math.round(page.height)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        {/* Quick Preview Icon Button */}
                        <button
                          onClick={() => setPreviewPageNumber(page.pageNumber)}
                          className="p-1.5 rounded-[6px] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:bg-[#6a5fc1]/15 hover:text-[#422082] dark:hover:text-[#c2ef4e] transition-colors cursor-pointer"
                          title="Quick Preview this page"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* Jump to Page in Workspace */}
                        <button
                          onClick={() => {
                            setCurrentPage(page.pageNumber);
                            setActiveModal(null);
                          }}
                          className="p-1.5 rounded-[6px] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:bg-[#6a5fc1]/15 hover:text-[#422082] dark:hover:text-[#c2ef4e] transition-colors cursor-pointer"
                          title="Jump to this page in Editor"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>

                        {/* Rotate 90° */}
                        <button
                          onClick={() => rotatePage(pageIdx, 90)}
                          className="p-1.5 rounded-[6px] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          title="Rotate 90° Clockwise"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>

                        {/* Delete Page */}
                        <button
                          onClick={() => {
                            if (activePages.length > 1) {
                              deletePage(pageIdx);
                            } else {
                              useToastStore.getState().showToast('Cannot delete the only remaining page.', 'warning');
                            }
                          }}
                          className="p-1.5 rounded-[6px] bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-500 transition-colors cursor-pointer"
                          title="Delete Page"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-7 py-5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {activePages.length} active page{activePages.length === 1 ? '' : 's'}
              </span>
              {validSelected.length > 0 && (
                <div className="flex items-center gap-2.5 pl-3 border-l border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => setSelectedPageIndices([])}
                    className="px-3 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Clear ({validSelected.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected ({validSelected.length})</span>
                  </button>
                </div>
              )}
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="btn-cap flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-sm transition-all cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Done Organizing</span>
            </button>
          </div>
        </div>
      </div>

      {/* High-Resolution Quick Page Preview Lightbox */}
      {previewPageNumber !== null && (
        <PagePreviewLightbox
          pdfDoc={pdfDocProxy}
          initialPageNumber={previewPageNumber}
          totalPages={pageDimensions.length}
          pageDimensions={pageDimensions}
          pageRotations={pageRotations}
          onRotate={rotatePage}
          onClose={() => setPreviewPageNumber(null)}
        />
      )}
    </>
  );
};
