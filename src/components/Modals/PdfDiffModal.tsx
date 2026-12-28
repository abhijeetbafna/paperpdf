import React, { useState, useEffect, useRef } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import * as pdfjsLib from 'pdfjs-dist';
import { comparePdfPages } from '../../core/diffEngine';
import type { DiffResult } from '../../core/diffEngine';
import { 
  X, 
  GitCompare, 
  Upload, 
  Layers, 
  Columns, 
  SplitSquareVertical, 
  FileText, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

export const PdfDiffModal: React.FC = () => {
  const { activeModal, setActiveModal, documentBytes, fileName } = usePDFStore();

  const [docABytes, setDocABytes] = useState<Uint8Array | null>(null);
  const [docBBytes, setDocBBytes] = useState<Uint8Array | null>(null);
  const [docAName, setDocAName] = useState<string>('Document A');
  const [docBName, setDocBName] = useState<string>('Document B');

  const [pdfDocA, setPdfDocA] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pdfDocB, setPdfDocB] = useState<pdfjsLib.PDFDocumentProxy | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [maxPages, setMaxPages] = useState(1);

  const [viewMode, setViewMode] = useState<'slider' | 'side-by-side' | 'heatmap' | 'redline'>('slider');
  const [sliderPosition, setSliderPosition] = useState(50); // percentage 0 - 100
  const [isComparing, setIsComparing] = useState(false);
  const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sliderContainerRef = useRef<HTMLDivElement>(null);
  const isDraggingSlider = useRef(false);

  // Initialize Doc A with active document if available
  useEffect(() => {
    if (activeModal === 'pdfDiff' && documentBytes) {
      setDocABytes(documentBytes.slice());
      setDocAName(fileName || 'Original Document.pdf');
    }
  }, [activeModal, documentBytes, fileName]);

  // Load PDF.js proxies
  useEffect(() => {
    let isMounted = true;

    async function loadDocs() {
      if (!docABytes) {
        setPdfDocA(null);
        return;
      }

      try {
        setErrorMessage(null);
        const loadingTaskA = pdfjsLib.getDocument({ data: docABytes.slice() });
        const docA = await loadingTaskA.promise;
        if (!isMounted) return;
        setPdfDocA(docA);

        if (docBBytes) {
          const loadingTaskB = pdfjsLib.getDocument({ data: docBBytes.slice() });
          const docB = await loadingTaskB.promise;
          if (!isMounted) return;
          setPdfDocB(docB);
          const pages = Math.min(docA.numPages, docB.numPages);
          setMaxPages(pages > 0 ? pages : 1);
          setCurrentPage(prev => Math.max(1, Math.min(prev, pages > 0 ? pages : 1)));
        } else {
          setPdfDocB(null);
          setMaxPages(docA.numPages || 1);
          setCurrentPage(1);
        }
      } catch (err: any) {
        console.error('Error loading PDF documents for diff:', err);
        if (isMounted) setErrorMessage(err?.message || 'Failed to load PDF documents for comparison.');
      }
    }

    loadDocs();

    return () => {
      isMounted = false;
    };
  }, [docABytes, docBBytes]);

  // Run diff when pages or documents change
  useEffect(() => {
    let isMounted = true;

    async function runDiff() {
      if (!pdfDocA || !pdfDocB) {
        setDiffResult(null);
        return;
      }

      setIsComparing(true);
      setErrorMessage(null);
      try {
        const safePage = Math.max(1, Math.min(currentPage, Math.min(pdfDocA.numPages, pdfDocB.numPages)));
        const result = await comparePdfPages(pdfDocA, safePage, pdfDocB, safePage);
        if (isMounted) {
          setDiffResult(result);
        }
      } catch (err: any) {
        console.error('Diff computation error:', err);
        if (isMounted) setErrorMessage(err?.message || 'Error computing visual diff.');
      } finally {
        if (isMounted) setIsComparing(false);
      }
    }

    runDiff();

    return () => {
      isMounted = false;
    };
  }, [pdfDocA, pdfDocB, currentPage]);

  useEffect(() => {
    if (activeModal !== 'pdfDiff') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'pdfDiff') return null;

  const handleUploadA = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result instanceof ArrayBuffer) {
          setDocABytes(new Uint8Array(event.target.result));
          setDocAName(file.name);
          setCurrentPage(1);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const handleUploadB = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result instanceof ArrayBuffer) {
          setDocBBytes(new Uint8Array(event.target.result));
          setDocBName(file.name);
          setCurrentPage(1);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  };

  // Slider Dragging Handlers
  const handleSliderMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingSlider.current = true;
    updateSliderFromPointer(e.clientX);
  };

  const handleSliderMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingSlider.current) return;
    updateSliderFromPointer(e.clientX);
  };

  const handleSliderMouseUp = () => {
    isDraggingSlider.current = false;
  };

  const updateSliderFromPointer = (clientX: number) => {
    if (!sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPosition(Math.round(percentage));
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#150f23]/75 backdrop-blur-sm p-4 overflow-y-auto select-none animate-fade-in"
      onMouseMove={handleSliderMouseMove}
      onMouseUp={handleSliderMouseUp}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-diff-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-popover text-[var(--text-primary)]"
      >
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center font-bold">
              <GitCompare className="w-5 h-5" />
            </div>
            <div>
              <h2 id="pdf-diff-modal-title" className="font-display text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <span>Visual PDF Diff & Legal Redline Studio</span>
                <span className="text-[10px] font-mono-code font-bold tracking-wider uppercase px-2 py-0.5 rounded-[4px] bg-[#422082] text-[#c2ef4e]">
                  Client-Side Wasm
                </span>
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Compare two versions of contracts or drawings pixel-by-pixel with split-screen slider and text diffs.
              </p>
            </div>
          </div>

          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar: Document Selectors & Comparison Modes */}
        <div className="px-6 py-3 bg-[var(--surface-canvas)] border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Document Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Doc A */}
            {docABytes ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-[8px] text-xs shadow-sm">
                <span className="w-2 h-2 rounded-full bg-[#fa7faa] shrink-0" />
                <span className="font-semibold text-[var(--text-muted)]">A (Original):</span>
                <span className="font-medium text-[var(--text-primary)] max-w-[130px] truncate" title={docAName}>{docAName}</span>
                <label className="cursor-pointer text-[10px] font-bold text-[#6a5fc1] dark:text-[#c2ef4e] hover:underline ml-1">
                  Change
                  <input type="file" accept=".pdf" onChange={handleUploadA} className="hidden" />
                </label>
              </div>
            ) : (
              <label className="btn-cap flex items-center gap-1.5 px-3 py-1 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase cursor-pointer transition-colors shadow-sm">
                <Upload className="w-3.5 h-3.5" />
                <span>Select Original PDF (A)</span>
                <input type="file" accept=".pdf" onChange={handleUploadA} className="hidden" />
              </label>
            )}

            <span className="text-[var(--text-muted)] text-xs font-bold">vs</span>

            {/* Doc B */}
            {docBBytes ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-[8px] text-xs shadow-sm">
                <span className="w-2 h-2 rounded-full bg-[#c2ef4e] shrink-0" />
                <span className="font-semibold text-[var(--text-muted)]">B (Revision):</span>
                <span className="font-medium text-[var(--text-primary)] max-w-[130px] truncate" title={docBName}>{docBName}</span>
                <label className="cursor-pointer text-[10px] font-bold text-[#6a5fc1] dark:text-[#c2ef4e] hover:underline ml-1">
                  Change
                  <input type="file" accept=".pdf" onChange={handleUploadB} className="hidden" />
                </label>
              </div>
            ) : (
              <label className="btn-cap flex items-center gap-1.5 px-3 py-1 bg-[#422082] hover:bg-[#6a5fc1] text-white rounded-[8px] text-xs uppercase cursor-pointer transition-colors shadow-sm">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Document B (.pdf)</span>
                <input type="file" accept=".pdf" onChange={handleUploadB} className="hidden" />
              </label>
            )}
          </div>

          {/* View Modes */}
          {docABytes && docBBytes && (
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-[var(--surface-elevated)] border border-[var(--border-hairline)] p-0.5 rounded-[8px] text-xs font-medium">
                <button
                  onClick={() => setViewMode('slider')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] transition-all cursor-pointer ${
                    viewMode === 'slider' 
                      ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white font-bold shadow-sm' 
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <SplitSquareVertical className="w-3.5 h-3.5" />
                  <span>Split Swipe</span>
                </button>

                <button
                  onClick={() => setViewMode('side-by-side')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] transition-all cursor-pointer ${
                    viewMode === 'side-by-side' 
                      ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white font-bold shadow-sm' 
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>Side by Side</span>
                </button>

                <button
                  onClick={() => setViewMode('heatmap')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] transition-all cursor-pointer ${
                    viewMode === 'heatmap' 
                      ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white font-bold shadow-sm' 
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Visual Heatmap</span>
                </button>

                <button
                  onClick={() => setViewMode('redline')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] transition-all cursor-pointer ${
                    viewMode === 'redline' 
                      ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white font-bold shadow-sm' 
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Text Redline</span>
                </button>
              </div>

              {/* Page Navigator */}
              {maxPages > 1 && (
                <div className="flex items-center gap-1 bg-[var(--surface-panel)] border border-[var(--border-hairline)] px-2 py-1 rounded-[8px] text-xs shadow-sm">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono font-medium">Page {currentPage} of {maxPages}</span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(maxPages, p + 1))}
                    disabled={currentPage >= maxPages}
                    className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Main Content Area */}
        <div className="flex-1 p-6 overflow-y-auto min-h-[420px] bg-[var(--surface-canvas)] flex flex-col items-center justify-center">
          {!docABytes ? (
            <div className="text-center max-w-md p-8 border-2 border-dashed border-[var(--border-strong)] rounded-[12px] bg-[var(--surface-panel)] shadow-sm">
              <div className="w-14 h-14 rounded-[12px] bg-[#fa7faa]/15 text-[#fa7faa] flex items-center justify-center mx-auto mb-4">
                <FileText className="w-7 h-7" />
              </div>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)] mb-1">Upload Original PDF (Draft A)</h3>
              <p className="text-xs text-[var(--text-muted)] mb-5 leading-relaxed">
                Select your original baseline PDF to begin comparing revisions, text redlines, and pixel shifts.
              </p>
              <label className="btn-cap inline-flex items-center gap-2 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase cursor-pointer transition-all">
                <Upload className="w-4 h-4" />
                <span>Select Original Document A</span>
                <input type="file" accept=".pdf" onChange={handleUploadA} className="hidden" />
              </label>
            </div>
          ) : !docBBytes ? (
            <div className="text-center max-w-md p-8 border-2 border-dashed border-[var(--border-strong)] rounded-[12px] bg-[var(--surface-panel)] shadow-sm">
              <div className="w-14 h-14 rounded-[12px] bg-[#6a5fc1]/15 text-[#6a5fc1] dark:text-[#c2ef4e] flex items-center justify-center mx-auto mb-4">
                <GitCompare className="w-7 h-7" />
              </div>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)] mb-1">Upload Revised Document (Draft B)</h3>
              <p className="text-xs text-[var(--text-muted)] mb-5 leading-relaxed">
                Select a revised version to run pixel-by-pixel differential overlay, visual split-screen comparison, and text redline analysis against <strong className="text-[var(--text-primary)]">{docAName}</strong>.
              </p>
              <label className="btn-cap inline-flex items-center gap-2 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase cursor-pointer transition-all">
                <Upload className="w-4 h-4" />
                <span>Select Revised Document B (.pdf)</span>
                <input type="file" accept=".pdf" onChange={handleUploadB} className="hidden" />
              </label>
            </div>
          ) : isComparing ? (
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-3 border-[#6a5fc1] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium text-[var(--text-secondary)]">Rendering pages and computing difference matrix...</p>
            </div>
          ) : errorMessage ? (
            <div className="text-center max-w-md p-6 bg-rose-500/10 border border-rose-500/30 rounded-[12px]">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
              <h4 className="text-sm font-bold text-rose-600 dark:text-rose-300 mb-1">Comparison Failed</h4>
              <p className="text-xs text-rose-600 dark:text-rose-400 mb-4">{errorMessage}</p>
              <button
                onClick={() => setCurrentPage(1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white rounded-[8px] text-xs font-semibold hover:bg-rose-500 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Comparison</span>
              </button>
            </div>
          ) : diffResult ? (
            <div className="w-full flex flex-col items-center gap-4">
              {/* Diff Statistics Banner */}
              <div className="w-full max-w-4xl bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[10px] p-3 flex items-center justify-between shadow-sm text-xs">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-emerald-600 dark:text-[#c2ef4e] font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>+{diffResult.addedCount} Added Words</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-rose-600 dark:text-[#fa7faa] font-semibold">
                    <AlertCircle className="w-4 h-4" />
                    <span>-{diffResult.removedCount} Removed Words</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-muted)] font-medium">Similarity Match:</span>
                  <span className={`px-2 py-0.5 rounded-[4px] font-bold font-mono text-xs ${
                    diffResult.similarityScore > 90 
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#c2ef4e]'
                      : diffResult.similarityScore > 70
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-[#fa7faa]'
                  }`}>
                    {diffResult.similarityScore}%
                  </span>
                </div>
              </div>

              {/* View Mode 1: Split Slider */}
              {viewMode === 'slider' && (
                <div className="flex flex-col items-center gap-3 w-full max-w-3xl">
                  <div 
                    ref={sliderContainerRef}
                    onMouseDown={handleSliderMouseDown}
                    className="relative w-full bg-white rounded-[10px] shadow-lg border border-[var(--border-hairline)] overflow-hidden select-none flex items-center justify-center cursor-ew-resize min-h-[360px]"
                  >
                    {/* Layer B (Revision) */}
                    <img 
                      src={diffResult.canvasBUrl} 
                      alt="Revision B" 
                      className="w-full h-auto max-h-[62vh] object-contain block pointer-events-none" 
                    />

                    {/* Layer A (Original) with Polygon Clip Path */}
                    <div 
                      className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none"
                      style={{
                        clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)`
                      }}
                    >
                      <img 
                        src={diffResult.canvasAUrl} 
                        alt="Original A" 
                        className="w-full h-auto max-h-[62vh] object-contain block pointer-events-none" 
                      />
                    </div>

                    {/* Vertical Divider Line */}
                    <div 
                      className="absolute top-0 bottom-0 w-0.5 bg-[#6a5fc1] pointer-events-none shadow-md"
                      style={{ left: `${sliderPosition}%` }}
                    >
                      <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#150f23] text-[#c2ef4e] flex items-center justify-center shadow-xl border-2 border-white text-xs font-bold pointer-events-auto cursor-ew-resize">
                        ↔
                      </div>
                    </div>

                    {/* Badges */}
                    <div className="absolute top-3 left-3 bg-[#150f23]/90 text-[#fa7faa] text-[10px] font-bold px-2 py-0.5 rounded-[4px] border border-[#362d59] shadow pointer-events-none">
                      Original (A)
                    </div>
                    <div className="absolute top-3 right-3 bg-[#150f23]/90 text-[#c2ef4e] text-[10px] font-bold px-2 py-0.5 rounded-[4px] border border-[#362d59] shadow pointer-events-none">
                      Revision (B)
                    </div>
                  </div>

                  {/* Range Slider Track */}
                  <div className="w-full flex items-center gap-3 px-2 bg-[var(--surface-panel)] p-2.5 rounded-[10px] border border-[var(--border-hairline)] shadow-sm">
                    <span className="text-[11px] font-bold text-rose-600 dark:text-[#fa7faa] shrink-0">Original (A)</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={sliderPosition}
                      onChange={(e) => setSliderPosition(Number(e.target.value))}
                      className="flex-1 accent-[#6a5fc1] dark:accent-[#c2ef4e] cursor-pointer h-2 bg-[var(--surface-elevated)] rounded-lg"
                    />
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-[#c2ef4e] shrink-0">Revision (B)</span>
                  </div>
                </div>
              )}

              {/* View Mode 2: Side-by-Side */}
              {viewMode === 'side-by-side' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-5xl">
                  <div className="bg-[var(--surface-panel)] rounded-[10px] shadow-md border border-[var(--border-hairline)] overflow-hidden p-3 flex flex-col items-center">
                    <div className="text-xs font-bold text-rose-600 dark:text-[#fa7faa] mb-2 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#fa7faa]" />
                      Original (A) — {docAName}
                    </div>
                    <img src={diffResult.canvasAUrl} alt="Original A" className="w-full h-auto max-h-[58vh] object-contain rounded border border-[var(--border-hairline)] shadow-sm" />
                  </div>

                  <div className="bg-[var(--surface-panel)] rounded-[10px] shadow-md border border-[var(--border-hairline)] overflow-hidden p-3 flex flex-col items-center">
                    <div className="text-xs font-bold text-emerald-600 dark:text-[#c2ef4e] mb-2 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#c2ef4e]" />
                      Revision (B) — {docBName}
                    </div>
                    <img src={diffResult.canvasBUrl} alt="Revision B" className="w-full h-auto max-h-[58vh] object-contain rounded border border-[var(--border-hairline)] shadow-sm" />
                  </div>
                </div>
              )}

              {/* View Mode 3: Visual Heatmap Overlay */}
              {viewMode === 'heatmap' && (
                <div className="max-w-2xl w-full bg-[var(--surface-panel)] rounded-[10px] shadow-lg border border-[var(--border-hairline)] p-3 flex flex-col items-center">
                  <div className="flex items-center justify-between w-full mb-3 text-xs">
                    <span className="font-bold text-[var(--text-primary)]">Pixel Difference Map:</span>
                    <div className="flex items-center gap-3 text-[11px] font-medium">
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-[#c2ef4e]"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Added in B</span>
                      <span className="flex items-center gap-1 text-rose-600 dark:text-[#fa7faa]"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Missing from B</span>
                      <span className="flex items-center gap-1 text-[var(--text-muted)]"><span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)] inline-block" /> Identical</span>
                    </div>
                  </div>
                  <img src={diffResult.canvasDiffUrl} alt="Diff Overlay" className="w-full h-auto max-h-[60vh] object-contain rounded border border-[var(--border-hairline)]" />
                </div>
              )}

              {/* View Mode 4: Text Redline */}
              {viewMode === 'redline' && (
                <div className="w-full max-w-4xl bg-[var(--surface-panel)] rounded-[10px] shadow-lg border border-[var(--border-hairline)] p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                    <h4 className="text-xs font-bold text-[var(--text-primary)]">Legal Text Change Stream:</h4>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="text-emerald-700 dark:text-[#c2ef4e] font-bold bg-emerald-500/10 px-2 py-0.5 rounded-[4px] border border-emerald-500/30">+ Inserted</span>
                      <span className="text-rose-700 dark:text-[#fa7faa] font-bold bg-rose-500/10 px-2 py-0.5 rounded-[4px] border border-rose-500/30">- Deleted</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] text-xs sm:text-sm leading-relaxed font-serif max-h-[48vh] overflow-y-auto select-text">
                    {diffResult.wordDiffs.map((chunk, idx) => {
                      if (chunk.type === 'added') {
                        return (
                          <span 
                            key={idx} 
                            className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 underline decoration-emerald-500 font-medium px-0.5 mx-0.5 rounded"
                          >
                            {chunk.text}{' '}
                          </span>
                        );
                      }
                      if (chunk.type === 'removed') {
                        return (
                          <span 
                            key={idx} 
                            className="bg-red-100 dark:bg-red-950/80 text-red-800 dark:text-red-200 line-through decoration-red-500 opacity-80 px-0.5 mx-0.5 rounded"
                          >
                            {chunk.text}{' '}
                          </span>
                        );
                      }
                      return <span key={idx}>{chunk.text} </span>;
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
