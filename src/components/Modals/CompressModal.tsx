import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { compressPDFDocument } from '../../core/pdfEngine';
import { X, Zap, Download, CheckCircle2, FileCheck, ArrowRight } from 'lucide-react';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';

export const CompressModal: React.FC = () => {
  const { setActiveModal, documentBytes, fileName, loadDocument } = usePDFStore();
  const [level, setLevel] = useState<'low' | 'medium' | 'extreme'>('medium');

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [setActiveModal]);
  const [isCompressing, setIsCompressing] = useState(false);
  const [result, setResult] = useState<{
    compressedBytes: Uint8Array;
    originalSize: number;
    newSize: number;
    savedPercentage: number;
  } | null>(null);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const handleCompress = async () => {
    if (!documentBytes) return;
    setIsCompressing(true);
    try {
      // Simulate minor delay for UI polish
      await new Promise(r => setTimeout(r, 400));
      const res = await compressPDFDocument(documentBytes, { level });
      setResult(res);
      setIsCompressing(false);
    } catch (err) {
      console.error('Compression failed:', err);
      alert('Failed to compress PDF.');
      setIsCompressing(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const blob = new Blob([result.compressedBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const baseName = fileName.replace(/\.pdf$/i, '');
    link.href = url;
    link.download = `${baseName}-compressed.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setActiveModal(null);
  };

  const handleLoadIntoWorkspace = async () => {
    if (!result) return;
    const baseName = fileName.replace(/\.pdf$/i, '');
    await loadDocument(result.compressedBytes, `${baseName}-compressed.pdf`);
    setActiveModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#150f23]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compress-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col transition-colors"
      >
        {/* Header */}
        <div className="h-14 px-5 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-canvas)] backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center font-bold border border-[#6a5fc1]/25">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h2 id="compress-modal-title" className="font-display text-sm font-bold text-[var(--text-primary)]">
                Compress PDF Document
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                100% Client-Side stream optimization and object reduction
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {!documentBytes ? (
            <div className="py-2">
              <ModalDocumentDropzone
                title="Upload PDF to Compress"
                subtitle="Reduce PDF file size locally with lossless and extreme compression presets"
              />
            </div>
          ) : !result ? (
            <>
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Select Compression Preset
              </div>

              <div className="space-y-2.5">
                {/* Recommended / Medium */}
                <div
                  onClick={() => setLevel('medium')}
                  className={`p-3.5 rounded-[10px] border cursor-pointer transition-all ${
                    level === 'medium'
                      ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 ring-2 ring-[#6a5fc1]/30'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-canvas)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Recommended (Balanced)
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-[#422082] text-white rounded-[4px]">
                        Popular
                      </span>
                    </div>
                    <span className="text-xs font-mono text-emerald-600 dark:text-[#c2ef4e] font-semibold">
                      ~30% to 50% smaller
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Compresses object streams while preserving high-resolution text and imagery.
                  </p>
                </div>

                {/* Extreme Compression */}
                <div
                  onClick={() => setLevel('extreme')}
                  className={`p-3.5 rounded-[10px] border cursor-pointer transition-all ${
                    level === 'extreme'
                      ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 ring-2 ring-[#6a5fc1]/30'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-canvas)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Extreme Compression
                    </span>
                    <span className="text-xs font-mono text-emerald-600 dark:text-[#c2ef4e] font-semibold">
                      Max Reduction
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Strips unused fonts, redundant metadata, and compacts xref tables.
                  </p>
                </div>

                {/* Low Compression */}
                <div
                  onClick={() => setLevel('low')}
                  className={`p-3.5 rounded-[10px] border cursor-pointer transition-all ${
                    level === 'low'
                      ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 ring-2 ring-[#6a5fc1]/30'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-canvas)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Low Compression (Print Quality)
                    </span>
                    <span className="text-xs font-mono text-[var(--text-muted)] font-semibold">
                      ~10% smaller
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Retains full commercial print quality with light byte optimization.
                  </p>
                </div>
              </div>

              {/* Current File Size Badge */}
              <div className="p-3 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] flex items-center justify-between text-xs">
                <span className="text-[var(--text-muted)]">Current File Size</span>
                <span className="font-mono font-bold text-[var(--text-primary)]">
                  {formatBytes(documentBytes?.byteLength || 0)}
                </span>
              </div>
            </>
          ) : (
            /* Results Screen */
            <div className="space-y-4 py-2 text-center animate-fade-in">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-[#c2ef4e] flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div>
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  PDF Compressed Successfully!
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Optimized 100% locally with zero data leakage
                </p>
              </div>

              {/* Comparison Box */}
              <div className="p-4 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] flex items-center justify-around">
                <div className="flex flex-col">
                  <span className="text-[11px] text-[var(--text-muted)]">Original</span>
                  <span className="font-mono text-sm font-semibold text-[var(--text-secondary)] line-through">
                    {formatBytes(result.originalSize)}
                  </span>
                </div>

                <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />

                <div className="flex flex-col">
                  <span className="text-[11px] text-[var(--text-muted)]">Compressed</span>
                  <span className="font-mono text-base font-bold text-emerald-600 dark:text-[#c2ef4e]">
                    {formatBytes(result.newSize)}
                  </span>
                </div>

                <div className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-[#c2ef4e] rounded-[6px] text-xs font-bold">
                  -{result.savedPercentage}%
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="h-14 px-5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between">
          <button
            onClick={() => setActiveModal(null)}
            className="px-3.5 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {result ? 'Close' : 'Cancel'}
          </button>

          {!result ? (
            <button
              onClick={handleCompress}
              disabled={isCompressing}
              className="btn-cap flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-sm transition-all disabled:opacity-50 cursor-pointer"
            >
              {isCompressing ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Compressing...</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-[#c2ef4e] dark:text-[#422082]" />
                  <span>Compress Now</span>
                </>
              )}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={handleLoadIntoWorkspace}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
                title="Edit the compressed PDF in PaperPDF"
              >
                <FileCheck className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
                <span>Open in Editor</span>
              </button>
              <button
                onClick={handleDownload}
                className="btn-cap flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-sm transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
