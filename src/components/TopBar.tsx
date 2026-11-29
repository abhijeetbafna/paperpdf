import React, { useEffect, useRef, useState } from 'react';
import { usePDFStore } from '../store/pdfStore';
import { useToastStore } from '../store/toastStore';
import {
  FileText,
  Undo2,
  Redo2,
  Download,
  Sun,
  Moon,
  Search,
  ChevronDown,
  Upload,
  Sparkles,
  GitCompare,
  Table,
  FileCode,
  Presentation,
  ScanText,
  Volume2,
  Layers,
  QrCode,
  Combine,
  Scissors,
  LayoutGrid,
  Zap,
  Hash,
  Lock,
  Image as ImageIcon,
  FileUp,
  FileSpreadsheet,
  PanelRight,
  Home,
} from 'lucide-react';

interface TopBarProps {
  onOpenCommandPalette: () => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
}

const formatBytes = (bytes: number) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const TopBar: React.FC<TopBarProps> = ({
  onOpenCommandPalette,
  isInspectorOpen,
  onToggleInspector,
}) => {
  const {
    documentBytes,
    fileName,
    fileSize,
    pageDimensions,
    deletedPages,
    undo,
    redo,
    undoStack,
    redoStack,
    exportPDF,
    isExporting,
    loadDocument,
    loadSampleDocument,
    setActiveModal,
    resetWorkspace,
    theme,
    toggleTheme,
  } = usePDFStore();
  const { showToast } = useToastStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const studiosMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [showStudiosMenu, setShowStudiosMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const activePageCount = pageDimensions.filter(
    (p) => !deletedPages.includes(p.pageNumber - 1)
  ).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (studiosMenuRef.current && !studiosMenuRef.current.contains(target)) {
        setShowStudiosMenu(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result instanceof ArrayBuffer) {
          loadDocument(new Uint8Array(ev.target.result), file.name);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      showToast('Please select a valid .pdf file.', 'warning');
    }
    e.target.value = '';
  };

  return (
    <header className="h-14 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)]/95 backdrop-blur-md px-4 flex items-center justify-between gap-3 select-none z-40 shrink-0 transition-colors">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Left: Brand & Active Document / Edition Badge */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (documentBytes) resetWorkspace();
          }}
          className="flex items-center gap-2.5 group cursor-pointer shrink-0"
          title={documentBytes ? 'Return to Studio Home' : 'PaperPDF Atelier'}
        >
          <div className="w-8 h-8 rounded-xl bg-[#D94E28] flex items-center justify-center text-white shadow-sm shadow-[#D94E28]/25 group-hover:scale-105 transition-transform">
            <FileText className="w-4 h-4" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
              PaperPDF
            </span>
            <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[#D94E28] font-semibold border border-[var(--border-hairline)]">
              Studio
            </span>
          </div>
        </button>

        {documentBytes ? (
          <div className="flex items-center gap-2 pl-3 border-l border-[var(--border-hairline)] min-w-0">
            <button
              type="button"
              onClick={resetWorkspace}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors shrink-0 cursor-pointer"
              title="Back to Home"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
            <span
              className="text-xs font-semibold text-[var(--text-primary)] truncate max-w-[120px] sm:max-w-[200px] md:max-w-[240px]"
              title={fileName}
            >
              {fileName}
            </span>
            <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[10px] font-mono text-[var(--text-secondary)] shrink-0">
              {activePageCount}p · {formatBytes(fileSize)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Center: Rich Navigation / Studio Strip */}
      <nav className="hidden md:flex items-center gap-1 bg-[var(--surface-subtle)]/80 border border-[var(--border-hairline)] rounded-xl p-1">
        {documentBytes && (
          <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={undo}
              disabled={undoStack.length === 0}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={redoStack.length === 0}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setActiveModal('pdfDiff')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] transition-all cursor-pointer"
        >
          <GitCompare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Visual Diff</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('tableExtractor')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] transition-all cursor-pointer"
        >
          <Table className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Table → Excel</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('wordConverter')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] transition-all cursor-pointer"
        >
          <FileCode className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>Word Studio</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('ocr')}
          className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] transition-all cursor-pointer"
        >
          <ScanText className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
          <span>OCR</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('batchStudio')}
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-panel)] transition-all cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-[#D94E28]" />
          <span>Batch</span>
        </button>

        {/* All Studios Dropdown */}
        <div ref={studiosMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowStudiosMenu(!showStudiosMenu)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-panel)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-xs hover:border-[var(--border-strong)] transition-all cursor-pointer"
          >
            <span>All Studios</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {showStudiosMenu && (
            <div className="absolute top-11 left-1/2 -translate-x-1/2 w-[360px] sm:w-[440px] bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-2xl p-3 shadow-2xl z-50 animate-popover">
              <div className="px-2 pb-2 mb-2 border-b border-[var(--border-hairline)] flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Client-Side Studios
                </span>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                  100% Local
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'pdfDiff', label: 'Visual PDF Diff', icon: <GitCompare className="w-4 h-4 text-indigo-500" />, always: true },
                  { id: 'tableExtractor', label: 'Table to Excel', icon: <Table className="w-4 h-4 text-emerald-500" />, always: true },
                  { id: 'wordConverter', label: 'Word Studio (.docx)', icon: <FileCode className="w-4 h-4 text-sky-500" />, always: true },
                  { id: 'pdfToPpt', label: 'PDF to PPT (.pptx)', icon: <Presentation className="w-4 h-4 text-orange-500" />, always: true },
                  { id: 'ocr', label: 'In-Browser OCR', icon: <ScanText className="w-4 h-4 text-violet-500" />, always: true },
                  { id: 'ttsReader', label: 'Voice Reader (TTS)', icon: <Volume2 className="w-4 h-4 text-sky-500" />, always: true },
                  { id: 'batchStudio', label: 'Batch Surgery', icon: <Layers className="w-4 h-4 text-[#D94E28]" />, always: true },
                  { id: 'barcodeGenerator', label: 'QR & Barcodes', icon: <QrCode className="w-4 h-4 text-purple-500" />, always: true },
                  { id: 'merge', label: 'Merge PDFs', icon: <Combine className="w-4 h-4 text-blue-500" />, always: true },
                  { id: 'imagesToPdf', label: 'Images to PDF', icon: <FileUp className="w-4 h-4 text-pink-500" />, always: true },
                  { id: 'split', label: 'Split Pages', icon: <Scissors className="w-4 h-4 text-amber-500" />, always: false },
                  { id: 'organize', label: 'Organize Grid', icon: <LayoutGrid className="w-4 h-4 text-indigo-500" />, always: false },
                  { id: 'compress', label: 'Compress PDF', icon: <Zap className="w-4 h-4 text-emerald-500" />, always: false },
                  { id: 'pageNumbers', label: 'Page Numbers', icon: <Hash className="w-4 h-4 text-zinc-500" />, always: false },
                  { id: 'protect', label: 'Protect & Encrypt', icon: <Lock className="w-4 h-4 text-rose-500" />, always: false },
                  { id: 'pdfToImages', label: 'PDF to Images', icon: <ImageIcon className="w-4 h-4 text-pink-500" />, always: false },
                  { id: 'formResponses', label: 'Form Responses', icon: <FileSpreadsheet className="w-4 h-4 text-emerald-500" />, always: false },
                ]
                  .filter((item) => item.always || Boolean(documentBytes))
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveModal(item.id as any);
                        setShowStudiosMenu(false);
                      }}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors text-left cursor-pointer"
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Right: Search, Sample/Open, Theme, Inspector, Export */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-xs text-[var(--text-muted)] transition-colors cursor-pointer"
          title="Open Command Palette (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Search tools...</span>
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--surface-panel)] border border-[var(--border-hairline)] text-[10px] font-mono text-[var(--text-secondary)]">
            Ctrl+K
          </kbd>
        </button>

        {!documentBytes && (
          <button
            type="button"
            onClick={loadSampleDocument}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Sample</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
            documentBytes
              ? 'bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]'
              : 'bg-[#D94E28] hover:bg-[#BF411E] text-white shadow-sm shadow-[#D94E28]/20'
          }`}
          title="Open PDF from device"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Open PDF</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors cursor-pointer"
          title={theme === 'dark' ? 'Switch to Warm Paper (Light)' : 'Switch to Charcoal Studio (Dark)'}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
        </button>

        {documentBytes && (
          <>
            <button
              type="button"
              onClick={onToggleInspector}
              className={`hidden lg:flex p-2 rounded-xl border transition-colors cursor-pointer ${
                isInspectorOpen
                  ? 'bg-[#D94E28]/10 border-[#D94E28]/30 text-[#D94E28]'
                  : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Toggle Properties Inspector"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>

            <div ref={exportMenuRef} className="relative flex items-center">
              <button
                type="button"
                onClick={exportPDF}
                disabled={isExporting}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-l-xl bg-[#D94E28] hover:bg-[#BF411E] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                title="Export modified PDF (Ctrl+S)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExporting ? 'Exporting...' : 'Export'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="px-1.5 py-1.5 rounded-r-xl bg-[#BF411E] hover:bg-[#A63617] text-white border-l border-white/20 transition-colors cursor-pointer"
                title="More Export Formats"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {showExportMenu && (
                <div className="absolute top-11 right-0 w-52 bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-xl p-1.5 shadow-2xl z-50 animate-popover flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      exportPDF();
                      setShowExportMenu(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] text-left cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#D94E28]" />
                    <span>Download Edited PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal('compress');
                      setShowExportMenu(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] text-left cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Compress & Optimize</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal('pdfToImages');
                      setShowExportMenu(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] text-left cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-pink-500" />
                    <span>Export as Images</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal('wordConverter');
                      setShowExportMenu(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] text-left cursor-pointer"
                  >
                    <FileCode className="w-3.5 h-3.5 text-sky-500" />
                    <span>Export to Word (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal('pdfToPpt');
                      setShowExportMenu(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] text-left cursor-pointer"
                  >
                    <Presentation className="w-3.5 h-3.5 text-orange-500" />
                    <span>Export to PowerPoint</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
};
