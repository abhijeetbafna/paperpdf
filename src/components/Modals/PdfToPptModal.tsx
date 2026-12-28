import React, { useState } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { convertPdfToPptx } from '../../core/pptEngine';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';
import { 
  X, 
  Presentation, 
  CheckCircle2, 
  FileText, 
  Sparkles,
  Layers
} from 'lucide-react';

export const PdfToPptModal: React.FC = () => {
  const { activeModal, setActiveModal, documentBytes, fileName } = usePDFStore();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedBytes, setSelectedBytes] = useState<Uint8Array | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [totalSlides, setTotalSlides] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  // Initialize with active document if available
  React.useEffect(() => {
    if (activeModal === 'pdfToPpt') {
      setIsFinished(false);
      setProgress(0);
      if (documentBytes) {
        setSelectedBytes(documentBytes);
      }
    }
  }, [activeModal, documentBytes]);

  React.useEffect(() => {
    if (activeModal !== 'pdfToPpt') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'pdfToPpt') return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result instanceof ArrayBuffer) {
          setSelectedBytes(new Uint8Array(event.target.result));
          setIsFinished(false);
          setProgress(0);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const handleConvert = async () => {
    if (!selectedBytes && !documentBytes) return;
    const targetBytes = selectedBytes || documentBytes;
    if (!targetBytes) return;

    setIsConverting(true);
    setProgress(0);
    setIsFinished(false);

    try {
      const baseName = selectedFile ? selectedFile.name : (fileName || 'presentation.pdf');
      const outputName = `${baseName.replace(/\.[^/.]+$/, '')}_slides.pptx`;

      await convertPdfToPptx(targetBytes, outputName, {
        scale: 2.0,
        includeEditableText: true,
        onProgress: (pct, cur, tot) => {
          setProgress(pct);
          setCurrentSlide(cur);
          setTotalSlides(tot);
        }
      });

      setIsFinished(true);
    } catch (err) {
      console.error('Failed to convert PDF to PPT:', err);
      alert('Error converting PDF to PowerPoint. Please try another PDF.');
    } finally {
      setIsConverting(false);
    }
  };

  const activeDocName = selectedFile ? selectedFile.name : (fileName || 'Active Document.pdf');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#150f23]/75 backdrop-blur-sm p-4 overflow-y-auto select-none animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-to-ppt-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl w-full max-w-lg overflow-hidden animate-popover text-[var(--text-primary)]"
      >
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#fa7faa]/20 border border-[#fa7faa]/40 text-[#150f23] dark:text-[#fa7faa] flex items-center justify-center font-bold">
              <Presentation className="w-5 h-5" />
            </div>
            <div>
              <h2 id="pdf-to-ppt-modal-title" className="font-display text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <span>PDF to PowerPoint (.pptx)</span>
                <span className="text-[10px] font-mono-code font-bold tracking-wider uppercase px-2 py-0.5 rounded-[4px] bg-[#422082] text-[#c2ef4e]">
                  16:9 Slides
                </span>
              </h2>
              <p className="text-xs text-[var(--text-muted)]">Convert document pages into crisp PowerPoint presentation slides.</p>
            </div>
          </div>

          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {!documentBytes && !selectedBytes ? (
            <ModalDocumentDropzone
              title="Select a PDF to convert to PowerPoint (.pptx)"
              subtitle="Upload any PDF to render vector slides with high-DPI graphics and editable text notes."
              onFileLoaded={(file, bytes) => {
                setSelectedFile(file);
                setSelectedBytes(bytes);
              }}
            />
          ) : (
            <>
              {/* File Picker / Active Document Card */}
              <div className="p-4 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">Selected Document:</span>
                  <label className="cursor-pointer text-xs font-bold text-[#6a5fc1] dark:text-[#c2ef4e] hover:underline">
                    Upload different file
                    <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>

                <div className="flex items-center gap-3 bg-[var(--surface-panel)] p-3 rounded-[8px] border border-[var(--border-hairline)] shadow-sm">
                  <FileText className="w-6 h-6 text-[#6a5fc1] dark:text-[#c2ef4e] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate" title={activeDocName}>
                      {activeDocName}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">Ready for PowerPoint slide conversion</div>
                  </div>
                </div>
              </div>

              {/* Features Highlights */}
              <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] flex items-start gap-2.5">
              <Layers className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[var(--text-primary)]">High-DPI Visuals</div>
                <div className="text-[10px] text-[var(--text-muted)]">Crystal-clear vector & image rendering on 16:9 slides</div>
              </div>
            </div>

            <div className="p-3 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#fa7faa] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[var(--text-primary)]">Speaker Notes</div>
                <div className="text-[10px] text-[var(--text-muted)]">Embeds extracted text into slide notes for search</div>
              </div>
            </div>
          </div>

          {/* Progress Bar during conversion */}
          {isConverting && (
            <div className="space-y-2 p-3 bg-[#6a5fc1]/10 rounded-[10px] border border-[#6a5fc1]/30">
              <div className="flex justify-between text-xs font-semibold text-[#422082] dark:text-[#c2ef4e]">
                <span>Rendering Slide {currentSlide} of {totalSlides}...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-[var(--surface-elevated)] rounded-full overflow-hidden">
                <div 
                  className="h-full bg-[#6a5fc1] dark:bg-[#c2ef4e] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Success Banner */}
          {isFinished && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-[10px] flex items-center gap-2.5 text-xs text-emerald-700 dark:text-[#c2ef4e] font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>PowerPoint presentation created and downloaded successfully!</span>
            </div>
          )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[var(--surface-canvas)] border-t border-[var(--border-hairline)] flex items-center justify-between">
          <span className="text-[11px] text-[var(--text-muted)] font-medium">100% Client-Side In-Browser Conversion</span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveModal(null)}
              className="px-4 py-2 rounded-[8px] text-xs font-bold border border-[var(--border-strong)] bg-[var(--surface-panel)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              onClick={handleConvert}
              disabled={isConverting || (!selectedBytes && !documentBytes)}
              className="btn-cap flex items-center gap-2 px-5 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {isConverting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Converting...</span>
                </>
              ) : (
                <>
                  <Presentation className="w-4 h-4" />
                  <span>Convert to .pptx</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
