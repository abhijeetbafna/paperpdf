import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { 
  runOcrOnPdfPages, 
  injectSearchableOcrTextLayer, 
  convertOcrResultsToEditableTextItems, 
  SUPPORTED_OCR_LANGUAGES,
  type PageOcrResult,
  type OcrProgressEvent 
} from '../../core/ocrEngine';
import { 
  X, 
  ScanText, 
  Sparkles, 
  Download, 
  Copy, 
  Check, 
  Loader2, 
  FileText, 
  Languages, 
  Edit3, 
  Search, 
  CheckCircle2, 
  AlertTriangle 
} from 'lucide-react';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';

export const OcrModal: React.FC = () => {
  const { 
    activeModal, 
    setActiveModal, 
    pdfDocProxy, 
    documentBytes, 
    pageDimensions, 
    currentPage, 
    fileName,
    loadDocument
  } = usePDFStore();

  const [language, setLanguage] = useState<string>('eng');
  const [pageScope, setPageScope] = useState<'all' | 'current' | 'custom'>('all');
  const [customRange, setCustomRange] = useState<string>('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressEvent, setProgressEvent] = useState<OcrProgressEvent | null>(null);
  const [ocrResults, setOcrResults] = useState<PageOcrResult[]>([]);
  const [copied, setCopied] = useState(false);
  const [successStatus, setSuccessStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'ocr') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'ocr') return null;

  const totalPages = pageDimensions.length || (pdfDocProxy?.numPages ?? 1);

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

  const handleStartOcr = async () => {
    if (!pdfDocProxy) return;

    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessStatus(null);
    setOcrResults([]);

    let targetPages: number[];
    if (pageScope === 'current') {
      targetPages = [currentPage || 1];
    } else if (pageScope === 'custom') {
      targetPages = parsePageRange(customRange, totalPages);
    } else {
      targetPages = Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    try {
      const results = await runOcrOnPdfPages(
        pdfDocProxy,
        targetPages,
        language,
        (evt) => setProgressEvent(evt)
      );

      setOcrResults(results);
      setSuccessStatus(`Successfully recognized ${results.reduce((acc, r) => acc + r.words.length, 0)} words across ${results.length} pages!`);
    } catch (err: any) {
      console.error('OCR processing failed:', err);
      setErrorMessage(err?.message || 'Failed to complete optical character recognition.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMakeSearchableAndDownload = async () => {
    if (!documentBytes || ocrResults.length === 0) return;
    setIsProcessing(true);
    setSuccessStatus('Injecting searchable vector text overlay...');

    try {
      const searchableBytes = await injectSearchableOcrTextLayer(documentBytes, ocrResults);
      const outputName = fileName 
        ? fileName.replace(/\.pdf$/i, '_searchable_ocr.pdf') 
        : 'searchable_ocr_document.pdf';

      const blob = new Blob([searchableBytes as unknown as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = outputName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccessStatus('Searchable PDF downloaded! Try opening it and pressing Ctrl+F.');
    } catch (err: any) {
      console.error('Searchable PDF generation failed:', err);
      setErrorMessage('Failed to generate searchable PDF.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleScanToEditable = async () => {
    if (!documentBytes || ocrResults.length === 0) return;
    setIsProcessing(true);
    setSuccessStatus('Injecting editable text layers into PaperPDF...');

    try {
      // 1. Inject OCR text layer into PDF document so it retains vector structure
      const searchableBytes = await injectSearchableOcrTextLayer(documentBytes, ocrResults);
      const editableItemsByPage = convertOcrResultsToEditableTextItems(ocrResults);

      // 2. Load into store
      await loadDocument(searchableBytes, fileName || 'ocr_document.pdf');
      
      // 3. Populate extracted text items into pdfStore
      usePDFStore.setState((state) => ({
        extractedTextByPage: {
          ...state.extractedTextByPage,
          ...editableItemsByPage,
        },
        activeTool: 'edit-text',
      }));

      setActiveModal(null);
    } catch (err: any) {
      console.error('Scan to editable failed:', err);
      setErrorMessage('Failed to convert scanned text to editable elements.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopyText = () => {
    const fullText = ocrResults.map((r) => `--- Page ${r.pageNumber} ---\n${r.text}`).join('\n\n');
    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadTxt = () => {
    const fullText = ocrResults.map((r) => `--- Page ${r.pageNumber} ---\n${r.text}`).join('\n\n');
    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = fileName ? fileName.replace(/\.pdf$/i, '') : 'document';
    link.download = `${baseName}_ocr_extracted.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const fullRecognizedText = ocrResults.map((r) => r.text).join('\n\n');
  const avgConfidence = ocrResults.length > 0 
    ? Math.round(ocrResults.reduce((acc, r) => acc + r.confidence, 0) / ocrResults.length) 
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#150f23]/75 backdrop-blur-sm animate-fade-in select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ocr-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl max-w-2xl w-full flex flex-col max-h-[92vh] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center">
              <ScanText className="w-4 h-4" />
            </div>
            <div>
              <h3 id="ocr-modal-title" className="font-display text-base font-bold tracking-tight">Optical Character Recognition (OCR)</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Convert scanned PDFs into searchable, selectable, editable vector text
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
          {!documentBytes ? (
            <div className="py-2">
              <ModalDocumentDropzone
                title="Upload Scanned PDF to OCR"
                subtitle="Extract high-accuracy text, inject searchable layers, or copy raw text"
              />
            </div>
          ) : (
            <>
              {/* Controls Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Language Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2 flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5" />
                <span>Recognition Language</span>
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={isProcessing}
                className="w-full text-xs font-medium px-3 py-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5]"
              >
                {SUPPORTED_OCR_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Page Scope Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Pages to Process
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPageScope('all')}
                  disabled={isProcessing}
                  className={`flex-1 py-2 px-2 text-xs font-semibold rounded-[8px] border transition-all cursor-pointer ${
                    pageScope === 'all'
                      ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e]'
                      : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  All ({totalPages})
                </button>
                <button
                  type="button"
                  onClick={() => setPageScope('current')}
                  disabled={isProcessing}
                  className={`flex-1 py-2 px-2 text-xs font-semibold rounded-[8px] border transition-all cursor-pointer ${
                    pageScope === 'current'
                      ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e]'
                      : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  Page {currentPage || 1}
                </button>
                <button
                  type="button"
                  onClick={() => setPageScope('custom')}
                  disabled={isProcessing}
                  className={`flex-1 py-2 px-2 text-xs font-semibold rounded-[8px] border transition-all cursor-pointer ${
                    pageScope === 'custom'
                      ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e]'
                      : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  Custom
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

          {/* Progress Overlay */}
          {isProcessing && (
            <div className="p-4 rounded-[10px] bg-[#6a5fc1]/10 border border-[#6a5fc1]/30 space-y-2 animate-fade-in">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#422082] dark:text-[#c2ef4e] flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {progressEvent?.status || 'Processing neural OCR...'}
                </span>
                <span className="font-mono font-bold text-[#422082] dark:text-[#c2ef4e]">
                  {progressEvent?.progress || 0}%
                </span>
              </div>
              <div className="w-full bg-[var(--surface-elevated)] h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-[#6a5fc1] dark:bg-[#c2ef4e] h-full transition-all duration-200 rounded-full" 
                  style={{ width: `${progressEvent?.progress || 0}%` }} 
                />
              </div>
            </div>
          )}

          {/* Feedback */}
          {errorMessage && (
            <div className="p-3 rounded-[8px] bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successStatus && (
            <div className="p-3 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-[#c2ef4e] text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successStatus}</span>
            </div>
          )}

          {/* OCR Results Preview Box */}
          {ocrResults.length > 0 && (
            <div className="space-y-3 pt-1 animate-fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Recognized Text Preview ({avgConfidence}% confidence)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-[6px] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy Text'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-[6px] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .txt</span>
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                value={fullRecognizedText}
                rows={6}
                className="w-full text-xs font-mono p-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--text-primary)] resize-none focus:outline-none"
              />

              {/* Action Cards for Output Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div
                  onClick={handleMakeSearchableAndDownload}
                  className="p-3.5 rounded-[10px] border border-[var(--border-hairline)] hover:border-[#6a5fc1] bg-[var(--surface-canvas)] cursor-pointer transition-all hover:scale-[1.01] shadow-sm flex flex-col justify-between group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#422082] dark:text-[#c2ef4e]">
                      <Search className="w-4 h-4" />
                      <span>Make Searchable & Download PDF</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                      Embeds invisible selectable text vectors so you can search (Ctrl+F) and copy text directly with mouse.
                    </p>
                  </div>
                  <div className="pt-2 text-right">
                    <span className="text-xs font-semibold text-[#422082] dark:text-[#c2ef4e] group-hover:underline">
                      Download PDF →
                    </span>
                  </div>
                </div>

                <div
                  onClick={handleScanToEditable}
                  className="p-3.5 rounded-[10px] border border-[#6a5fc1]/40 bg-[#6a5fc1]/10 hover:border-[#6a5fc1] cursor-pointer transition-all hover:scale-[1.01] shadow-sm flex flex-col justify-between group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#422082] dark:text-[#c2ef4e]">
                      <Edit3 className="w-4 h-4" />
                      <span>Scan to Editable PaperPDF Text</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      Instantly converts detected scanned lines into clickable, in-place editable text elements in the editor.
                    </p>
                  </div>
                  <div className="pt-2 text-right">
                    <span className="text-xs font-semibold text-[#422082] dark:text-[#c2ef4e] group-hover:underline">
                      Open in Editor →
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            100% In-Browser Tesseract Neural Engine
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="px-4 py-2 text-xs font-semibold rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Close
            </button>
            {documentBytes && (
              <button
                type="button"
                onClick={handleStartOcr}
                disabled={isProcessing}
                className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-50 cursor-pointer"
              >
                {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#c2ef4e] dark:text-[#422082]" />}
                <span>{ocrResults.length > 0 ? 'Re-Run OCR' : 'Start OCR Recognition'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
