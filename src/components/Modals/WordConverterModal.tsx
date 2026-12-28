import React, { useState, useRef, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { convertPdfToDocx, convertDocxToPdf, type PdfToDocxOptions, type DocxToPdfOptions } from '../../core/wordEngine';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';
import { 
  X, 
  FileText, 
  FileCode, 
  Download, 
  UploadCloud, 
  Sparkles, 
  Loader2, 
  CheckCircle2, 
  AlertTriangle
} from 'lucide-react';

export const WordConverterModal: React.FC = () => {
  const { 
    activeModal, 
    setActiveModal, 
    pdfDocProxy, 
    fileName, 
    loadDocument 
  } = usePDFStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Tab: 'pdf-to-word' or 'word-to-pdf'
  const [tab, setTab] = useState<'pdf-to-word' | 'word-to-pdf'>('pdf-to-word');

  // PDF to Word options
  const [includeFormatting, setIncludeFormatting] = useState(true);
  const [preservePageBreaks, setPreservePageBreaks] = useState(true);

  // Word to PDF options
  const [docxFile, setDocxFile] = useState<File | null>(null);
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [fontSize, setFontSize] = useState<number>(11);

  // Status
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'wordConverter') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'wordConverter') return null;

  const handlePdfToWord = async () => {
    if (!pdfDocProxy) {
      setErrorMessage('No PDF loaded to convert.');
      return;
    }

    setIsProcessing(true);
    setStatusMessage('Extracting document typography, headings, and paragraphs...');
    setErrorMessage(null);

    try {
      const options: PdfToDocxOptions = {
        includeFormatting,
        pageBreaks: preservePageBreaks,
      };

      const docxBlob = await convertPdfToDocx(pdfDocProxy, options);
      const outputName = fileName 
        ? fileName.replace(/\.pdf$/i, '.docx') 
        : 'converted_document.docx';

      const url = URL.createObjectURL(docxBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = outputName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatusMessage('Word document (.docx) generated and downloaded successfully!');
    } catch (err: any) {
      console.error('PDF to Word conversion failed:', err);
      setErrorMessage(err?.message || 'Failed to convert PDF to Word.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDocxFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && (file.name.endsWith('.docx') || file.type.includes('wordprocessingml'))) {
      setDocxFile(file);
      setErrorMessage(null);
    } else if (file) {
      setErrorMessage('Please select a valid Microsoft Word (.docx) file.');
    }
  };

  const handleWordToPdf = async (action: 'open' | 'download') => {
    if (!docxFile) {
      setErrorMessage('Please upload a Word (.docx) document first.');
      return;
    }

    setIsProcessing(true);
    setStatusMessage('Parsing Word document layout & building vector PDF...');
    setErrorMessage(null);

    try {
      const options: DocxToPdfOptions = {
        pageSize,
        margin: 54, // 0.75 in
        fontSize,
      };

      const pdfBytes = await convertDocxToPdf(docxFile, options);
      const outputName = docxFile.name.replace(/\.docx$/i, '.pdf');

      if (action === 'download') {
        const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = outputName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setStatusMessage('PDF generated and downloaded successfully!');
      } else {
        await loadDocument(pdfBytes, outputName);
        setActiveModal(null);
      }
    } catch (err: any) {
      console.error('Word to PDF conversion failed:', err);
      setErrorMessage(err?.message || 'Failed to convert Word file to PDF.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#150f23]/75 backdrop-blur-sm animate-fade-in select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="word-converter-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl max-w-xl w-full flex flex-col max-h-[90vh] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center">
              <FileCode className="w-4 h-4" />
            </div>
            <div>
              <h3 id="word-converter-modal-title" className="font-display text-base font-bold tracking-tight">Word (.docx) Converter Studio</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Seamless two-way PDF ↔ Microsoft Word document conversion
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

        {/* Tab Navigation */}
        <div className="flex border-b border-[var(--border-hairline)] px-6 bg-[var(--surface-canvas)]">
          <button
            type="button"
            onClick={() => { setTab('pdf-to-word'); setErrorMessage(null); setStatusMessage(null); }}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all cursor-pointer ${
              tab === 'pdf-to-word'
                ? 'border-[#6a5fc1] text-[#422082] dark:border-[#c2ef4e] dark:text-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF to Word (.docx)</span>
          </button>

          <button
            type="button"
            onClick={() => { setTab('word-to-pdf'); setErrorMessage(null); setStatusMessage(null); }}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all cursor-pointer ${
              tab === 'word-to-pdf'
                ? 'border-[#6a5fc1] text-[#422082] dark:border-[#c2ef4e] dark:text-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>Word (.docx) to PDF</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {tab === 'pdf-to-word' && (
            <div className="space-y-4 animate-fade-in">
              {!pdfDocProxy ? (
                <ModalDocumentDropzone
                  title="Select a PDF to convert to Microsoft Word (.docx)"
                  subtitle="Upload any PDF to extract styled paragraphs, headings, and formatting directly into an editable Word document."
                />
              ) : (
                <>
                  <div className="p-4 rounded-[10px] bg-[#6a5fc1]/10 border border-[#6a5fc1]/30 space-y-1 text-xs text-[var(--text-primary)]">
                    <div className="font-bold flex items-center gap-1.5 text-[#422082] dark:text-[#c2ef4e]">
                      <Sparkles className="w-4 h-4" />
                      <span>Smart Layout & Heading Recognition</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Extracts document lines into structured Word paragraphs, titles, headings, and bold/italic runs formatted for Microsoft Word and Google Docs.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Export Preferences
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={includeFormatting}
                        onChange={(e) => setIncludeFormatting(e.target.checked)}
                        className="rounded border-[var(--border-strong)] accent-[#6a5fc1]"
                      />
                      <span>Preserve typography, bold/italic weights, and font sizing</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={preservePageBreaks}
                        onChange={(e) => setPreservePageBreaks(e.target.checked)}
                        className="rounded border-[var(--border-strong)] accent-[#6a5fc1]"
                      />
                      <span>Insert page breaks matching original PDF page boundaries</span>
                    </label>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'word-to-pdf' && (
            <div className="space-y-4 animate-fade-in">
              {/* File Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] dark:hover:border-[#c2ef4e] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] rounded-[10px] p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors group"
              >
                <UploadCloud className="w-8 h-8 text-[var(--text-muted)] group-hover:text-[#6a5fc1] dark:group-hover:text-[#c2ef4e] transition-colors mb-2" />
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  {docxFile ? docxFile.name : 'Select or drop a Microsoft Word (.docx) file'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  100% processed locally in-memory
                </p>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleDocxFileSelected}
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                />
              </div>

              {/* Layout Config */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)]">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Target Page Size
                  </label>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as any)}
                    className="w-full text-xs font-medium px-2.5 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5]"
                  >
                    <option value="a4">Standard A4</option>
                    <option value="letter">US Letter</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Body Font Size
                  </label>
                  <select
                    value={fontSize}
                    onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                    className="w-full text-xs font-medium px-2.5 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5]"
                  >
                    <option value="10">10 pt (Compact)</option>
                    <option value="11">11 pt (Standard)</option>
                    <option value="12">12 pt (Large)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Feedback Messages */}
          {errorMessage && (
            <div className="p-3 rounded-[8px] bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-[#c2ef4e] text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            Native .docx & PDF Engine
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="px-4 py-2 text-xs font-semibold rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Close
            </button>

            {tab === 'pdf-to-word' && (
              <button
                type="button"
                onClick={handlePdfToWord}
                disabled={isProcessing}
                className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-40 cursor-pointer"
              >
                {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>Convert & Download .docx</span>
              </button>
            )}

            {tab === 'word-to-pdf' && (
              <>
                <button
                  type="button"
                  onClick={() => handleWordToPdf('download')}
                  disabled={isProcessing || !docxFile}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] rounded-[8px] text-xs font-bold transition-all disabled:opacity-40 cursor-pointer"
                >
                  <span>Direct Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleWordToPdf('open')}
                  disabled={isProcessing || !docxFile}
                  className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-40 cursor-pointer"
                >
                  {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#c2ef4e] dark:text-[#422082]" />}
                  <span>Convert & Open in Editor</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
