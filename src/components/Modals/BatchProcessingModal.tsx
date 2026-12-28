import React, { useState, useRef, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import type { 
  BatchItem, 
  BatchOperationType 
} from '../../core/batchEngine';
import { 
  processBatchPdf, 
  downloadBatchZip 
} from '../../core/batchEngine';
import { 
  X, 
  Layers, 
  Upload, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  RotateCw, 
  Hash, 
  Droplet, 
  FileCheck,
  Archive,
  Image as ImageIcon
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';

const OPERATION_LABELS: Record<BatchOperationType, string> = {
  watermark: 'Watermark',
  pageNumbers: 'Page Numbers',
  rotate: 'Page Rotation',
  flatten: 'Form Flattening',
  protect: 'Document Protection'
};

export const BatchProcessingModal: React.FC = () => {
  const { activeModal, setActiveModal } = usePDFStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const watermarkImageInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<BatchItem[]>([]);
  const [operation, setOperation] = useState<BatchOperationType>('watermark');
  
  // Watermark configs
  const [watermarkType, setWatermarkType] = useState<'text' | 'image'>('text');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkColor, setWatermarkColor] = useState('#ef4444');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.25);
  const [watermarkSize, setWatermarkSize] = useState(48);
  const [watermarkImageDataUrl, setWatermarkImageDataUrl] = useState<string | null>(null);
  const [watermarkPosition, setWatermarkPosition] = useState<'center' | 'bottom-right' | 'top-right' | 'bottom-left' | 'top-left'>('center');

  // Page Numbers configs
  const [pageNumberFormat, setPageNumberFormat] = useState<'Page {n} of {total}' | 'Page {n}' | '{n} / {total}'>('Page {n} of {total}');
  const [pageNumberPosition, setPageNumberPosition] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right'>('bottom-center');
  const [rotationAngle, setRotationAngle] = useState<90 | 180 | 270>(90);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    if (activeModal !== 'batchStudio') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'batchStudio') return null;

  const handleFilesAdded = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const newItems: BatchItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let pageCount = 0;
        try {
          const doc = await PDFDocument.load(bytes);
          pageCount = doc.getPageCount();
        } catch {
          pageCount = 1;
        }

        newItems.push({
          id: `${file.name}-${Date.now()}-${i}`,
          name: file.name,
          file,
          bytes,
          pageCount,
          status: 'pending'
        });
      }
    }

    setItems((prev) => [...prev, ...newItems]);
    setIsDone(false);
  };

  const handleWatermarkImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (typeof event.target?.result === 'string') {
          setWatermarkImageDataUrl(event.target.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    setItems([]);
    setIsDone(false);
  };

  const handleRunBatch = async () => {
    if (items.length === 0 || isProcessing) return;

    setIsProcessing(true);
    setIsDone(false);

    const updated = [...items];

    for (let i = 0; i < updated.length; i++) {
      updated[i] = { ...updated[i], status: 'processing' };
      setItems([...updated]);

      try {
        const processed = await processBatchPdf(updated[i].bytes, {
          operation,
          watermarkType,
          watermarkText,
          watermarkColor,
          watermarkOpacity,
          watermarkSize,
          watermarkImageDataUrl: watermarkImageDataUrl || undefined,
          watermarkPosition,
          pageNumberFormat,
          pageNumberPosition,
          rotationAngle
        });

        updated[i] = {
          ...updated[i],
          status: 'done',
          processedBytes: processed
        };
      } catch (err: any) {
        updated[i] = {
          ...updated[i],
          status: 'error',
          error: err?.message || 'Processing failed'
        };
      }

      setItems([...updated]);
    }

    setIsProcessing(false);
    setIsDone(true);
  };

  const handleDownloadSingle = (item: BatchItem) => {
    if (!item.processedBytes) return;
    const blob = new Blob([item.processedBytes as BlobPart], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name.replace(/\.pdf$/i, '_processed.pdf');
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    await downloadBatchZip(items, `PaperPDF_${operation}_batch.zip`);
  };

  const doneCount = items.filter((i) => i.status === 'done').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#150f23]/75 backdrop-blur-sm p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden text-[var(--text-primary)]"
      >
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 flex items-center justify-center text-[#422082] dark:text-[#c2ef4e]">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 id="batch-modal-title" className="font-display text-base font-bold">Multi-File Batch Surgery Studio</h2>
              <p className="text-xs text-[var(--text-muted)]">Batch watermark, paginate, rotate, and flatten multiple PDFs simultaneously</p>
            </div>
          </div>
          <button
            onClick={() => setActiveModal(null)}
            className="p-2 hover:bg-[var(--surface-elevated)] rounded-[8px] transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Operations & Configurations */}
          <div className="lg:col-span-4 space-y-4">
            
            {/* Operation Selector */}
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">Select Batch Action</label>
              <div className="space-y-1.5">
                {[
                  { id: 'watermark', label: 'Bulk Watermark', desc: 'Stamp text or custom logo across all pages', icon: Droplet },
                  { id: 'pageNumbers', label: 'Bulk Page Numbers', desc: 'Add clean footer or header numbering', icon: Hash },
                  { id: 'rotate', label: 'Bulk Rotate Pages', desc: 'Rotate orientation for all files', icon: RotateCw },
                  { id: 'flatten', label: 'Bulk Flatten Form Fields', desc: 'Bake annotations & forms permanently', icon: FileCheck }
                ].map((op) => {
                  const Icon = op.icon;
                  return (
                    <div
                      key={op.id}
                      onClick={() => setOperation(op.id as BatchOperationType)}
                      className={`p-3 rounded-[10px] border cursor-pointer transition-all ${
                        operation === op.id
                          ? 'bg-[#6a5fc1]/10 border-[#6a5fc1] shadow-sm'
                          : 'bg-[var(--surface-canvas)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-xs text-[var(--text-primary)]">
                        <Icon className={`w-4 h-4 ${operation === op.id ? 'text-[#422082] dark:text-[#c2ef4e]' : 'text-[var(--text-muted)]'}`} />
                        {op.label}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5 ml-6">{op.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sub Settings */}
            <div className="p-3 bg-[var(--surface-canvas)] rounded-[10px] border border-[var(--border-hairline)] space-y-3">
              {operation === 'watermark' && (
                <>
                  {/* Watermark Type Toggle */}
                  <div className="flex p-1 bg-[var(--surface-elevated)] border border-[var(--border-hairline)] rounded-[8px] gap-1">
                    <button
                      type="button"
                      onClick={() => setWatermarkType('text')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-[6px] transition-colors cursor-pointer ${
                        watermarkType === 'text'
                          ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Text Stamp
                    </button>
                    <button
                      type="button"
                      onClick={() => setWatermarkType('image')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-[6px] transition-colors cursor-pointer ${
                        watermarkType === 'image'
                          ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Logo / Image
                    </button>
                  </div>

                  {watermarkType === 'text' ? (
                    <>
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">Watermark Text</label>
                        <input
                          type="text"
                          value={watermarkText}
                          onChange={(e) => setWatermarkText(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)] font-semibold"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Color</label>
                          <input
                            type="color"
                            value={watermarkColor}
                            onChange={(e) => setWatermarkColor(e.target.value)}
                            className="w-full h-8 rounded-[6px] cursor-pointer bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Opacity ({Math.round(watermarkOpacity * 100)}%)</label>
                          <input
                            type="range"
                            min="0.05"
                            max="0.8"
                            step="0.05"
                            value={watermarkOpacity}
                            onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                            className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e] mt-2"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Size ({watermarkSize}pt)</label>
                          <input
                            type="range"
                            min="18"
                            max="96"
                            step="2"
                            value={watermarkSize}
                            onChange={(e) => setWatermarkSize(Number(e.target.value))}
                            className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e] mt-2"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Image / Logo Watermark */
                    <div className="space-y-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                          Upload Watermark Logo (PNG / JPG)
                        </label>
                        <input
                          type="file"
                          ref={watermarkImageInputRef}
                          onChange={handleWatermarkImageUpload}
                          accept="image/png,image/jpeg"
                          className="hidden"
                        />
                        {watermarkImageDataUrl ? (
                          <div className="flex items-center justify-between p-2 rounded-[8px] bg-[var(--surface-panel)] border border-[var(--border-hairline)]">
                            <div className="flex items-center gap-2">
                              <img src={watermarkImageDataUrl} alt="Logo" className="w-8 h-8 object-contain rounded border" />
                              <span className="text-[11px] text-[var(--text-primary)] font-medium">Logo selected</span>
                            </div>
                            <button
                              onClick={() => setWatermarkImageDataUrl(null)}
                              className="text-rose-500 hover:text-rose-600 p-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => watermarkImageInputRef.current?.click()}
                            className="w-full py-2.5 px-3 border border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] rounded-[8px] text-xs font-semibold text-[#422082] dark:text-[#c2ef4e] bg-[var(--surface-panel)] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4" />
                            <span>Select PNG / JPG Logo</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Position</label>
                          <select
                            value={watermarkPosition}
                            onChange={(e) => setWatermarkPosition(e.target.value as any)}
                            className="w-full px-2 py-1.5 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                          >
                            <option value="center">Center</option>
                            <option value="bottom-right">Bottom Right</option>
                            <option value="top-right">Top Right</option>
                            <option value="bottom-left">Bottom Left</option>
                            <option value="top-left">Top Left</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Opacity ({Math.round(watermarkOpacity * 100)}%)</label>
                          <input
                            type="range"
                            min="0.1"
                            max="1.0"
                            step="0.05"
                            value={watermarkOpacity}
                            onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                            className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e] mt-2"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {operation === 'pageNumbers' && (
                <>
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">Numbering Format</label>
                    <select
                      value={pageNumberFormat}
                      onChange={(e) => setPageNumberFormat(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                    >
                      <option value="Page {n} of {total}">Page X of Y (Standard)</option>
                      <option value="Page {n}">Page X</option>
                      <option value="{n} / {total}">X / Y</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">Position</label>
                    <select
                      value={pageNumberPosition}
                      onChange={(e) => setPageNumberPosition(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                    >
                      <option value="bottom-center">Bottom Center (Recommended)</option>
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="top-right">Top Right Header</option>
                    </select>
                  </div>
                </>
              )}

              {operation === 'rotate' && (
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">Rotation Angle</label>
                  <select
                    value={rotationAngle}
                    onChange={(e) => setRotationAngle(Number(e.target.value) as any)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                  >
                    <option value={90}>Rotate 90° Clockwise</option>
                    <option value={180}>Rotate 180° Flip</option>
                    <option value={270}>Rotate 270° (90° Counter-Clockwise)</option>
                  </select>
                </div>
              )}

              {operation === 'flatten' && (
                <p className="text-xs text-[var(--text-muted)]">
                  Form fields and interactive widgets in all uploaded files will be permanently merged into vector page graphics.
                </p>
              )}
            </div>
          </div>

          {/* Files List & Execution */}
          <div className="lg:col-span-8 flex flex-col space-y-4">
            
            {/* File Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] dark:hover:border-[#c2ef4e] bg-[var(--surface-canvas)] rounded-[12px] p-6 text-center cursor-pointer transition-colors group"
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => handleFilesAdded(e.target.files)}
                multiple
                accept=".pdf"
                className="hidden"
              />
              <div className="flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-[10px] bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Drop multiple PDF documents here, or <span className="text-[#422082] dark:text-[#c2ef4e] underline">browse files</span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Process up to 50 files simultaneously in local memory (Zero upload limits)
                </div>
              </div>
            </div>

            {/* File Queue List */}
            <div className="flex-1 flex flex-col bg-[var(--surface-canvas)] border border-[var(--border-hairline)] rounded-[12px] overflow-hidden min-h-[200px]">
              <div className="px-4 py-2.5 bg-[var(--surface-elevated)] border-b border-[var(--border-hairline)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Document Queue ({items.length} files)
                </span>
                {items.length > 0 && (
                  <button
                    onClick={handleClearAll}
                    disabled={isProcessing}
                    className="text-[11px] text-rose-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Clear List
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[260px]">
                {items.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)] py-8">
                    No files added to queue yet.
                  </div>
                ) : (
                  items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2.5 rounded-[10px] bg-[var(--surface-panel)] border border-[var(--border-hairline)] text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.status === 'pending' && <div className="w-2 h-2 rounded-full bg-[var(--text-muted)]" />}
                        {item.status === 'processing' && <div className="w-3.5 h-3.5 border-2 border-[#6a5fc1] border-t-transparent rounded-full animate-spin" />}
                        {item.status === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />}
                        {item.status === 'error' && <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />}
                        
                        <div className="truncate">
                          <div className="font-medium text-[var(--text-primary)] truncate">{item.name}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{item.pageCount} pages • {(item.bytes.length / 1024 / 1024).toFixed(2)} MB</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {item.status === 'done' && (
                          <button
                            onClick={() => handleDownloadSingle(item)}
                            className="p-1.5 hover:bg-emerald-500/15 text-emerald-600 dark:text-[#c2ef4e] rounded-[8px] transition-colors cursor-pointer"
                            title="Download Processed PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isProcessing && (
                          <button
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1.5 hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-rose-500 rounded-[8px] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-2">
              <div className="text-xs text-[var(--text-muted)]">
                {doneCount > 0 && `${doneCount} of ${items.length} documents completed.`}
              </div>

              <div className="flex items-center gap-2">
                {isDone && doneCount > 0 && (
                  <button
                    onClick={handleDownloadZip}
                    className="btn-cap flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#422082] hover:bg-[#6a5fc1] text-white text-xs uppercase shadow-md transition-all cursor-pointer"
                  >
                    <Archive className="w-4 h-4 text-[#c2ef4e]" /> Download All as ZIP
                  </button>
                )}

                <button
                  onClick={handleRunBatch}
                  disabled={items.length === 0 || isProcessing}
                  className="btn-cap flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] disabled:opacity-50 text-xs uppercase shadow-md transition-all cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      Processing Queue...
                    </>
                  ) : (
                    <>
                      <Layers className="w-4 h-4" /> Execute Batch {OPERATION_LABELS[operation]}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
