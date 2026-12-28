import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { applyPageNumbers } from '../../core/pdfEngine';
import { X, Hash, Check } from 'lucide-react';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';

export const PageNumbersModal: React.FC = () => {
  const { setActiveModal, documentBytes, fileName, loadDocument } = usePDFStore();

  // Page Numbers State
  const [pageNumberFormat, setPageNumberFormat] = useState<'Page {n} of {total}' | '{n} / {total}' | '{n}'>('Page {n} of {total}');
  const [pageNumberPosition, setPageNumberPosition] = useState<'bottom-center' | 'bottom-right' | 'top-right' | 'bottom-left'>('bottom-center');
  const [pageNumberFontSize, setPageNumberFontSize] = useState(10);
  const [pageNumberColor, setPageNumberColor] = useState('#4b5563');

  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [setActiveModal]);

  const handleApply = async () => {
    if (!documentBytes) return;
    setIsProcessing(true);
    try {
      const updatedBytes = await applyPageNumbers(
        documentBytes,
        {
          enabled: true,
          format: pageNumberFormat,
          position: pageNumberPosition,
          fontSize: pageNumberFontSize,
          color: pageNumberColor,
        }
      );

      await loadDocument(updatedBytes, fileName);
      setIsProcessing(false);
      setActiveModal(null);
    } catch (err) {
      console.error('Failed to apply page numbers:', err);
      alert('Error applying page numbering to document.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#150f23]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="page-numbers-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors"
      >
        {/* Modal Header */}
        <div className="h-14 px-5 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e] border border-[#6a5fc1]/25 flex items-center justify-center">
              <Hash className="w-4 h-4" />
            </div>
            <div>
              <h2 id="page-numbers-modal-title" className="font-display text-sm font-bold text-[var(--text-primary)]">
                Page Numbers & Headers
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] font-mono truncate max-w-[280px]">
                {fileName || 'No document selected'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 bg-[var(--surface-canvas)]">
          {!documentBytes ? (
            <div className="py-4">
              <ModalDocumentDropzone
                title="Upload PDF to Add Page Numbers"
                subtitle="Configure Bates numbers, footers, and headers for your PDF"
              />
            </div>
          ) : (
            <div className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[10px] p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Pagination Configuration
                </span>
              </div>

              <div className="space-y-4 pt-1">
                {/* Position */}
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1.5">
                    Page Number Position
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'bottom-center', label: 'Bottom Center' },
                      { id: 'bottom-right', label: 'Bottom Right' },
                      { id: 'bottom-left', label: 'Bottom Left' },
                      { id: 'top-right', label: 'Top Right' },
                    ].map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setPageNumberPosition(pos.id as any)}
                        className={`px-3 py-2 text-xs font-medium rounded-[8px] border text-left transition-all cursor-pointer ${
                          pageNumberPosition === pos.id
                            ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e] font-bold ring-1 ring-[#6a5fc1]'
                            : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Format */}
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1.5">
                    Numbering Format
                  </label>
                  <select
                    value={pageNumberFormat}
                    onChange={(e: any) => setPageNumberFormat(e.target.value)}
                    className="w-full bg-[var(--surface-canvas)] border border-[var(--border-strong)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5] font-medium"
                  >
                    <option value="Page {n} of {total}">Page 1 of 10 (Full Page Count)</option>
                    <option value="{n} / {total}">1 / 10 (Compact Fraction)</option>
                    <option value="{n}">1 (Page number only)</option>
                  </select>
                </div>

                {/* Font Size & Color */}
                <div className="grid grid-cols-2 gap-4 pt-1">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                      <span>Font Size</span>
                      <span className="font-mono">{pageNumberFontSize}pt</span>
                    </div>
                    <input
                      type="range"
                      min="8"
                      max="18"
                      step="1"
                      value={pageNumberFontSize}
                      onChange={(e) => setPageNumberFontSize(parseInt(e.target.value))}
                      className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e] cursor-pointer h-1.5 bg-[var(--surface-elevated)] rounded-lg mt-1"
                    />
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                      Text Color
                    </span>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="color"
                        value={pageNumberColor}
                        onChange={(e) => setPageNumberColor(e.target.value)}
                        className="w-8 h-7 rounded-[6px] border border-[var(--border-strong)] cursor-pointer p-0.5 bg-transparent"
                        title="Custom Color"
                      />
                      <span className="text-[11px] font-mono text-[var(--text-muted)] uppercase">{pageNumberColor}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="h-14 px-5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between">
          <button
            onClick={() => setActiveModal(null)}
            className="px-3.5 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          {documentBytes && (
            <button
              onClick={handleApply}
              disabled={isProcessing}
              className="btn-cap flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-sm transition-all disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Applying Numbers...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply to All Pages</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
