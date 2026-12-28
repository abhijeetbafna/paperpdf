import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { convertPdfToImages, type RenderedPageImage } from '../../core/converterEngine';
import { exportModifiedPDF, loadPDFDocument } from '../../core/pdfEngine';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';
import {
  X,
  Image as ImageIcon,
  DownloadSimple as Download,
  FileArchive as Archive,
  Sparkle as Sparkles,
  SpinnerGap as Loader2,
  CheckCircle as FileCheck
} from '@phosphor-icons/react';

export const PdfToImagesModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    documentBytes,
    pdfDocProxy,
    pageDimensions,
    textModifications,
    annotations,
    pageRotations,
    deletedPages,
    fileName
  } = usePDFStore();

  const [dpi, setDpi] = useState<150 | 300 | 600>(300);
  const [format, setFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [quality, setQuality] = useState<number>(0.92);
  const [pageScope, setPageScope] = useState<'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState<string>('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStepText, setCurrentStepText] = useState('');
  const [renderedImages, setRenderedImages] = useState<RenderedPageImage[]>([]);
  const [zipBlobPromise, setZipBlobPromise] = useState<Promise<Blob> | null>(null);
  const [isZipping, setIsZipping] = useState(false);

  useEffect(() => {
    if (activeModal !== 'pdfToImages') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'pdfToImages') return null;

  const activePageCount = pageDimensions.filter(
    (p) => !deletedPages.includes(p.pageNumber - 1)
  ).length;
  const totalPages = activePageCount || (pdfDocProxy?.numPages ?? 1);

  const parsePageRange = (rangeStr: string, maxPages: number): number[] => {
    if (!rangeStr.trim()) {
      return Array.from({ length: maxPages }, (_, i) => i + 1);
    }
    const pages = new Set<number>();
    const parts = rangeStr.split(',');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.includes('-')) {
        const [startStr, endStr] = trimmed.split('-');
        const start = parseInt(startStr, 10);
        const end = parseInt(endStr, 10);
        if (!isNaN(start) && !isNaN(end)) {
          for (let p = Math.max(1, start); p <= Math.min(maxPages, end); p++) {
            pages.add(p);
          }
        }
      } else {
        const p = parseInt(trimmed, 10);
        if (!isNaN(p) && p >= 1 && p <= maxPages) {
          pages.add(p);
        }
      }
    }
    const result = Array.from(pages).sort((a, b) => a - b);
    return result.length > 0 ? result : Array.from({ length: maxPages }, (_, i) => i + 1);
  };

  const handleStartConversion = async () => {
    if (!pdfDocProxy || !documentBytes) return;

    setIsProcessing(true);
    setProgress(0);
    setCurrentStepText('Applying edits & page changes...');
    setRenderedImages([]);

    const targetPages = pageScope === 'all'
      ? Array.from({ length: totalPages }, (_, i) => i + 1)
      : parsePageRange(customRange, totalPages);

    try {
      // Build the edited PDF (excluding deleted pages, including all text edits/annotations/rotations)
      const modifiedBytes = await exportModifiedPDF(
        documentBytes,
        textModifications,
        annotations,
        pageRotations,
        deletedPages
      );
      const { pdfDoc: editedPdfDoc } = await loadPDFDocument(modifiedBytes);

      const result = await convertPdfToImages(
        editedPdfDoc,
        {
          dpi,
          format,
          quality,
          pageRange: targetPages,
        },
        (prog, current, total, latest) => {
          setProgress(prog);
          setCurrentStepText(`Rendering page ${current} of ${total} (${dpi} DPI)...`);
          if (latest) {
            setRenderedImages((prev) => [...prev, latest]);
          }
        }
      );

      setZipBlobPromise(result.zipBlob);
      setCurrentStepText('Completed! High-resolution images ready.');
    } catch (err) {
      console.error('PDF to Image conversion error:', err);
      setCurrentStepText('Conversion failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadSingle = (img: RenderedPageImage) => {
    const link = document.createElement('a');
    link.href = img.dataUrl;
    link.download = img.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAllZip = async () => {
    if (!zipBlobPromise) return;
    setIsZipping(true);
    try {
      const blob = await zipBlobPromise;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const baseName = fileName ? fileName.replace(/\.pdf$/i, '') : 'document';
      link.download = `${baseName}_images_${dpi}dpi.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('ZIP packaging failed:', err);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#150f23]/75 backdrop-blur-sm animate-fade-in select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-to-images-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 id="pdf-to-images-modal-title" className="font-display text-base font-bold tracking-tight">Export PDF to Images</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Extract high-resolution PNG, JPG, or WebP images locally
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {!pdfDocProxy ? (
            <ModalDocumentDropzone
              title="Select a PDF to export as high-resolution images"
              subtitle="Extract crisp PNG, JPG, or WebP page images directly in your browser with selectable DPI presets."
            />
          ) : (
            <>
              {/* Preset Quality / DPI Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Image Resolution & DPI
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { dpi: 150, title: '150 DPI', sub: 'Fast & Web Ready', badge: 'Standard' },
                    { dpi: 300, title: '300 DPI', sub: 'Crystal Clear (Recommended)', badge: 'Print HD' },
                    { dpi: 600, title: '600 DPI', sub: 'Ultra High Fidelity', badge: 'Archival' },
                  ].map((opt) => (
                    <button
                      key={opt.dpi}
                      type="button"
                      onClick={() => setDpi(opt.dpi as any)}
                      disabled={isProcessing}
                      className={`p-3 rounded-[10px] border text-left transition-all relative cursor-pointer ${dpi === opt.dpi
                        ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[var(--text-primary)] ring-2 ring-[#6a5fc1]/30 shadow-sm'
                        : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-[var(--surface-canvas)]'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-bold">{opt.title}</span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                          {opt.badge}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] leading-snug">
                        {opt.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Format Selection */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                    Output Format
                  </label>
                  <div className="flex gap-2">
                    {[
                      { id: 'image/png', label: 'PNG (Lossless)' },
                      { id: 'image/jpeg', label: 'JPEG (Compact)' },
                      { id: 'image/webp', label: 'WebP (Modern)' },
                    ].map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setFormat(fmt.id as any)}
                        disabled={isProcessing}
                        className={`flex-1 py-2 px-2 text-xs font-semibold rounded-[8px] border transition-all cursor-pointer ${format === fmt.id
                          ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e]'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                          }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>

                  {(format === 'image/jpeg' || format === 'image/webp') && (
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs bg-[var(--surface-canvas)] p-2 rounded-[8px] border border-[var(--border-hairline)]">
                      <span className="text-[11px] text-[var(--text-muted)]">Quality:</span>
                      <input
                        type="range"
                        min="0.5"
                        max="1.0"
                        step="0.05"
                        value={quality}
                        onChange={(e) => setQuality(parseFloat(e.target.value))}
                        disabled={isProcessing}
                        className="flex-1 accent-[#6a5fc1] dark:accent-[#c2ef4e] h-1.5 cursor-pointer"
                      />
                      <span className="font-mono font-bold text-[11px] text-[var(--text-primary)] w-8 text-right">
                        {Math.round(quality * 100)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Page Range Selection */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                    Page Scope
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPageScope('all')}
                      disabled={isProcessing}
                      className={`flex-1 py-2 px-2 text-xs font-semibold rounded-[8px] border transition-all cursor-pointer ${pageScope === 'all'
                        ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e]'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                        }`}
                    >
                      All Pages ({totalPages})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageScope('custom')}
                      disabled={isProcessing}
                      className={`flex-1 py-2 px-2 text-xs font-semibold rounded-[8px] border transition-all cursor-pointer ${pageScope === 'custom'
                        ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e]'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                        }`}
                    >
                      Custom Range
                    </button>
                  </div>
                </div>
              </div>

              {pageScope === 'custom' && (
                <div className="animate-fade-in">
                  <input
                    type="text"
                    value={customRange}
                    onChange={(e) => setCustomRange(e.target.value)}
                    placeholder="e.g. 1, 3-5, 8"
                    disabled={isProcessing}
                    className="w-full text-xs font-mono px-3 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5]"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">Specify comma-separated page numbers or ranges</p>
                </div>
              )}

              {/* Progress Bar & Status */}
              {isProcessing && (
                <div className="p-4 rounded-[10px] bg-[#6a5fc1]/10 border border-[#6a5fc1]/30 space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#422082] dark:text-[#c2ef4e] flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {currentStepText}
                    </span>
                    <span className="font-mono font-bold text-[#422082] dark:text-[#c2ef4e]">{progress}%</span>
                  </div>
                  <div className="w-full bg-[var(--surface-elevated)] h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-[#6a5fc1] dark:bg-[#c2ef4e] h-full transition-all duration-200 rounded-full"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Rendered Preview Grid */}
              {renderedImages.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Generated Images ({renderedImages.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadAllZip}
                      disabled={isZipping || !zipBlobPromise}
                      className="btn-cap flex items-center gap-1.5 px-3 py-1.5 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isZipping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                      <span>Download All as ZIP</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-48 overflow-y-auto p-2 bg-[var(--surface-canvas)] rounded-[10px] border border-[var(--border-hairline)]">
                    {renderedImages.map((img) => (
                      <div
                        key={img.pageNumber}
                        className="group relative rounded-[8px] overflow-hidden border border-[var(--border-hairline)] bg-[var(--surface-panel)] shadow-sm flex flex-col"
                      >
                        <div className="aspect-[3/4] overflow-hidden bg-white flex items-center justify-center">
                          <img
                            src={img.dataUrl}
                            alt={img.filename}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="p-1.5 flex items-center justify-between bg-[var(--surface-panel)] border-t border-[var(--border-hairline)] text-[10px]">
                          <span className="font-mono font-bold text-[var(--text-secondary)]">
                            P.{img.pageNumber}
                          </span>
                          <button
                            onClick={() => handleDownloadSingle(img)}
                            className="p-1 rounded-[4px] bg-[var(--surface-elevated)] hover:bg-[#6a5fc1] hover:text-white transition-colors cursor-pointer"
                            title={`Download ${img.filename}`}
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            Rendered 100% locally in-memory
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="px-4 py-2 text-xs font-semibold rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleStartConversion}
              disabled={isProcessing}
              className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#c2ef4e] dark:text-[#422082]" />}
              <span>{renderedImages.length > 0 ? 'Re-Export Images' : 'Start Conversion'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
