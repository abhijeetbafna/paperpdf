import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { mergeMultiplePDFs } from '../../core/pdfEngine';
import { X, Upload, FileText, ArrowUp, ArrowDown, Trash2, Combine } from 'lucide-react';

export const MergeModal: React.FC = () => {
  const { setActiveModal } = usePDFStore();
  const [files, setFiles] = useState<{ id: string; name: string; size: number; bytes: Uint8Array }[]>([]);
  const [isMerging, setIsMerging] = useState(false);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [setActiveModal]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = Array.from(e.target.files || []);
    uploadedFiles.forEach(file => {
      if (file.type === 'application/pdf') {
        const reader = new FileReader();
        reader.onload = (event) => {
          if (event.target?.result instanceof ArrayBuffer) {
            setFiles(prev => [
              ...prev,
              {
                id: `file-${Date.now()}-${Math.random()}`,
                name: file.name,
                size: file.size,
                bytes: new Uint8Array(event.target!.result as ArrayBuffer),
              }
            ]);
          }
        };
        reader.readAsArrayBuffer(file);
      }
    });
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= files.length) return;
    const newFiles = [...files];
    const temp = newFiles[index];
    newFiles[index] = newFiles[targetIdx];
    newFiles[targetIdx] = temp;
    setFiles(newFiles);
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const handleMergeAndDownload = async () => {
    if (files.length < 2) {
      alert('Please add at least 2 PDF files to merge.');
      return;
    }
    setIsMerging(true);
    try {
      const mergedBytes = await mergeMultiplePDFs(files.map(f => f.bytes));
      const blob = new Blob([mergedBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `merged-document-${Date.now()}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setIsMerging(false);
      setActiveModal(null);
    } catch (err) {
      console.error('Merge failed:', err);
      alert('Failed to merge documents.');
      setIsMerging(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#150f23]/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh] transition-colors"
      >
        {/* Modal Header */}
        <div className="h-12 px-4 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-canvas)]">
          <div id="merge-modal-title" className="flex items-center gap-2 font-display text-sm font-bold text-[var(--text-primary)]">
            <Combine className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />
            <span>Merge PDF Documents</span>
          </div>
          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {/* File Dropper */}
          <label className="border-2 border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] dark:hover:border-[#c2ef4e] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] rounded-[10px] p-6 flex flex-col items-center justify-center cursor-pointer transition-colors group">
            <input
              type="file"
              multiple
              accept=".pdf"
              onChange={handleFileInput}
              className="hidden"
            />
            <Upload className="w-8 h-8 text-[var(--text-muted)] group-hover:text-[#6a5fc1] dark:group-hover:text-[#c2ef4e] mb-2 transition-colors" />
            <span className="text-xs font-medium text-[var(--text-primary)]">
              Click to select or drop multiple PDFs
            </span>
            <span className="text-[10px] text-[var(--text-muted)] mt-0.5">
              100% processed in browser. No file size limits.
            </span>
          </label>

          {/* Files Queue */}
          {files.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                Files Queue ({files.length})
              </span>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {files.map((file, idx) => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between bg-[var(--surface-canvas)] border border-[var(--border-hairline)] rounded-[8px] p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-[4px] bg-[var(--surface-elevated)] flex items-center justify-center font-mono text-[11px] text-[var(--text-secondary)] shrink-0">
                        {idx + 1}
                      </span>
                      <FileText className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e] shrink-0" />
                      <span className="text-[var(--text-primary)] font-medium truncate max-w-[220px]">
                        {file.name}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                        {(file.size / 1024).toFixed(0)} KB
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveFile(idx, 'up')}
                        disabled={idx === 0}
                        className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] disabled:opacity-20 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => moveFile(idx, 'down')}
                        disabled={idx === files.length - 1}
                        className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] disabled:opacity-20 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => removeFile(file.id)}
                        className="p-1 rounded-[6px] text-rose-500 hover:bg-rose-500/15 ml-1 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="h-14 px-4 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between">
          <span className="text-xs text-[var(--text-muted)]">
            {files.length} document{files.length === 1 ? '' : 's'} queued
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveModal(null)}
              className="px-3 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleMergeAndDownload}
              disabled={files.length < 2 || isMerging}
              className="btn-cap flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-sm transition-all disabled:opacity-40 cursor-pointer"
            >
              {isMerging ? (
                <span>Merging...</span>
              ) : (
                <>
                  <Combine className="w-3.5 h-3.5" />
                  <span>Merge & Download</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
