import React, { useEffect, useState } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { useToastStore } from '../../store/toastStore';
import { exportModifiedPDF, loadPDFDocument } from '../../core/pdfEngine';
import { StudioModal } from './StudioModal';
import { PageThumbnail } from '../PageThumbnail';
import {
  DownloadSimple as Download,
  FileText,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  ArrowsInLineVertical as Zap,
  Image as ImageIcon,
  CheckCircle as CheckCircle2,
  SpinnerGap as Loader2,
} from '@phosphor-icons/react';

const formatBytes = (bytes: number) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const ExportModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    documentBytes,
    fileName,
    textModifications,
    annotations,
    pageRotations,
    deletedPages,
  } = usePDFStore();
  const { showToast } = useToastStore();

  const defaultBase = (fileName || 'document').replace(/\.pdf$/i, '');
  const [outputName, setOutputName] = useState(`${defaultBase}_edited`);
  const [isBuilding, setIsBuilding] = useState(true);
  const [exportedBytes, setExportedBytes] = useState<Uint8Array | null>(null);
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [totalPreviewPages, setTotalPreviewPages] = useState(1);

  useEffect(() => {
    if (activeModal !== 'export' || !documentBytes) return;

    let cancelled = false;
    setOutputName(`${(fileName || 'document').replace(/\.pdf$/i, '')}_edited`);
    setIsBuilding(true);
    setPreviewPage(1);

    const buildPreview = async () => {
      try {
        const bytes = await exportModifiedPDF(
          documentBytes,
          textModifications,
          annotations,
          pageRotations,
          deletedPages
        );
        if (cancelled) return;
        setExportedBytes(bytes);

        const { pdfDoc, pageDimensions } = await loadPDFDocument(bytes);
        if (cancelled) return;
        setPreviewDoc(pdfDoc);
        setTotalPreviewPages(pageDimensions.length || 1);
      } catch (err) {
        console.error('Export preview error:', err);
        if (!cancelled) {
          showToast('Failed to generate export preview.', 'error');
        }
      } finally {
        if (!cancelled) setIsBuilding(false);
      }
    };

    buildPreview();
    return () => {
      cancelled = true;
    };
  }, [activeModal, documentBytes, fileName, textModifications, annotations, pageRotations, deletedPages, showToast]);

  if (activeModal !== 'export') return null;

  const handleDownload = () => {
    if (!exportedBytes) return;
    const cleanName = (outputName.trim() || 'document_edited').replace(/\.pdf$/i, '');
    const finalFilename = `${cleanName}.pdf`;
    const blob = new Blob([exportedBytes.slice()], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = finalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast(`Downloaded ${finalFilename}`, 'success');
    setActiveModal(null);
  };

  const editCount = Object.keys(textModifications).length + annotations.length;

  return (
    <StudioModal
      title="Export & Download PDF"
      subtitle="Inspect your final pages, rename the output file, and download locally"
      icon={<Download className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />}
      onClose={() => setActiveModal(null)}
      maxWidth="4xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left: Live Final PDF Preview */}
        <div className="md:col-span-7 flex flex-col items-center justify-between p-4 rounded-2xl bg-[var(--surface-canvas)] border border-[var(--border-hairline)] min-h-[360px]">
          {isBuilding ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16">
              <Loader2 className="w-7 h-7 text-[#6a5fc1] dark:text-[#c2ef4e] animate-spin" />
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Preparing final PDF preview...
              </span>
            </div>
          ) : previewDoc ? (
            <>
              <div className="w-full max-w-[280px] bg-white rounded-xl overflow-hidden shadow-lg border border-[var(--border-hairline)]">
                <PageThumbnail pdfDoc={previewDoc} pageNumber={previewPage} />
              </div>

              <div className="flex items-center gap-3 mt-4 px-3 py-1.5 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-hairline)] text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                  disabled={previewPage <= 1}
                  className="p-1 rounded-lg hover:bg-[var(--surface-subtle)] disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono text-[11px] font-semibold">
                  Page {previewPage} of {totalPreviewPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                  disabled={previewPage >= totalPreviewPages}
                  className="p-1 rounded-lg hover:bg-[var(--surface-subtle)] disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
              Preview unavailable
            </div>
          )}
        </div>

        {/* Right: Rename & Export Options */}
        <div className="md:col-span-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-primary)]">
                Output File Name
              </label>
              <div className="flex items-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] focus-within:border-[#6a5fc1] focus-within:ring-2 focus-within:ring-[#9dc1f5]/50 overflow-hidden transition-all">
                <div className="pl-3 text-[var(--text-muted)]">
                  <FileText className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isBuilding && exportedBytes) {
                      handleDownload();
                    }
                  }}
                  className="flex-1 px-2.5 py-2.5 bg-transparent text-xs font-medium text-[var(--text-primary)] outline-none"
                  placeholder="Enter file name"
                  autoFocus
                />
                <span className="px-3 py-2.5 bg-[var(--surface-subtle)] border-l border-[var(--border-hairline)] text-xs font-mono text-[var(--text-secondary)]">
                  .pdf
                </span>
              </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Pages</div>
                <div className="text-sm font-mono font-bold text-[var(--text-primary)] mt-0.5">
                  {totalPreviewPages}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Final Size</div>
                <div className="text-sm font-mono font-bold text-[var(--text-primary)] mt-0.5">
                  {exportedBytes ? formatBytes(exportedBytes.byteLength) : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {editCount > 0
                  ? `${editCount} edit${editCount === 1 ? '' : 's'} baked cleanly, 100% local`
                  : 'Ready to download, 100% local'}
              </span>
            </div>

            {/* Alternative Export Formats */}
            <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Or Export As
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal('compress')}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Compress</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('pdfToImages')}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-pink-500" />
                  <span>Images</span>
                </button>
              </div>
            </div>
          </div>

          {/* Primary Download CTA */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isBuilding || !exportedBytes}
            className="btn-cap w-full flex items-center justify-center gap-2 py-3 px-4 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-md transition-all disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isBuilding ? 'Preparing PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>
    </StudioModal>
  );
};
