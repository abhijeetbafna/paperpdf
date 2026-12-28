import React, { useEffect, useRef, useState } from 'react';
import { usePDFStore, type ActiveModalType } from '../store/pdfStore';
import { useToastStore } from '../store/toastStore';
import { PaperPDFLogo } from './PaperPDFLogo';
import {
  ArrowCounterClockwise as Undo2,
  ArrowClockwise as Redo2,
  DownloadSimple as Download,
  Sun,
  Moon,
  MagnifyingGlass as Search,
  CaretDown as ChevronDown,
  UploadSimple as Upload,
  GitDiff as GitCompare,
  Table,
  FileDoc as FileCode,
  PresentationChart as Presentation,
  Scan as ScanText,
  SpeakerHigh as Volume2,
  Stack as Layers,
  QrCode,
  Files as Combine,
  Scissors,
  SquaresFour as LayoutGrid,
  ArrowsInLineVertical as Zap,
  Hash,
  Lock,
  Image as ImageIcon,
  FilePlus as FileUp,
  FileXls as FileSpreadsheet,
  SidebarSimple as PanelRight,
  House as Home,
  PenNib,
  PencilSimpleLine,
  ShieldCheck,
} from '@phosphor-icons/react';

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

interface ToolMenuItem {
  id: ActiveModalType;
  label: string;
  desc: string;
  icon: React.ReactNode;
  requiresDoc?: boolean;
}

const TOOL_GROUPS: { title: string; items: ToolMenuItem[] }[] = [
  {
    title: 'Organize',
    items: [
      { id: 'merge', label: 'Merge PDF', desc: 'Combine multiple files', icon: <Combine className="w-4 h-4 text-[#6a5fc1]" /> },
      { id: 'split', label: 'Split PDF', desc: 'Extract page ranges', icon: <Scissors className="w-4 h-4 text-[#fa7faa]" /> },
      { id: 'compress', label: 'Compress PDF', desc: 'Reduce file size', icon: <Zap className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" /> },
      { id: 'organize', label: 'Organize Pages', desc: 'Reorder, rotate & delete', icon: <LayoutGrid className="w-4 h-4 text-[#6a5fc1]" />, requiresDoc: true },
      { id: 'pageNumbers', label: 'Page Numbers', desc: 'Add page numbering', icon: <Hash className="w-4 h-4 text-[#79628c]" />, requiresDoc: true },
      { id: 'batchStudio', label: 'Batch Processing', desc: 'Bulk watermark & ZIP', icon: <Layers className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" /> },
    ],
  },
  {
    title: 'Convert',
    items: [
      { id: 'wordConverter', label: 'PDF ↔ Word', desc: 'Convert .docx both ways', icon: <FileCode className="w-4 h-4 text-[#6a5fc1]" /> },
      { id: 'tableExtractor', label: 'PDF to Excel', desc: 'Tables to .xlsx / .csv', icon: <Table className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" /> },
      { id: 'pdfToPpt', label: 'PDF to PPT', desc: '16:9 PowerPoint slides', icon: <Presentation className="w-4 h-4 text-[#fa7faa]" /> },
      { id: 'pdfToImages', label: 'PDF to Images', desc: 'PNG, JPG & WebP export', icon: <ImageIcon className="w-4 h-4 text-[#6a5fc1]" />, requiresDoc: true },
      { id: 'imagesToPdf', label: 'Images to PDF', desc: 'Combine JPG/PNG to PDF', icon: <FileUp className="w-4 h-4 text-[#fa7faa]" /> },
    ],
  },
  {
    title: 'Edit & Sign',
    items: [
      { id: 'signature', label: 'Sign PDF', desc: 'Draw, type or upload', icon: <PenNib className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" /> },
      { id: 'protect', label: 'Protect PDF', desc: 'Encrypt with password', icon: <Lock className="w-4 h-4 text-[#fa7faa]" />, requiresDoc: true },
      { id: 'barcodeGenerator', label: 'QR & Barcode', desc: 'Generate vector stamps', icon: <QrCode className="w-4 h-4 text-[#6a5fc1]" /> },
      { id: 'formResponses', label: 'Form Responses', desc: 'Export form data CSV', icon: <FileSpreadsheet className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />, requiresDoc: true },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { id: 'pdfDiff', label: 'Compare PDF', desc: '4-mode visual redline', icon: <GitCompare className="w-4 h-4 text-[#6a5fc1]" /> },
      { id: 'ocr', label: 'OCR PDF', desc: 'Scan to searchable text', icon: <ScanText className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" /> },
      { id: 'ttsReader', label: 'Read Aloud (TTS)', desc: 'Natural voice reader', icon: <Volume2 className="w-4 h-4 text-[#fa7faa]" /> },
      { id: 'compliance', label: 'Privacy & Policy', desc: 'Zero-upload compliance', icon: <ShieldCheck className="w-4 h-4 text-[#6a5fc1]" /> },
    ],
  },
];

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
    requestDocumentImport,
    setActiveModal,
    resetWorkspace,
    theme,
    toggleTheme,
  } = usePDFStore();
  const { showToast } = useToastStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const [showToolsMenu, setShowToolsMenu] = useState(false);

  const activePageCount = pageDimensions.filter(
    (p) => !deletedPages.includes(p.pageNumber - 1)
  ).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setShowToolsMenu(false);
      }
    };
    const handleOpenPdfPicker = () => {
      fileInputRef.current?.click();
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('paperpdf:open-pdf-picker', handleOpenPdfPicker);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('paperpdf:open-pdf-picker', handleOpenPdfPicker);
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result instanceof ArrayBuffer) {
          requestDocumentImport(new Uint8Array(ev.target.result), file.name);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      showToast('Please select a valid .pdf file.', 'warning');
    }
    e.target.value = '';
  };

  return (
    <header className="h-14 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)]/95 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4 select-none z-40 shrink-0 transition-colors">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Left: Fresh Custom JS Logo + Optional Active Document Info */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (documentBytes) resetWorkspace();
          }}
          className="cursor-pointer shrink-0 flex items-center"
          title={documentBytes ? 'Return to PaperPDF Home' : 'PaperPDF'}
        >
          <PaperPDFLogo size={32} showWordmark />
        </button>

        {documentBytes && (
          <div className="flex items-center gap-2 pl-3 border-l border-[var(--border-hairline)] min-w-0">
            <button
              type="button"
              onClick={resetWorkspace}
              className="p-1.5 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors shrink-0 cursor-pointer"
              title="Back to Home"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
            <span
              className="text-xs font-semibold text-[var(--text-primary)] truncate max-w-[120px] sm:max-w-[170px]"
              title={`${fileName} (${activePageCount} pages, ${formatBytes(fileSize)})`}
            >
              {fileName}
            </span>
            <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-[10px] font-mono-code text-[var(--text-muted)] shrink-0">
              {activePageCount}p
            </span>
          </div>
        )}
      </div>

      {/* Center: Core PDF Tools (iLovePDF / Smallpdf-style Focus) */}
      <nav className="hidden md:flex items-center gap-1 min-w-0">
        {documentBytes && (
          <div className="flex items-center gap-0.5 pr-2 mr-1 border-r border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={undo}
              disabled={undoStack.length === 0}
              className="p-1.5 rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={redoStack.length === 0}
              className="p-1.5 rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setActiveModal('merge')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Combine className="w-3.5 h-3.5 text-[#6a5fc1]" />
          <span>Merge PDF</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('split')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Scissors className="w-3.5 h-3.5 text-[#fa7faa]" />
          <span>Split PDF</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('compress')}
          className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 text-[#422082] dark:text-[#c2ef4e]" />
          <span>Compress PDF</span>
        </button>

        {!documentBytes && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <PencilSimpleLine className="w-3.5 h-3.5 text-[#6a5fc1]" />
            <span>Edit PDF</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveModal('signature')}
          className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <PenNib className="w-3.5 h-3.5 text-[#422082] dark:text-[#c2ef4e]" />
          <span>Sign PDF</span>
        </button>

        {/* All Tools Mega-Dropdown */}
        <div ref={toolsMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowToolsMenu(!showToolsMenu)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              showToolsMenu
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            <span>All Tools</span>
            <ChevronDown
              className={`w-3.5 h-3.5 opacity-60 transition-transform duration-150 ${
                showToolsMenu ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showToolsMenu && (
            <div className="absolute top-11 left-1/2 -translate-x-1/2 w-[560px] max-w-[92vw] bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-[12px] p-4 shadow-2xl z-50 animate-popover">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {TOOL_GROUPS.map((group) => (
                  <div key={group.title} className="space-y-2">
                    <div className="px-2 font-mono-code text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {group.title}
                    </div>
                    <div className="space-y-0.5">
                      {group.items
                        .filter((item) => !item.requiresDoc || Boolean(documentBytes))
                        .map((item) => (
                          <button
                            key={String(item.id)}
                            type="button"
                            onClick={() => {
                              setActiveModal(item.id);
                              setShowToolsMenu(false);
                            }}
                            className="w-full flex items-start gap-2 p-2 rounded-[8px] hover:bg-[var(--surface-elevated)] transition-colors text-left cursor-pointer"
                          >
                            <span className="mt-0.5 shrink-0">{item.icon}</span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)] leading-tight">
                                {item.label}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">
                                {item.desc}
                              </div>
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Right: Search, Theme, Inspector, Primary Action */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-xs text-[var(--text-muted)] transition-colors cursor-pointer"
          title="Search all PDF tools (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5" />
          <kbd className="font-mono-code text-[10px] text-[var(--text-secondary)]">Ctrl+K</kbd>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-[8px] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Midnight Violet Dark Mode'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#c2ef4e]" />
          ) : (
            <Moon className="w-4 h-4 text-[#422082]" />
          )}
        </button>

        {documentBytes ? (
          <>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="workspace-open-pdf-btn"
              className="btn-cap inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-[11px] uppercase transition-colors cursor-pointer shrink-0"
              title="Open or import a new PDF from device"
            >
              <Upload className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
              <span>Open PDF</span>
            </button>

            <button
              type="button"
              onClick={onToggleInspector}
              className={`hidden lg:flex p-2 rounded-[8px] transition-colors cursor-pointer ${
                isInspectorOpen
                  ? 'bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]'
              }`}
              title="Toggle Properties Inspector"
            >
              <PanelRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('export')}
              className="btn-cap inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-[12px] uppercase shadow-sm transition-colors cursor-pointer"
              title="Preview, Rename & Export PDF (Ctrl+S)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-cap inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-[12px] uppercase shadow-sm transition-colors cursor-pointer"
            title="Open PDF from device"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Open PDF</span>
          </button>
        )}
      </div>
    </header>
  );
};
