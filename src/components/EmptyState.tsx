import React, { useMemo, useRef, useState } from 'react';
import { usePDFStore, type ActiveModalType } from '../store/pdfStore';
import { useToastStore } from '../store/toastStore';
import {
  UploadSimple as Upload,
  Receipt as Sparkles,
  ShieldCheck,
  Lock,
  Lightning as Zap,
  FilePlus as FileUp,
  FileDoc as FileCode,
  PresentationChart as Presentation,
  GitDiff as GitCompare,
  Table,
  Stack as Layers,
  SpeakerHigh as Volume2,
  QrCode,
  Scan as ScanText,
  Files as Combine,
  ArrowUpRight,
  FileText,
  CheckCircle as CheckCircle2,
} from '@phosphor-icons/react';

type StudioCategory = 'all' | 'convert' | 'intelligence' | 'organize';

interface StudioCard {
  id: string;
  title: string;
  description: string;
  category: Exclude<StudioCategory, 'all'>;
  modal: ActiveModalType;
  badge?: string;
  accent: string;
  icon: React.ReactNode;
}

const STUDIO_CARDS: StudioCard[] = [
  {
    id: 'diff',
    title: 'Visual PDF Diff',
    description: 'Compare 2 drafts side-by-side, with swipe overlay, heatmap & legal redline.',
    category: 'intelligence',
    modal: 'pdfDiff',
    badge: '4 Modes',
    accent: 'text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    icon: <GitCompare className="w-4 h-4" />,
  },
  {
    id: 'table',
    title: 'Smart Table to Excel',
    description: 'Spatial clustering engine extracts PDF tables to .xlsx, .csv, or JSON.',
    category: 'convert',
    modal: 'tableExtractor',
    badge: '.xlsx / .csv',
    accent: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    icon: <Table className="w-4 h-4" />,
  },
  {
    id: 'word',
    title: 'Word Studio',
    description: 'Two-way PDF ↔ Microsoft Word (.docx) conversion preserving structure.',
    category: 'convert',
    modal: 'wordConverter',
    badge: '2-Way',
    accent: 'text-sky-700 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
    icon: <FileCode className="w-4 h-4" />,
  },
  {
    id: 'ppt',
    title: 'PDF to PowerPoint',
    description: 'Export crisp 16:9 presentation slides with extracted speaker notes.',
    category: 'convert',
    modal: 'pdfToPpt',
    badge: '.pptx',
    accent: 'text-orange-700 dark:text-orange-400 bg-orange-500/10 border-orange-500/20',
    icon: <Presentation className="w-4 h-4" />,
  },
  {
    id: 'ocr',
    title: 'In-Browser OCR Studio',
    description: 'Turn scanned PDFs & images into searchable text via WebAssembly Tesseract.',
    category: 'intelligence',
    modal: 'ocr',
    badge: 'WASM',
    accent: 'text-violet-700 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
    icon: <ScanText className="w-4 h-4" />,
  },
  {
    id: 'tts',
    title: 'Natural Voice Reader',
    description: 'Listen to documents aloud with live sentence highlighting & speed control.',
    category: 'intelligence',
    modal: 'ttsReader',
    badge: 'TTS',
    accent: 'text-teal-700 dark:text-teal-400 bg-teal-500/10 border-teal-500/20',
    icon: <Volume2 className="w-4 h-4" />,
  },
  {
    id: 'batch',
    title: 'Batch Surgery Studio',
    description: 'Bulk watermark, rotate, strip metadata, and export multiple PDFs as ZIP.',
    category: 'organize',
    modal: 'batchStudio',
    badge: 'Bulk',
    accent: 'text-[#D94E28] bg-[#D94E28]/10 border-[#D94E28]/20',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    id: 'merge',
    title: 'Merge PDFs',
    description: 'Combine multiple PDF documents in any order with instant preview.',
    category: 'organize',
    modal: 'merge',
    accent: 'text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
    icon: <Combine className="w-4 h-4" />,
  },
  {
    id: 'img2pdf',
    title: 'Images to PDF',
    description: 'Assemble PNG, JPG, and WebP images into a clean, print-ready PDF.',
    category: 'convert',
    modal: 'imagesToPdf',
    accent: 'text-pink-700 dark:text-pink-400 bg-pink-500/10 border-pink-500/20',
    icon: <FileUp className="w-4 h-4" />,
  },
  {
    id: 'barcode',
    title: 'QR & Barcode Studio',
    description: 'Generate vector QR, Code 128, EAN-13, and Aztec codes for documents.',
    category: 'organize',
    modal: 'barcodeGenerator',
    badge: 'Vector',
    accent: 'text-purple-700 dark:text-purple-400 bg-purple-500/10 border-purple-500/20',
    icon: <QrCode className="w-4 h-4" />,
  },
];

const CATEGORY_TABS: { id: StudioCategory; label: string }[] = [
  { id: 'all', label: 'All Studios' },
  { id: 'intelligence', label: 'Compare & Intelligence' },
  { id: 'convert', label: 'Convert & Extract' },
  { id: 'organize', label: 'Organize & Batch' },
];

export const EmptyState: React.FC = () => {
  const { loadDocument, loadSampleDocument, isLoading, loadingMessage, setActiveModal } = usePDFStore();
  const { showToast } = useToastStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeCategory, setActiveCategory] = useState<StudioCategory>('all');

  const processFile = (file?: File) => {
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result instanceof ArrayBuffer) {
          loadDocument(new Uint8Array(event.target.result), file.name);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      showToast('Please select a valid .pdf file to open in the editor.', 'warning');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    processFile(e.dataTransfer.files?.[0]);
  };

  const visibleStudios = useMemo(() => {
    if (activeCategory === 'all') return STUDIO_CARDS;
    return STUDIO_CARDS.filter((s) => s.category === activeCategory);
  }, [activeCategory]);

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--surface-canvas)] bg-grid-pattern-light dark:bg-grid-pattern transition-colors">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-14">
        {/* ---------------------------------------------------------------- */}
        {/* Split Editorial Hero & Tactile Paper Dropzone                    */}
        {/* ---------------------------------------------------------------- */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left: Editorial Typography & CTAs */}
          <div className="lg:col-span-7 space-y-6 text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--surface-panel)] border border-[var(--border-hairline)] shadow-xs text-[11px] font-mono text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Local WebAssembly Engine · Zero Cloud Uploads</span>
            </div>

            <h1 className="font-editorial text-5xl sm:text-6xl tracking-tight text-[var(--text-primary)] leading-[1.03]">
              Edit, compare &amp; master PDFs{' '}
              <span className="italic text-[#D94E28]">
                right on your desk.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Click any text inside a PDF to rewrite it in-place with automatic font matching.
              Extract tables to Excel, redline contract drafts, run OCR, or convert to Word &amp; PowerPoint — 100% privately in your browser.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#D94E28] hover:bg-[#BF411E] text-white text-sm font-semibold shadow-md shadow-[#D94E28]/20 transition-all active:scale-[0.99] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Open PDF Document</span>
              </button>

              <button
                type="button"
                onClick={loadSampleDocument}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] text-sm font-medium shadow-xs transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Try Sample Invoice</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Direct In-Place Editing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Zero Watermarks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Air-Gapped Ready
              </span>
            </div>
          </div>

          {/* Right: Layered Paper Dropzone Card */}
          <div className="lg:col-span-5 relative">
            {/* Subtle stacked paper shadow layer */}
            <div className="hidden sm:block absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-3xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] pointer-events-none" />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative rounded-3xl p-8 sm:p-10 border-2 border-dashed cursor-pointer transition-all duration-200 shadow-[0_12px_36px_rgba(24,22,21,0.06)] dark:shadow-2xl overflow-hidden group ${
                isDragging
                  ? 'border-[#D94E28] bg-[#D94E28]/5 scale-[1.01]'
                  : 'border-[var(--border-strong)] bg-[var(--surface-panel)] hover:border-[#D94E28]/70'
              }`}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => processFile(e.target.files?.[0])}
                accept=".pdf"
                className="hidden"
              />

              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-10 space-y-3">
                  <div className="w-10 h-10 border-2 border-[#D94E28]/30 border-t-[#D94E28] rounded-full animate-spin" />
                  <span className="text-xs font-medium text-[var(--text-secondary)] animate-pulse">
                    {loadingMessage || 'Processing document...'}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#D94E28]/10 border border-[#D94E28]/20 flex items-center justify-center text-[#D94E28] group-hover:scale-105 transition-transform">
                    <FileText className="w-7 h-7" />
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-base font-semibold text-[var(--text-primary)]">
                      Drop your PDF here
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                      or <span className="text-[#D94E28] font-semibold underline underline-offset-2">browse from device</span>.
                      Supports contracts, scanned invoices, forms &amp; reports.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                    {['PDF', 'AcroForm', 'OCR', 'XLSX', 'DOCX', 'PPTX'].map((fmt) => (
                      <span
                        key={fmt}
                        className="px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[10px] font-mono font-medium text-[var(--text-secondary)]"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Categorized Studio Bento Grid                                    */}
        {/* ---------------------------------------------------------------- */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#D94E28] font-semibold">
                Workstation Modules
              </span>
              <h2 className="font-editorial text-3xl text-[var(--text-primary)] mt-0.5">
                Specialized Studios
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-[var(--surface-subtle)] p-1 rounded-xl border border-[var(--border-hairline)] overflow-x-auto">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                    activeCategory === tab.id
                      ? 'bg-[var(--surface-panel)] text-[var(--text-primary)] shadow-xs border border-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {visibleStudios.map((studio) => (
              <button
                key={studio.id}
                type="button"
                onClick={() => setActiveModal(studio.modal)}
                className="group text-left p-4 rounded-2xl bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] border border-[var(--border-hairline)] hover:border-[#D94E28]/50 transition-all shadow-[0_2px_8px_rgba(24,22,21,0.03)] hover:shadow-[0_8px_24px_rgba(24,22,21,0.07)] flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${studio.accent}`}>
                      {studio.icon}
                    </div>
                    {studio.badge && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[10px] font-mono text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                        {studio.badge}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[#D94E28] transition-colors flex items-center justify-between">
                      <span>{studio.title}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed mt-1">
                      {studio.description}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Privacy & Architecture Footer                                    */}
        {/* ---------------------------------------------------------------- */}
        <footer className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[var(--border-hairline)] text-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-[var(--text-primary)]">100% In-Browser Privacy</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Every byte stays in local memory. Ideal for contracts, tax filings &amp; medical records.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#D94E28]/10 text-[#D94E28] border border-[#D94E28]/20 shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Zero Upload Latency</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                No server queues or file size limits. Instantaneous rendering via PDF.js &amp; pdf-lib.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Clean, Unwatermarked Exports</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Export crisp vector PDFs, Excel sheets, Word docs, and slides with zero paywalls.
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
