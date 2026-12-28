import React, { useRef } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import {
  UploadSimple as Upload,
  FileText,
  Receipt as Sparkles,
  ArrowsClockwise as RefreshCw,
} from '@phosphor-icons/react';

interface ModalDocumentDropzoneProps {
  title?: string;
  subtitle?: string;
  onDocumentLoaded?: (bytes: Uint8Array, name: string) => void;
  onFileLoaded?: (file: File, bytes: Uint8Array) => void;
  compact?: boolean;
}

export const ModalDocumentDropzone: React.FC<ModalDocumentDropzoneProps> = ({
  title = 'Upload PDF Document',
  subtitle = 'Drop your PDF here or browse files from your computer',
  onDocumentLoaded,
  onFileLoaded,
  compact = false
}) => {
  const { documentBytes, fileName, loadDocument, loadSampleDocument, isLoading, loadingMessage } = usePDFStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result instanceof ArrayBuffer) {
          const bytes = new Uint8Array(event.target.result);
          loadDocument(bytes, file.name);
          onDocumentLoaded?.(bytes, file.name);
          onFileLoaded?.(file, bytes);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  // If already loaded in compact mode (e.g. Header bar inside a modal)
  if (documentBytes && compact) {
    return (
      <div className="flex items-center justify-between p-2.5 rounded-[10px] bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-[6px] bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center shrink-0">
            <FileText className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-[var(--text-primary)] truncate">
            {fileName || 'Loaded Document'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[var(--surface-panel)] border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] text-[var(--text-primary)] font-medium transition-colors shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3 text-[var(--text-muted)]" />
          <span>Change PDF</span>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleInputChange}
            accept=".pdf"
            className="hidden"
          />
        </button>
      </div>
    );
  }

  // Large Dropzone when no document is loaded
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
      className="border-2 border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] dark:hover:border-[#c2ef4e] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] rounded-[12px] p-6 sm:p-8 cursor-pointer transition-all text-center group relative overflow-hidden shadow-sm"
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleInputChange}
        accept=".pdf"
        className="hidden"
      />

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-4 space-y-3">
          <div className="w-8 h-8 border-2 border-[#6a5fc1]/30 border-t-[#6a5fc1] dark:border-t-[#c2ef4e] rounded-full animate-spin" />
          <span className="text-xs font-medium text-[var(--text-secondary)] animate-pulse">
            {loadingMessage || 'Processing document...'}
          </span>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-3">
          <div className="w-12 h-12 rounded-[12px] bg-[var(--surface-panel)] border border-[var(--border-strong)] flex items-center justify-center text-[#6a5fc1] dark:text-[#c2ef4e] group-hover:scale-110 transition-transform shadow-sm">
            <Upload className="w-5 h-5" />
          </div>

          <div className="space-y-1">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {title}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              {subtitle}
            </div>
          </div>

          {/* Sample Document Fast Action */}
          <div className="pt-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                loadSampleDocument();
              }}
              className="btn-cap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-xs uppercase text-[var(--text-primary)] transition-colors shadow-sm cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
              <span>Try Sample Commercial Invoice (1-Click Test)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
