import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Lightning as Zap,
  Hash,
  Lock,
  FileXls as FileSpreadsheet,
  DownloadSimple as Download,
  Receipt as Sparkles,
  Sun,
  Moon,
  House as Home,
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

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(() => {
    const selectTool = (tool: ToolMode) => () => {
      setActiveTool(tool);
      onClose();
    };
    const openModal = (modal: ActiveModalType) => () => {
      setActiveModal(modal);
      onClose();
    };

    return [
      // Document & View
      {
        id: 'sample-doc',
        label: 'Load Sample Commercial Invoice',
        description: 'Open a multi-element vector invoice for testing',
        category: 'Document & View',
        icon: <Sparkles className="w-4 h-4 text-amber-500" />,
        action: () => {
          loadSampleDocument();
          onClose();
        },
      },
      {
        id: 'export-pdf',
        label: 'Export & Download PDF',
        description: 'Save modified PDF locally with all edits',
        category: 'Document & View',
        shortcut: 'Ctrl+S',
        requiresDoc: true,
        icon: <Download className="w-4 h-4 text-blue-500" />,
        action: () => {
          exportPDF();
          onClose();
        },
      },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to Warm Paper (Light)' : 'Switch to Obsidian Ink (Dark)',
        description: 'Toggle studio color theme',
        category: 'Document & View',
        icon: theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />,
        action: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'zoom-100',
        label: 'Zoom to 100%',
        description: 'Reset document zoom to actual size',
        category: 'Document & View',
        requiresDoc: true,
        icon: <Search className="w-4 h-4 text-zinc-400" />,
        action: () => {
          setZoom(1.0);
          onClose();
        },
      },
      {
        id: 'close-doc',
        label: 'Return to Studio Home',
        description: 'Close current document and return to landing hub',
        category: 'Document & View',
        requiresDoc: true,
        icon: <Home className="w-4 h-4 text-zinc-400" />,
        action: () => {
          resetWorkspace();
          onClose();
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
        icon: <MousePointer2 className="w-4 h-4 text-blue-500" />,
        action: selectTool('select'),
      },
      {
        id: 'tool-edit-text',
        label: 'Edit Existing PDF Text',
        description: 'Click any text in the PDF to modify it in-place',
        category: 'Canvas Tools',
        shortcut: 'E',
        requiresDoc: true,
        icon: <Edit3 className="w-4 h-4 text-indigo-500" />,
        action: selectTool('edit-text'),
      },
      {
        id: 'tool-add-text',
        label: 'Add Text Box',
        description: 'Place new formatted text anywhere on the page',
        category: 'Canvas Tools',
        shortcut: 'T',
        requiresDoc: true,
        icon: <Type className="w-4 h-4 text-blue-500" />,
        action: selectTool('add-text'),
      },
      {
        id: 'tool-form-field',
        label: 'Insert AcroForm Field',
        description: 'Place interactive text inputs, checkboxes, or dropdowns',
        category: 'Canvas Tools',
        requiresDoc: true,
        icon: <CheckSquare className="w-4 h-4 text-amber-500" />,
        action: selectTool('form-field'),
      },
      {
        id: 'tool-highlight',
        label: 'Highlight',
        description: 'Freehand or rectangular text highlighter',
        category: 'Canvas Tools',
        shortcut: 'H',
        requiresDoc: true,
        icon: <Highlighter className="w-4 h-4 text-yellow-500" />,
        action: selectTool('highlight'),
      },
      {
        id: 'tool-draw',
        label: 'Freehand Ink Draw',
        description: 'Sketch or sign with smooth vector ink',
        category: 'Canvas Tools',
        requiresDoc: true,
        icon: <Pencil className="w-4 h-4 text-emerald-500" />,
        action: selectTool('draw'),
      },
      {
        id: 'tool-shape',
        label: 'Insert Shape',
        description: 'Rectangle, ellipse, arrow, or line',
        category: 'Canvas Tools',
        requiresDoc: true,
        icon: <Square className="w-4 h-4 text-violet-500" />,
        action: selectTool('shape'),
      },
      {
        id: 'tool-whiteout',
        label: 'Whiteout Eraser',
        description: 'Cover unwanted content with clean background mask',
        category: 'Canvas Tools',
        shortcut: 'W',
        requiresDoc: true,
        icon: <Eraser className="w-4 h-4 text-zinc-400" />,
        action: selectTool('whiteout'),
      },
      {
        id: 'tool-redact',
        label: 'Permanent Redaction',
        description: 'Black out sensitive PII & confidential text',
        category: 'Canvas Tools',
        shortcut: 'R',
        requiresDoc: true,
        icon: <ShieldAlert className="w-4 h-4 text-rose-500" />,
        action: selectTool('redact'),
      },

      // Studios & Converters
      {
        id: 'modal-diff',
        label: 'Visual PDF Diff & Redline Studio',
        description: 'Compare 2 PDFs side-by-side, swipe, heatmap, or text redline',
        category: 'Studios & Converters',
        icon: <GitCompare className="w-4 h-4 text-indigo-500" />,
        action: openModal('pdfDiff'),
      },
      {
        id: 'modal-table',
        label: 'Smart Table to Excel (.xlsx / CSV)',
        description: 'Extract structured tables from PDFs',
        category: 'Studios & Converters',
        icon: <Table className="w-4 h-4 text-emerald-500" />,
        action: openModal('tableExtractor'),
      },
      {
        id: 'modal-word',
        label: 'Word Studio (PDF ↔ .docx)',
        description: 'Convert between PDF and Microsoft Word',
        category: 'Studios & Converters',
        icon: <FileCode className="w-4 h-4 text-blue-500" />,
        action: openModal('wordConverter'),
      },
      {
        id: 'modal-ppt',
        label: 'PDF to PowerPoint (.pptx)',
        description: 'Export 16:9 presentation slides',
        category: 'Studios & Converters',
        icon: <Presentation className="w-4 h-4 text-orange-500" />,
        action: openModal('pdfToPpt'),
      },
      {
        id: 'modal-ocr',
        label: 'In-Browser OCR Studio',
        description: 'Make scanned PDFs searchable with WebAssembly Tesseract',
        category: 'Studios & Converters',
        icon: <ScanText className="w-4 h-4 text-violet-500" />,
        action: openModal('ocr'),
      },
      {
        id: 'modal-tts',
        label: 'Natural Voice Reader (TTS)',
        description: 'Listen to document pages with live sentence tracking',
        category: 'Studios & Converters',
        icon: <Volume2 className="w-4 h-4 text-sky-500" />,
        action: openModal('ttsReader'),
      },
      {
        id: 'modal-batch',
        label: 'Batch Surgery Studio',
        description: 'Bulk watermark, rotate, strip metadata & ZIP export',
        category: 'Studios & Converters',
        icon: <Layers className="w-4 h-4 text-emerald-500" />,
        action: openModal('batchStudio'),
      },
      {
        id: 'modal-barcode',
        label: 'QR & Barcode Studio',
        description: 'Generate vector QR, Code 128, EAN-13 & stamp on PDF',
        category: 'Studios & Converters',
        icon: <QrCode className="w-4 h-4 text-purple-500" />,
        action: openModal('barcodeGenerator'),
      },
      {
        id: 'modal-signature',
        label: 'Digital Signature Pad',
        description: 'Draw, type, or upload a signature',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <PenTool className="w-4 h-4 text-blue-500" />,
        action: openModal('signature'),
      },
      {
        id: 'modal-merge',
        label: 'Merge PDFs',
        description: 'Combine multiple PDF documents into one',
        category: 'Studios & Converters',
        icon: <Combine className="w-4 h-4 text-blue-500" />,
        action: openModal('merge'),
      },
      {
        id: 'modal-split',
        label: 'Split & Extract Pages',
        description: 'Extract page ranges into separate files',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Scissors className="w-4 h-4 text-amber-500" />,
        action: openModal('split'),
      },
      {
        id: 'modal-organize',
        label: 'Organize Pages Grid',
        description: 'Reorder, rotate, or delete pages visually',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <LayoutGrid className="w-4 h-4 text-indigo-500" />,
        action: openModal('organize'),
      },
      {
        id: 'modal-compress',
        label: 'Compress PDF',
        description: 'Reduce file size for sharing',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Zap className="w-4 h-4 text-emerald-500" />,
        action: openModal('compress'),
      },
      {
        id: 'modal-page-numbers',
        label: 'Add Page Numbers',
        description: 'Stamp formatted page numbers across document',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Hash className="w-4 h-4 text-zinc-400" />,
        action: openModal('pageNumbers'),
      },
      {
        id: 'modal-protect',
        label: 'Protect & Encrypt PDF',
        description: 'Password-protect or restrict permissions',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <Lock className="w-4 h-4 text-rose-500" />,
        action: openModal('protect'),
      },
      {
        id: 'modal-pdf-to-img',
        label: 'PDF to Images (PNG / JPG / WebP)',
        description: 'Render high-DPI page images',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <ImageIcon className="w-4 h-4 text-pink-500" />,
        action: openModal('pdfToImages'),
      },
      {
        id: 'modal-img-to-pdf',
        label: 'Images to PDF',
        description: 'Combine JPG/PNG images into a single PDF',
        category: 'Studios & Converters',
        icon: <FileUp className="w-4 h-4 text-pink-500" />,
        action: openModal('imagesToPdf'),
      },
      {
        id: 'modal-form-responses',
        label: 'Export Form Responses (JSON / CSV)',
        description: 'Collect AcroForm field values',
        category: 'Studios & Converters',
        requiresDoc: true,
        icon: <FileSpreadsheet className="w-4 h-4 text-emerald-500" />,
        action: openModal('formResponses'),
      },
    ];
  }, [documentBytes, theme, setActiveTool, setActiveModal, loadSampleDocument, exportPDF, toggleTheme, setZoom, resetWorkspace, onClose]);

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
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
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
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden animate-popover"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, studios, converters, or actions..."
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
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
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700/70 flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate">{item.label}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {item.description}
                    </p>
                  </div>
                  {item.shortcut && (
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 shrink-0">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center justify-between text-[11px] text-zinc-500">
          <div className="flex items-center gap-3">
            <span><kbd className="font-mono">↑↓</kbd> Navigate</span>
            <span><kbd className="font-mono">Enter</kbd> Run</span>
            <span><kbd className="font-mono">Esc</kbd> Close</span>
          </div>
          <span className="font-mono text-[10px]">100% Local Execution</span>
        </div>
      </div>
    </div>
  );
};
