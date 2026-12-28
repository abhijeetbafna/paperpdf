import React, { useRef, useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { X, PenTool, Type, Upload, Check, RotateCcw } from 'lucide-react';
import type { SignatureAnnotation } from '../../types/pdf';

export const SignatureModal: React.FC = () => {
  const { setActiveModal, addAnnotation, currentPage, pageDimensions } = usePDFStore();
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw');
  
  // Draw State
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Type State
  const [typedName, setTypedName] = useState('');
  const [selectedFont, setSelectedFont] = useState<'cursive1' | 'cursive2' | 'serif'>('cursive1');

  // Upload State
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [setActiveModal]);

  // Clear Canvas
  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  useEffect(() => {
    if (tab === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    }
  }, [tab]);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (typeof event.target?.result === 'string') {
          setUploadedImage(event.target.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleApplySignature = () => {
    let signatureDataUrl = '';

    if (tab === 'draw') {
      if (!canvasRef.current || !hasDrawn) return;
      signatureDataUrl = canvasRef.current.toDataURL('image/png');
    } else if (tab === 'type') {
      if (!typedName.trim()) return;
      // Convert typed text to transparent PNG canvas
      const offscreen = document.createElement('canvas');
      offscreen.width = 400;
      offscreen.height = 120;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;
      ctx.font = selectedFont === 'cursive1' 
        ? 'italic 38px "Brush Script MT", cursive, sans-serif'
        : selectedFont === 'cursive2'
        ? 'italic 34px "Lucida Handwriting", cursive, sans-serif'
        : 'italic 32px "Georgia", serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(typedName, 20, 70);
      signatureDataUrl = offscreen.toDataURL('image/png');
    } else if (tab === 'upload') {
      if (!uploadedImage) return;
      signatureDataUrl = uploadedImage;
    }

    if (!signatureDataUrl) return;

    const pageDim = pageDimensions.find(p => p.pageNumber === currentPage);
    const targetPageIndex = Math.max(0, currentPage - 1);

    const newSignatureAnn: SignatureAnnotation = {
      id: `sig-${Date.now()}`,
      type: 'signature',
      pageIndex: targetPageIndex,
      domX: 60,
      domY: (pageDim ? pageDim.height : 792) - 180,
      width: 160,
      height: 60,
      dataUrl: signatureDataUrl,
    };

    addAnnotation(newSignatureAnn);
    setActiveModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#150f23]/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signature-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] w-full max-w-md shadow-2xl overflow-hidden flex flex-col transition-colors"
      >
        {/* Modal Header */}
        <div className="h-12 px-4 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-canvas)]">
          <div id="signature-modal-title" className="flex items-center gap-2 font-display text-sm font-bold text-[var(--text-primary)]">
            <PenTool className="w-4 h-4 text-[#6a5fc1] dark:text-[#c2ef4e]" />
            <span>Create Digital Signature</span>
          </div>
          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 pt-2">
          <button
            onClick={() => setTab('draw')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'draw'
                ? 'border-[#6a5fc1] text-[#422082] dark:text-[#c2ef4e] dark:border-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Draw</span>
          </button>
          <button
            onClick={() => setTab('type')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'type'
                ? 'border-[#6a5fc1] text-[#422082] dark:text-[#c2ef4e] dark:border-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Type</span>
          </button>
          <button
            onClick={() => setTab('upload')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'upload'
                ? 'border-[#6a5fc1] text-[#422082] dark:text-[#c2ef4e] dark:border-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Image</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {tab === 'draw' && (
            <div className="space-y-2">
              <div className="relative border border-[var(--border-strong)] rounded-[8px] overflow-hidden bg-white">
                <canvas
                  ref={canvasRef}
                  width={380}
                  height={150}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="cursor-crosshair w-full block"
                />
                <div className="absolute bottom-2 left-4 right-4 border-b border-[#e5e7eb] pointer-events-none" />
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-[var(--text-muted)]">Sign with mouse or stylus</span>
                <button
                  onClick={clearCanvas}
                  className="flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Clear
                </button>
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1">
                  Your Full Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Jonathan Vance"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  className="w-full bg-[var(--surface-canvas)] border border-[var(--border-strong)] rounded-[6px] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#6a5fc1] focus:ring-2 focus:ring-[#9dc1f5]/50"
                />
              </div>

              {typedName && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                    Select Style
                  </span>
                  <div className="space-y-2">
                    {[
                      { id: 'cursive1', font: 'italic 28px "Brush Script MT", cursive' },
                      { id: 'cursive2', font: 'italic 24px "Lucida Handwriting", cursive' },
                      { id: 'serif', font: 'italic 24px "Georgia", serif' },
                    ].map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setSelectedFont(item.id as any)}
                        style={{ font: item.font }}
                        className={`p-3 rounded-[8px] border bg-white text-[#1f1633] cursor-pointer transition-all ${
                          selectedFont === item.id ? 'ring-2 ring-[#6a5fc1] border-[#6a5fc1]' : 'border-[#cfcfdb]'
                        }`}
                      >
                        {typedName}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'upload' && (
            <div>
              <label className="border-2 border-dashed border-[var(--border-strong)] hover:border-[#6a5fc1] dark:hover:border-[#c2ef4e] bg-[var(--surface-canvas)] rounded-[8px] p-6 flex flex-col items-center justify-center cursor-pointer transition-colors">
                <input
                  type="file"
                  accept="image/png, image/jpeg"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <Upload className="w-8 h-8 text-[var(--text-muted)] mb-2" />
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Select signature PNG or JPG
                </span>
                <span className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  Transparent PNG recommended
                </span>
              </label>

              {uploadedImage && (
                <div className="mt-3 p-2 bg-white border border-[var(--border-strong)] rounded-[8px] flex items-center justify-center h-24">
                  <img
                    src={uploadedImage}
                    alt="Preview"
                    className="max-h-full object-contain"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="h-14 px-4 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-end gap-2">
          <button
            onClick={() => setActiveModal(null)}
            className="px-3 py-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleApplySignature}
            className="btn-cap flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase shadow-sm transition-all cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Place Signature</span>
          </button>
        </div>
      </div>
    </div>
  );
};
