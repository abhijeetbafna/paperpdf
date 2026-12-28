import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePDFStore, type ActiveModalType } from '../store/pdfStore';
import type { ToolMode } from '../types/pdf';
import {
  MagnifyingGlass as Search,
  Cursor as MousePointer2,
  PencilSimpleLine as Edit3,
  TextT as Type,
  Highlighter,
  Pencil,
  Square,
  PenNib as PenTool,
  Eraser,
  ShieldWarning as ShieldAlert,
  CheckSquare,
  GitDiff as GitCompare,
  Table,
  FileDoc as FileCode,
  PresentationChart as Presentation,
  Image as ImageIcon,
  FilePlus as FileUp,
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
  FileXls as FileSpreadsheet,
  DownloadSimple as Download,
  Receipt as Sparkles,
  Sun,
  Moon,
  House as Home,
  ShieldCheck,
  UploadSimple as Upload,
  X,
} from '@phosphor-icons/react';

interface CommandItem {
  id: string;
  label: string;
  description: string;
  category: 'Canvas Tools' | 'Studios & Converters' | 'Document & View';
  shortcut?: string;
  requiresDoc?: boolean;
  icon: React.ReactNode;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const {
    documentBytes,
    setActiveTool,
    setActiveModal,
    loadSampleDocument,
    exportPDF,
    toggleTheme,
    theme,
    setZoom,
    resetWorkspace,
  } = usePDFStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = useCallback(() => {
    setQuery('');
    setSelectedIndex(0);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(() => {
    const selectTool = (tool: ToolMode) => () => {
      setActiveTool(tool);
      handleClose();
    };
    const openModal = (modal: ActiveModalType) => () => {
      setActiveModal(modal);
      handleClose();
    };

    return [
      // Document & View
      {
        id: 'open-pdf',
        label: 'Open PDF from Device',
        description: 'Import or switch to a local PDF file in your workspace',
        category: 'Document & View',
        icon: <Upload className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />,
        action: () => {
          handleClose();
          window.dispatchEvent(new CustomEvent('paperpdf:open-pdf-picker'));
        },
      },
      {
        id: 'compliance',
        label: 'Privacy, Security & Compliance Policies',
        description: 'View Privacy Policy, Security Policy, Terms of Use & Open-Source licenses',
        category: 'Document & View',
        icon: <ShieldCheck className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />,
        action: openModal('compliance'),
      },
      {
        id: 'sample-doc',
        label: 'Load Sample Commercial Invoice',
        description: 'Open a multi-element vector invoice for testing',
        category: 'Document & View',
        icon: <Sparkles className="w-4 h-4 text-[#fa7faa]" />,
        action: () => {
          loadSampleDocument();
          handleClose();
        },
      },
      {
        id: 'export-pdf',
        label: 'Export & Download PDF',
        description: 'Save modified PDF locally with all edits',
        category: 'Document & View',
        shortcut: 'Ctrl+S',
        requiresDoc: true,
        icon: <Download className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />,
        action: () => {
          exportPDF();
          handleClose();
        },
      },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Midnight Violet Dark Mode',
        description: 'Toggle studio color theme',
        category: 'Document & View',
        icon: theme === 'dark' ? <Sun className="w-4 h-4 text-[#c2ef4e]" /> : <Moon className="w-4 h-4 text-[#422082]" />,
        action: () => {
          toggleTheme();
          handleClose();
        },
      },
      {
        id: 'zoom-100',
        label: 'Zoom to 100%',
        description: 'Reset document zoom to actual size',
        category: 'Document & View',
        requiresDoc: true,
        icon: <Search className="w-4 h-4 text-[var(--text-muted)]" />,
        action: () => {
          setZoom(1.0);
          handleClose();
        },
      },
      {
        id: 'close-doc',
        label: 'Return to Studio Home',
        description: 'Close current document and return to landing hub',
        category: 'Document & View',
        requiresDoc: true,
        icon: <Home className="w-4 h-4 text-[var(--text-muted)]" />,
        action: () => {
          resetWorkspace();
          handleClose();
        },
      },

      // Canvas Tools
      {
        id: 'tool-select',
        label: 'Select & Move Tool',
        description: 'Select, move, or resize annotations',
        category: 'Canvas Tools',
        shortcut: 'V',
        requiresDoc: true,
        icon: <MousePointer2 className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />,
        action: selectTool('select'),
      },
      {
        id: 'tool-edit-text',
        label: 'Edit Existing PDF Text',
        description: 'Click any text in the PDF to modify it in-place',
        category: 'Canvas Tools',
        shortcut: 'E',
        requiresDoc: true,
        icon: <Edit3 className="w-4 h-4 text-[#6a5fc1]" />,
        action: selectTool('edit-text'),
      },
      {
        id: 'tool-add-text',
        label: 'Add Text Box',
        description: 'Place new formatted text anywhere on the page',
        category: 'Canvas Tools',
        shortcut: 'T',
        requiresDoc: true,
        icon: <Type className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: selectTool('add-text'),
      },
      {
        id: 'tool-form-field',
        label: 'Insert AcroForm Field',
        description: 'Place interactive text inputs, checkboxes, or dropdowns',
        category: 'Canvas Tools',
        requiresDoc: true,
        icon: <CheckSquare className="w-4 h-4 text-[#fa7faa]" />,
        action: selectTool('form-field'),
      },
      {
        id: 'tool-highlight',
        label: 'Highlight',
        description: 'Freehand or rectangular text highlighter',
        category: 'Canvas Tools',
        shortcut: 'H',
        requiresDoc: true,
        icon: <Highlighter className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />,
        action: selectTool('highlight'),
      },
      {
        id: 'tool-draw',
        label: 'Freehand Ink Draw',
        description: 'Sketch or sign with smooth vector ink',
        category: 'Canvas Tools',
        requiresDoc: true,
        icon: <Pencil className="w-4 h-4 text-[#6a5fc1]" />,
        action: selectTool('draw'),
      },
      {
        id: 'tool-shape',
        label: 'Insert Shape',
        description: 'Rectangle, ellipse, arrow, or line',
        category: 'Canvas Tools',
        requiresDoc: true,
        icon: <Square className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: selectTool('shape'),
      },
      {
        id: 'tool-whiteout',
        label: 'Whiteout Eraser',
        description: 'Cover unwanted content with clean background mask',
        category: 'Canvas Tools',
        shortcut: 'W',
        requiresDoc: true,
        icon: <Eraser className="w-4 h-4 text-[var(--text-muted)]" />,
        action: selectTool('whiteout'),
      },
      {
        id: 'tool-redact',
        label: 'Permanent Redaction',
        description: 'Black out sensitive PII & confidential text',
        category: 'Canvas Tools',
        shortcut: 'R',
        requiresDoc: true,
        icon: <ShieldAlert className="w-4 h-4 text-[#fa7faa]" />,
        action: selectTool('redact'),
      },

      // Studios & Converters
      {
        id: 'modal-diff',
        label: 'Visual PDF Diff & Redline Studio',
        description: 'Compare 2 PDFs side-by-side, swipe, heatmap, or text redline',
        category: 'Studios & Converters',
        icon: <GitCompare className="w-4 h-4 text-[#6a5fc1]" />,
        action: openModal('pdfDiff'),
      },
      {
        id: 'modal-table',
        label: 'Smart Table to Excel (.xlsx / CSV)',
        description: 'Extract structured tables from PDFs',
        category: 'Studios & Converters',
        icon: <Table className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: openModal('tableExtractor'),
      },
      {
        id: 'modal-word',
        label: 'Word Studio (PDF ↔ .docx)',
        description: 'Convert between PDF and Microsoft Word',
        category: 'Studios & Converters',
        icon: <FileCode className="w-4 h-4 text-[#6a5fc1]" />,
        action: openModal('wordConverter'),
      },
      {
        id: 'modal-ppt',
        label: 'PDF to PowerPoint (.pptx)',
        description: 'Export 16:9 presentation slides',
        category: 'Studios & Converters',
        icon: <Presentation className="w-4 h-4 text-[#fa7faa]" />,
        action: openModal('pdfToPpt'),
      },
      {
        id: 'modal-ocr',
        label: 'In-Browser OCR Studio',
        description: 'Make scanned PDFs searchable with WebAssembly Tesseract',
        category: 'Studios & Converters',
        icon: <ScanText className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: openModal('ocr'),
      },
      {
        id: 'modal-tts',
        label: 'Natural Voice Reader (TTS)',
        description: 'Listen to document pages with live sentence tracking',
        category: 'Studios & Converters',
        icon: <Volume2 className="w-4 h-4 text-[#fa7faa]" />,
        action: openModal('ttsReader'),
      },
      {
        id: 'modal-batch',
        label: 'Batch Surgery Studio',
        description: 'Bulk watermark, rotate, strip metadata & ZIP export',
        category: 'Studios & Converters',
        icon: <Layers className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: openModal('batchStudio'),
      },
      {
        id: 'modal-barcode',
        label: 'QR & Barcode Studio',
        description: 'Generate vector QR, Code 128, EAN-13 & stamp on PDF',
        category: 'Studios & Converters',
        icon: <QrCode className="w-4 h-4 text-[#6a5fc1]" />,
        action: openModal('barcodeGenerator'),
      },
      {
        id: 'modal-signature',
        label: 'Digital Signature Pad',
        description: 'Draw, type, or upload a signature',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <PenTool className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: openModal('signature'),
      },
      {
        id: 'modal-merge',
        label: 'Merge PDFs',
        description: 'Combine multiple PDF documents into one',
        category: 'Studios & Converters',
        icon: <Combine className="w-4 h-4 text-[#6a5fc1]" />,
        action: openModal('merge'),
      },
      {
        id: 'modal-split',
        label: 'Split & Extract Pages',
        description: 'Extract page ranges into separate files',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Scissors className="w-4 h-4 text-[#fa7faa]" />,
        action: openModal('split'),
      },
      {
        id: 'modal-organize',
        label: 'Organize Pages Grid',
        description: 'Reorder, rotate, or delete pages visually',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <LayoutGrid className="w-4 h-4 text-[#6a5fc1]" />,
        action: openModal('organize'),
      },
      {
        id: 'modal-compress',
        label: 'Compress PDF',
        description: 'Reduce file size for sharing',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Zap className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: openModal('compress'),
      },
      {
        id: 'modal-page-numbers',
        label: 'Add Page Numbers',
        description: 'Stamp formatted page numbers across document',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Hash className="w-4 h-4 text-[#79628c]" />,
        action: openModal('pageNumbers'),
      },
      {
        id: 'modal-protect',
        label: 'Protect & Encrypt PDF',
        description: 'Password-protect or restrict permissions',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Lock className="w-4 h-4 text-[#fa7faa]" />,
        action: openModal('protect'),
      },
      {
        id: 'modal-pdf-to-img',
        label: 'PDF to Images (PNG / JPG / WebP)',
        description: 'Render high-DPI page images',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <ImageIcon className="w-4 h-4 text-[#6a5fc1]" />,
        action: openModal('pdfToImages'),
      },
      {
        id: 'modal-img-to-pdf',
        label: 'Images to PDF',
        description: 'Combine JPG/PNG images into a single PDF',
        category: 'Studios & Converters',
        icon: <FileUp className="w-4 h-4 text-[#fa7faa]" />,
        action: openModal('imagesToPdf'),
      },
      {
        id: 'modal-form-responses',
        label: 'Export Form Responses (JSON / CSV)',
        description: 'Collect AcroForm field values',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <FileSpreadsheet className="w-4 h-4 text-[#422082] dark:text-[#c2ef4e]" />,
        action: openModal('formResponses'),
      },
    ];
  }, [theme, setActiveTool, setActiveModal, loadSampleDocument, exportPDF, toggleTheme, setZoom, resetWorkspace, handleClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commands.filter((cmd) => {
      if (cmd.requiresDoc && !documentBytes) return false;
      if (!q) return true;
      return (
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q)
      );
    });
  }, [commands, query, documentBytes]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filtered, selectedIndex, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-[#150f23]/75 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        className="w-full max-w-xl bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl overflow-hidden animate-popover"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/50">
          <Search className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search tools, studios, converters, or actions..."
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command palette"
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No matching tools or studios found for "{query}"
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.action}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-left border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#6a5fc1]/15 dark:bg-[#6a5fc1]/25 border-[#6a5fc1]/45 text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="w-8 h-8 rounded-[8px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate text-[var(--text-primary)]">
                        {item.label}
                      </span>
                      <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-[var(--text-muted)] shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                      {item.description}
                    </p>
                  </div>
                  {item.shortcut && (
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono-code rounded-[4px] bg-[var(--surface-canvas)] border border-[var(--border-strong)] text-[var(--text-secondary)] shrink-0">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span><kbd className="font-mono-code">↑↓</kbd> Navigate</span>
            <span><kbd className="font-mono-code">Enter</kbd> Run</span>
            <span><kbd className="font-mono-code">Esc</kbd> Close</span>
          </div>
          <span className="font-mono-code text-[10px] text-[#422082] dark:text-[#c2ef4e]">
            100% Local Execution
          </span>
        </div>
      </div>
    </div>
  );
};
