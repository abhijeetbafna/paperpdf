import React, { useMemo, useRef, useState } from 'react';
import { usePDFStore, type ActiveModalType } from '../store/pdfStore';
import { useToastStore } from '../store/toastStore';
import { HeroCanvas3D } from './HeroCanvas3D';
import { PaperPDFLogo } from './PaperPDFLogo';
import {
  UploadSimple as Upload,
  Receipt as SampleIcon,
  Lock,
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
  ArrowRight,
  CaretDown,
  CheckCircle,
  ShieldCheck,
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
    id: 'merge',
    title: 'Merge PDFs',
    description: 'Combine multiple PDF documents in any order with instant preview.',
    category: 'organize',
    modal: 'merge',
    badge: 'Popular',
    accent: 'text-[#150f23] bg-[#c2ef4e] border-[#a8d636]',
    icon: <Combine className="w-4 h-4" />,
  },
  {
    id: 'img2pdf',
    title: 'Images to PDF',
    description: 'Assemble PNG, JPG, and WebP images into a clean, print-ready PDF.',
    category: 'convert',
    modal: 'imagesToPdf',
    accent: 'text-[#150f23] bg-[#fa7faa] border-[#e86595]',
    icon: <FileUp className="w-4 h-4" />,
  },
  {
    id: 'ppt',
    title: 'PDF to PowerPoint',
    description: 'Export crisp 16:9 presentation slides with extracted speaker notes.',
    category: 'convert',
    modal: 'pdfToPpt',
    badge: '.pptx',
    accent: 'text-[#150f23] bg-[#fa7faa] border-[#e86595]',
    icon: <Presentation className="w-4 h-4" />,
  },
  {
    id: 'batch',
    title: 'Batch Surgery Studio',
    description: 'Bulk watermark, rotate, strip metadata, and export multiple PDFs as ZIP.',
    category: 'organize',
    modal: 'batchStudio',
    badge: 'Bulk',
    accent: 'text-white bg-[#422082] border-[#6a5fc1]',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    id: 'word',
    title: 'Word Studio',
    description: 'Two-way PDF ↔ Microsoft Word (.docx) conversion preserving structure.',
    category: 'convert',
    modal: 'wordConverter',
    badge: '2-Way',
    accent: 'text-white bg-[#150f23] border-[#362d59]',
    icon: <FileCode className="w-4 h-4" />,
  },
  {
    id: 'table',
    title: 'Smart Table to Excel',
    description: 'Spatial clustering engine extracts PDF tables to .xlsx, .csv, or JSON.',
    category: 'convert',
    modal: 'tableExtractor',
    badge: '.xlsx / .csv',
    accent: 'text-[#150f23] bg-[#c2ef4e] border-[#a8d636]',
    icon: <Table className="w-4 h-4" />,
  },
  {
    id: 'diff',
    title: 'Visual PDF Diff',
    description: 'Compare 2 drafts side-by-side, with swipe overlay, heatmap & legal redline.',
    category: 'intelligence',
    modal: 'pdfDiff',
    badge: '4 Modes',
    accent: 'text-white bg-[#422082] border-[#6a5fc1]',
    icon: <GitCompare className="w-4 h-4" />,
  },
  {
    id: 'ocr',
    title: 'In-Browser OCR Studio',
    description: 'Turn scanned PDFs & images into searchable text privately in your browser.',
    category: 'intelligence',
    modal: 'ocr',
    badge: 'OCR',
    accent: 'text-white bg-[#6a5fc1] border-[#422082]',
    icon: <ScanText className="w-4 h-4" />,
  },
  {
    id: 'tts',
    title: 'Natural Voice Reader',
    description: 'Listen to documents aloud with live sentence highlighting & speed control.',
    category: 'intelligence',
    modal: 'ttsReader',
    badge: 'TTS',
    accent: 'text-white bg-[#150f23] border-[#362d59]',
    icon: <Volume2 className="w-4 h-4" />,
  },
  {
    id: 'barcode',
    title: 'QR & Barcode Studio',
    description: 'Generate vector QR, Code 128, EAN-13, and Aztec codes for documents.',
    category: 'organize',
    modal: 'barcodeGenerator',
    badge: 'Vector',
    accent: 'text-white bg-[#6a5fc1] border-[#422082]',
    icon: <QrCode className="w-4 h-4" />,
  },
];

const CATEGORY_TABS: { id: StudioCategory; label: string }[] = [
  { id: 'all', label: 'All Studios' },
  { id: 'intelligence', label: 'Compare & Intelligence' },
  { id: 'convert', label: 'Convert & Extract' },
  { id: 'organize', label: 'Organize & Batch' },
];

const COMPARISON_ROWS = [
  {
    old: 'Uploading sensitive contracts to remote cloud servers',
    modern: '100% in-browser WebAssembly — zero bytes leave your device',
  },
  {
    old: 'Overlaying text while old words stay copyable underneath',
    modern: 'Permanent text stream replacement & crisp vector rendering',
  },
  {
    old: 'Forced subscriptions, file limits & ugly watermarks',
    modern: 'Free forever, unlimited pages, zero watermarks (MIT)',
  },
  {
    old: 'Juggling 6 separate tools for Excel, Word, OCR & Diff',
    modern: '18+ integrated studios in one fast keyboard-driven workspace',
  },
  {
    old: 'Blindly downloading generic filenames after editing',
    modern: 'Live page-by-page Export Preview & custom file naming',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Are my PDFs ever uploaded to a server?',
    a: 'Never. PaperPDF runs 100% locally in your browser using PDF.js, pdf-lib, and WebAssembly Tesseract. Your contracts, invoices, and tax filings stay in local memory.',
  },
  {
    q: 'When I edit existing text, is the old text actually removed?',
    a: 'Yes. On export, PaperPDF purges the underlying old text operators on edited pages and draws your updated text as clean, selectable vector PDF text.',
  },
  {
    q: 'Can I preview and rename my PDF before downloading?',
    a: 'Yes — clicking Export (or pressing Ctrl+S) opens a live preview modal where you can inspect every final page, check the output file size, and rename the file.',
  },
  {
    q: 'What happens when I delete pages and export as images?',
    a: 'Exporting to PNG, JPG, or WebP renders directly from your edited document state, automatically excluding deleted pages and preserving all text edits and annotations.',
  },
  {
    q: 'Where can I read PaperPDF’s privacy & security policies?',
    a: 'Click Privacy Policy, Security, Terms, or Open-Source in the footer below (or open the Compliance modal) to inspect our full zero-upload architecture and MIT licensing.',
  },
];

const HIGHLIGHTS = [
  '100% Private & Local',
  'Zero Watermarks',
  'Instant In-Place Editing',
  'Unlimited Pages',
  'No Sign-Up Required',
  'Works Offline',
];

export const EmptyState: React.FC = () => {
  const { loadDocument, loadSampleDocument, isLoading, loadingMessage, setActiveModal } = usePDFStore();
  const { showToast } = useToastStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeCategory, setActiveCategory] = useState<StudioCategory>('all');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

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
    <div className="flex-1 overflow-y-auto bg-[var(--surface-panel)] transition-colors">
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => processFile(e.target.files?.[0])}
        accept=".pdf"
        className="hidden"
      />

      {/* ------------------------------------------------------------------ */}
      {/* 1. MIDNIGHT VIOLET HERO + PURE JS 3D CANVAS (Sentri Polarity 1)    */}
      {/* ------------------------------------------------------------------ */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative bg-[#1f1633] bg-starfield overflow-hidden border-b border-[#362d59] transition-all ${
          isDragging ? 'ring-4 ring-inset ring-[#c2ef4e]' : ''
        }`}
      >
        {/* Interactive Pure JavaScript 3D Motion Graphics Canvas */}
        <HeroCanvas3D className="absolute inset-0 w-full h-full z-0" />

        {/* Subtle Violet Radial Depth */}
        <div
          className="absolute inset-0 pointer-events-none z-0"
          style={{
            background:
              'radial-gradient(circle at 75% 45%, rgba(106, 95, 193, 0.28), transparent 48%), radial-gradient(circle at 18% 15%, rgba(66, 32, 130, 0.35), transparent 50%)',
          }}
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center min-h-[500px]">
          <div className="lg:col-span-7 space-y-6 text-left">
            {/* Eyebrow Tag Chip */}
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[#150f23] border border-[#362d59] font-mono-code text-[11px] text-[#bdb8c0]">
              <span className="w-2 h-2 rounded-full bg-[#c2ef4e] animate-pulse" />
              <span>LOCAL-FIRST PDF STUDIO</span>
            </div>

            {/* Sentri 88px-cadence Display Headline with Lime Keyword Chip */}
            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.12]">
              PDF editing that stays{' '}
              <span className="chip-lime-keyword">locally</span>
              {' '}yours.
            </h1>

            <p className="text-base text-[#bdb8c0] max-w-xl leading-relaxed">
              Click existing text to rewrite it permanently, redline contracts, extract tables to Excel, or run OCR — without sending a single byte over the network.
            </p>

            {/* Action Bar: Single-Primary Inverted Hierarchy */}
            <div className="w-full max-w-xl bg-white rounded-[12px] p-2 shadow-2xl border border-[#cfcfdb] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {isLoading ? (
                <div className="flex-1 flex items-center justify-center gap-2.5 py-2.5 px-4 text-xs font-medium text-[#1f1633]">
                  <div className="w-4 h-4 border-2 border-[#362d59]/30 border-t-[#150f23] rounded-full animate-spin" />
                  <span>{loadingMessage || 'Loading document...'}</span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-[8px] bg-[#f7f6fa] hover:bg-[#efefef] text-left text-xs sm:text-sm text-[#4a405c] transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[#150f23] shrink-0" />
                    <span className="truncate font-medium">
                      {isDragging ? 'Release to open PDF...' : 'Drop PDF here, or browse'}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={loadSampleDocument}
                      className="btn-cap inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[8px] bg-[#f0f0f0] hover:bg-[#e5e7eb] text-[#1f1633] text-[12px] uppercase transition-colors cursor-pointer"
                      title="Load sample commercial invoice"
                    >
                      <SampleIcon className="w-3.5 h-3.5 text-[#422082]" />
                      <span>Sample</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-cap inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#150f23] hover:bg-[#2a1f42] text-white text-[12px] uppercase transition-colors cursor-pointer"
                    >
                      <span>Open PDF</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#c2ef4e]" />
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 font-mono-code text-[11px] text-[#bdb8c0]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#c2ef4e]" /> 0 Server Uploads
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#fa7faa]" /> MIT Open Source
              </span>
              <span>Zero Watermarks</span>
            </div>
          </div>

          {/* Right column intentionally lets the 3D JS Canvas breathe */}
          <div className="hidden lg:block lg:col-span-5 h-72" aria-hidden="true" />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 2. PRODUCT HIGHLIGHTS MARQUEE (White Polarity 2)                   */}
      {/* ------------------------------------------------------------------ */}
      <section className="bg-[var(--surface-panel)] border-b border-[var(--border-hairline)] py-6 overflow-hidden">
        <div className="max-w-6xl mx-auto px-6 mb-3 flex items-center justify-between text-[11px] font-mono-code uppercase tracking-widest text-[var(--text-muted)]">
          <span>Built for speed, privacy &amp; real-world PDF workflows</span>
          <span className="hidden sm:inline text-[#6a5fc1] dark:text-[#c2ef4e]">Free Forever, No Sign-Up</span>
        </div>
        <div className="animate-marquee flex items-center gap-6">
          {[...HIGHLIGHTS, ...HIGHLIGHTS, ...HIGHLIGHTS].map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-[8px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] font-mono-code text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
            >
              <CheckCircle weight="fill" className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
              <span>{item}</span>
            </span>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 3. TWO-POLARITY BENTO + COMPARISON TABLE                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="max-w-6xl mx-auto px-6 py-16 space-y-20">
        {/* Bento Grid: Featured Dark Inverted Card + Light Reference Card */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <button
            type="button"
            onClick={loadSampleDocument}
            className="md:col-span-7 text-left rounded-[18px] p-8 bg-[#150f23] text-white border border-[#362d59] hover:border-[#c2ef4e]/70 transition-all group cursor-pointer flex flex-col justify-between min-h-[240px] relative overflow-hidden"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-[4px] bg-[#c2ef4e] text-[#150f23] font-mono-code text-[10px] uppercase font-bold">
                Core Editor
              </span>
              <ArrowUpRight className="w-5 h-5 text-[#c2ef4e] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>

            <div className="space-y-2 pt-8">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Direct in-place editing &amp; export preview
              </h2>
              <p className="text-sm text-[#bdb8c0] max-w-lg leading-relaxed">
                Click any text block to edit with Ctrl+A, Bold/Italic/Underline, and automatic font matching. Preview every final page and rename before download.
              </p>
            </div>
          </button>

          <div className="md:col-span-5 rounded-[18px] p-8 bg-[#422082] text-white border border-[#6a5fc1]/50 flex flex-col justify-between min-h-[240px]">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-[4px] bg-[#150f23]/60 text-[#fa7faa] font-mono-code text-[10px] uppercase font-bold">
                Compliance Ready
              </span>
              <ShieldCheck className="w-5 h-5 text-[#c2ef4e]" />
            </div>
            <div className="space-y-3 pt-6">
              <p className="font-display text-xl font-bold leading-snug">
                Zero telemetry. Zero uploads. Hardened security headers.
              </p>
              <button
                type="button"
                onClick={() => setActiveModal('compliance')}
                className="btn-cap inline-flex items-center gap-1.5 text-xs uppercase text-[#c2ef4e] hover:underline cursor-pointer"
              >
                <span>Read Privacy &amp; Security Policy</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Arrow Comparison Table */}
        <section className="space-y-6">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
              Instant local speed. Forever your files.
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Stop uploading sensitive contracts just to fix a typo or extract a table.
            </p>
          </div>

          <div className="rounded-[12px] bg-[var(--surface-panel)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] overflow-hidden">
            {COMPARISON_ROWS.map((row, idx) => (
              <div
                key={idx}
                className="group grid grid-cols-1 sm:grid-cols-11 items-center gap-2 sm:gap-4 px-6 py-4 text-xs sm:text-sm hover:bg-[var(--surface-canvas)] transition-colors"
              >
                <div className="sm:col-span-5 text-[var(--text-muted)] line-through">
                  {row.old}
                </div>
                <div className="hidden sm:flex sm:col-span-1 justify-center text-[#6a5fc1] dark:text-[#c2ef4e] group-hover:translate-x-1 transition-transform">
                  <ArrowRight className="w-4 h-4" />
                </div>
                <div className="sm:col-span-5 font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <CheckCircle weight="fill" className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e] shrink-0" />
                  <span>{row.modern}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Specialized Studios Grid */}
        <section id="studios" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="font-mono-code text-[11px] uppercase tracking-widest text-[#6a5fc1] dark:text-[#c2ef4e] font-bold">
                18+ Built-In Studios
              </span>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] mt-1">
                Explore Modules
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-[var(--surface-elevated)] p-1 rounded-[10px] border border-[var(--border-hairline)] overflow-x-auto">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`btn-cap px-3.5 py-1.5 rounded-[8px] text-[11px] uppercase whitespace-nowrap transition-all cursor-pointer ${
                    activeCategory === tab.id
                      ? 'bg-[#150f23] dark:bg-white text-white dark:text-[#1f1633]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)]/60'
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
                className="group text-left p-4 rounded-[12px] bg-[var(--surface-panel)] hover:bg-[var(--surface-canvas)] border border-[var(--border-hairline)] hover:border-[#6a5fc1] transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`w-9 h-9 rounded-[8px] border flex items-center justify-center ${studio.accent}`}>
                      {studio.icon}
                    </div>
                    {studio.badge && (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[var(--surface-elevated)] font-mono-code text-[10px] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                        {studio.badge}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="font-display text-sm font-bold text-[var(--text-primary)] flex items-center justify-between">
                      <span>{studio.title}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#6a5fc1] dark:text-[#c2ef4e]" />
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] leading-relaxed mt-1">
                      {studio.description}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="max-w-3xl mx-auto space-y-6">
          <h2 className="font-display text-3xl font-bold tracking-tight text-center text-[var(--text-primary)]">
            Questions we hear the most
          </h2>

          <div className="rounded-[12px] bg-[var(--surface-panel)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={idx}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-canvas)] transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.q}
                    </span>
                    <CaretDown
                      className={`w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-4 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Dual Split CTA Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[18px] p-8 bg-[#422082] text-white border border-[#6a5fc1]/50 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <h3 className="font-display text-2xl font-bold tracking-tight">
                Want to test it in 5 seconds?
              </h3>
              <p className="text-sm text-white/80 leading-relaxed max-w-md">
                Load our sample commercial invoice and try in-place text editing, table-to-Excel extraction, and live export preview right away.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={loadSampleDocument}
                className="btn-cap inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-white hover:bg-[#f0f0f0] text-[#1f1633] text-[12px] uppercase transition-colors cursor-pointer"
              >
                <SampleIcon className="w-4 h-4 text-[#422082]" />
                <span>Try Sample Invoice</span>
              </button>
            </div>
          </div>

          <div className="rounded-[18px] p-8 bg-[var(--surface-panel)] border border-[var(--border-strong)] flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Ready to edit your PDF?
              </h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed max-w-md">
                Open any contract, receipt, form, or presentation directly from your device. Everything runs locally with zero watermarks.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-cap inline-flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-[12px] uppercase transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#c2ef4e] dark:text-[#422082]" />
                <span>Open PDF from Device</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Hand-drawn Electric Lime Squiggly Divider (Sentri Signature) */}
      <div className="w-full overflow-hidden bg-[var(--surface-panel)] leading-none">
        <svg
          viewBox="0 0 1440 24"
          className="w-full h-5 block"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0,12 Q30,2 60,12 T120,12 T180,12 T240,12 T300,12 T360,12 T420,12 T480,12 T540,12 T600,12 T660,12 T720,12 T780,12 T840,12 T900,12 T960,12 T1020,12 T1080,12 T1140,12 T1200,12 T1260,12 T1320,12 T1380,12 T1440,12"
            fill="none"
            stroke="#c2ef4e"
            strokeWidth="3"
          />
        </svg>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* 8. MIDNIGHT VIOLET FOOTER + COMPLIANCE LINKS                       */}
      {/* ------------------------------------------------------------------ */}
      <footer className="bg-[#150f23] text-white border-t border-[#362d59]">
        <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <PaperPDFLogo size={32} showWordmark inverted />

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#bdb8c0]">
              <button type="button" onClick={() => setActiveModal('pdfDiff')} className="hover:text-[#c2ef4e] transition-colors cursor-pointer">
                Visual Diff
              </button>
              <button type="button" onClick={() => setActiveModal('tableExtractor')} className="hover:text-[#c2ef4e] transition-colors cursor-pointer">
                Table to Excel
              </button>
              <button type="button" onClick={() => setActiveModal('ocr')} className="hover:text-[#c2ef4e] transition-colors cursor-pointer">
                OCR
              </button>
              <button type="button" onClick={() => setActiveModal('batchStudio')} className="hover:text-[#c2ef4e] transition-colors cursor-pointer">
                Batch Surgery
              </button>
              <button type="button" onClick={() => setActiveModal('compliance')} className="text-[#c2ef4e] hover:underline font-semibold cursor-pointer">
                Privacy &amp; Compliance
              </button>
            </div>
          </div>

          <div className="pt-6 border-t border-[#362d59] flex flex-col sm:flex-row items-center justify-between gap-3 font-mono-code text-[11px] text-[#bdb8c0]">
            <span>© 2026 PaperPDF (MIT License)</span>
            <button
              type="button"
              onClick={() => setActiveModal('compliance')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Privacy, Security, Terms &amp; Open-Source Licenses
            </button>
            <span className="text-[#c2ef4e]">Zero Uploads, Zero Watermarks</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
