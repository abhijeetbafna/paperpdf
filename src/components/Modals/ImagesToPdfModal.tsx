import React, { useState, useRef, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { convertImagesToPdf, type ImageToPdfItem, type ImageToPdfOptions } from '../../core/converterEngine';
import { 
  X, 
  UploadCloud, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  FileText, 
  Sparkles, 
  Loader2, 
  Check, 
  Sliders 
} from 'lucide-react';

export const ImagesToPdfModal: React.FC = () => {
  const { activeModal, setActiveModal, loadDocument } = usePDFStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [images, setImages] = useState<ImageToPdfItem[]>([]);
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter' | 'legal'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [margin, setMargin] = useState<number>(15); // pt
  const [isConverting, setIsConverting] = useState(false);
  const [successStatus, setSuccessStatus] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'imagesToPdf') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'imagesToPdf') return null;

  const handleFilesAdded = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const newItems: Promise<ImageToPdfItem>[] = Array.from(files).map((file) => {
      return new Promise<ImageToPdfItem>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          const img = new Image();
          img.onload = () => {
            resolve({
              id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
              file,
              dataUrl,
              name: file.name,
              width: img.naturalWidth || 800,
              height: img.naturalHeight || 600,
              size: file.size,
            });
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      });
    });

    Promise.all(newItems).then((loaded) => {
      setImages((prev) => [...prev, ...loaded]);
    });
  };

  const moveImage = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    const copy = [...images];
    const item = copy.splice(index, 1)[0];
    copy.splice(targetIndex, 0, item);
    setImages(copy);
  };

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleGeneratePdf = async (action: 'open' | 'download') => {
    if (images.length === 0) return;
    setIsConverting(true);
    setSuccessStatus(null);

    try {
      const options: ImageToPdfOptions = {
        pageSize,
        orientation,
        margin,
      };

      const pdfBytes = await convertImagesToPdf(images, options);
      const outputFilename = `combined_images_${Date.now()}.pdf`;

      if (action === 'download') {
        const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = outputFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setSuccessStatus('PDF downloaded successfully!');
      } else {
        // Load into PaperPDF workspace
        await loadDocument(pdfBytes, outputFilename);
        setActiveModal(null);
      }
    } catch (err) {
      console.error('Image to PDF generation failed:', err);
      setSuccessStatus('Generation failed. Please try again.');
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#150f23]/75 backdrop-blur-sm animate-fade-in select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="images-to-pdf-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl max-w-3xl w-full flex flex-col max-h-[92vh] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 id="images-to-pdf-modal-title" className="font-display text-base font-bold tracking-tight">Convert Images to PDF</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Combine JPG, PNG, WebP, SVG images into a unified PDF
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

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* File Upload / Drop Area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesAdded(e.dataTransfer.files);
            }}
            className="border-2 border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] dark:hover:border-[#c2ef4e] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] rounded-[10px] p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors group"
          >
            <UploadCloud className="w-8 h-8 text-[var(--text-muted)] group-hover:text-[#6a5fc1] dark:group-hover:text-[#c2ef4e] transition-colors mb-2" />
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Click or drag & drop images here
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Supports PNG, JPG, WebP, SVG, GIF (Multi-selection enabled)
            </p>
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => handleFilesAdded(e.target.files)}
              multiple
              accept="image/*"
              className="hidden"
            />
          </div>

          {/* Sizing & Layout Controls */}
          <div className="p-4 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] space-y-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Sliders className="w-3.5 h-3.5" />
              <span>Layout & Sizing Configuration</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Page Size */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Page Dimensions
                </label>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as any)}
                  className="w-full text-xs font-medium px-2.5 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5]"
                >
                  <option value="a4">Standard A4 (595 × 842 pt)</option>
                  <option value="letter">US Letter (612 × 792 pt)</option>
                  <option value="legal">US Legal (612 × 1008 pt)</option>
                  <option value="fit">Auto-Fit (Match Image Size)</option>
                </select>
              </div>

              {/* Orientation */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Orientation
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as any)}
                  disabled={pageSize === 'fit'}
                  className="w-full text-xs font-medium px-2.5 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5] disabled:opacity-40"
                >
                  <option value="auto">Auto (Match Image Ratio)</option>
                  <option value="portrait">Force Portrait</option>
                  <option value="landscape">Force Landscape</option>
                </select>
              </div>

              {/* Margin */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Page Margins
                </label>
                <div className="flex gap-1">
                  {[
                    { val: 0, label: '0 mm' },
                    { val: 15, label: '5 mm' },
                    { val: 30, label: '10 mm' },
                  ].map((m) => (
                    <button
                      key={m.val}
                      type="button"
                      onClick={() => setMargin(m.val)}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-[6px] border transition-all cursor-pointer ${
                        margin === m.val
                          ? 'border-[#6a5fc1] bg-[#6a5fc1]/10 text-[#422082] dark:text-[#c2ef4e] font-bold'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Image List & Order */}
          {images.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-secondary)]">
                  Page Sequence ({images.length} pages)
                </span>
                <button
                  type="button"
                  onClick={() => setImages([])}
                  className="text-xs text-rose-500 hover:text-rose-600 font-semibold cursor-pointer"
                >
                  Clear All
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-56 overflow-y-auto p-2 bg-[var(--surface-canvas)] rounded-[10px] border border-[var(--border-hairline)]">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="group relative rounded-[8px] overflow-hidden border border-[var(--border-hairline)] bg-[var(--surface-panel)] shadow-sm flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-white flex items-center justify-center overflow-hidden relative">
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-[4px] bg-[#150f23]/85 text-white font-mono text-[10px] font-bold">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="p-1.5 bg-[var(--surface-panel)] border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px]">
                      <span className="truncate max-w-[80px] font-medium text-[var(--text-primary)]" title={img.name}>
                        {img.name}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 'up')}
                          disabled={idx === 0}
                          className="p-0.5 rounded hover:bg-[var(--surface-elevated)] disabled:opacity-20 text-[var(--text-secondary)] cursor-pointer"
                          title="Move earlier"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 'down')}
                          disabled={idx === images.length - 1}
                          className="p-0.5 rounded hover:bg-[var(--surface-elevated)] disabled:opacity-20 text-[var(--text-secondary)] cursor-pointer"
                          title="Move later"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(img.id)}
                          className="p-0.5 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                          title="Remove image"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {successStatus && (
            <div className="p-3 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-[#c2ef4e] text-xs font-semibold flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{successStatus}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            {images.length} image{images.length === 1 ? '' : 's'} selected
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="px-4 py-2 text-xs font-semibold rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleGeneratePdf('download')}
              disabled={images.length === 0 || isConverting}
              className="flex items-center gap-1.5 px-4 py-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] rounded-[8px] text-xs font-bold transition-all disabled:opacity-40 cursor-pointer"
            >
              <span>Direct Download</span>
            </button>
            <button
              type="button"
              onClick={() => handleGeneratePdf('open')}
              disabled={images.length === 0 || isConverting}
              className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-40 cursor-pointer"
            >
              {isConverting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#c2ef4e] dark:text-[#422082]" />}
              <span>Convert & Open in Editor</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
