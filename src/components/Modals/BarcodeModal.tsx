import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import type { BarcodeType } from '../../core/barcodeEngine';
import { 
  generateBarcodeDataUrl, 
  stampBarcodeOnPdf 
} from '../../core/barcodeEngine';
import { 
  X, 
  QrCode, 
  Barcode, 
  Download, 
  Stamp, 
  CheckCircle2, 
  Wifi, 
  Globe, 
  User, 
  CreditCard,
  Copy,
  Check
} from 'lucide-react';

export const BarcodeModal: React.FC = () => {
  const { activeModal, setActiveModal, documentBytes, fileName, loadDocument, pageDimensions, currentPage } = usePDFStore();

  const [barcodeType, setBarcodeType] = useState<BarcodeType>('qr');
  const [qrPreset, setQrPreset] = useState<'url' | 'text' | 'wifi' | 'vcard' | 'upi'>('url');
  
  // Content fields
  const [content, setContent] = useState('https://paperpdf.app');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [vcardName, setVcardName] = useState('');
  const [vcardPhone, setVcardPhone] = useState('');
  const [vcardEmail, setVcardEmail] = useState('');
  const [upiId, setUpiId] = useState('');
  const [upiAmount, setUpiAmount] = useState('');

  // Styling
  const [fgColor, setFgColor] = useState('#000000');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [qrErrorCorrection, setQrErrorCorrection] = useState<'L' | 'M' | 'Q' | 'H'>('M');

  // Stamping options
  const [targetPage, setTargetPage] = useState(currentPage || 1);
  const [position, setPosition] = useState<'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'center'>('bottom-right');
  const [stampSize, setStampSize] = useState(100);

  // Live Preview Data URL
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isStamping, setIsStamping] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [stampSuccess, setStampSuccess] = useState(false);

  // Recalculate content string if presets change
  useEffect(() => {
    if (barcodeType !== 'qr') return;

    if (qrPreset === 'wifi') {
      if (wifiSsid) {
        setContent(`WIFI:S:${wifiSsid};T:WPA;P:${wifiPass};;`);
      }
    } else if (qrPreset === 'vcard') {
      if (vcardName) {
        setContent(`BEGIN:VCARD\nVERSION:3.0\nN:${vcardName}\nTEL:${vcardPhone}\nEMAIL:${vcardEmail}\nEND:VCARD`);
      }
    } else if (qrPreset === 'upi') {
      if (upiId) {
        setContent(`upi://pay?pa=${upiId}&pn=PaperPDF&am=${upiAmount || '0'}&cu=INR`);
      }
    }
  }, [qrPreset, wifiSsid, wifiPass, vcardName, vcardPhone, vcardEmail, upiId, upiAmount, barcodeType]);

  // Update preview
  useEffect(() => {
    let isMounted = true;
    async function update() {
      try {
        setErrorMsg(null);
        const url = await generateBarcodeDataUrl({
          type: barcodeType,
          text: content || 'Sample',
          fgColor,
          bgColor,
          qrErrorCorrection
        });
        if (isMounted) setPreviewUrl(url);
      } catch (err: any) {
        if (isMounted) setErrorMsg(err?.message || 'Invalid barcode format');
      }
    }
    update();
    return () => { isMounted = false; };
  }, [barcodeType, content, fgColor, bgColor, qrErrorCorrection]);

  useEffect(() => {
    if (activeModal !== 'barcodeGenerator') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'barcodeGenerator') return null;

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = barcodeType === 'qr' ? 'qrcode.png' : `${barcodeType}_barcode.png`;
    a.click();
  };

  const handleCopyImage = async () => {
    if (!previewUrl) return;
    try {
      const res = await fetch(previewUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleStampPdf = async () => {
    if (!documentBytes || !previewUrl) return;
    setIsStamping(true);
    setErrorMsg(null);
    try {
      const stampedBytes = await stampBarcodeOnPdf(
        documentBytes,
        previewUrl,
        targetPage - 1,
        position,
        stampSize,
        barcodeType === 'qr' ? stampSize : stampSize * 0.5
      );
      loadDocument(stampedBytes, fileName || 'document.pdf');
      setStampSuccess(true);
      setTimeout(() => {
        setStampSuccess(false);
        setActiveModal(null);
      }, 1200);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to stamp barcode onto PDF');
    } finally {
      setIsStamping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#150f23]/75 backdrop-blur-sm p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="barcode-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-[var(--text-primary)]"
      >
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 flex items-center justify-center text-[#422082] dark:text-[#c2ef4e]">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 id="barcode-modal-title" className="font-display text-base font-bold">Vector QR & Barcode Generator & Stamper</h2>
              <p className="text-xs text-[var(--text-muted)]">Generate high-DPI codes and stamp directly onto PDF pages</p>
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
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Controls Column */}
          <div className="md:col-span-7 space-y-4">
            
            {/* Code Type Selector */}
            <div className="flex p-1 bg-[var(--surface-elevated)] border border-[var(--border-hairline)] rounded-[10px] gap-1">
              <button
                onClick={() => { setBarcodeType('qr'); setContent('https://paperpdf.app'); }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-[8px] text-xs font-semibold transition-all cursor-pointer ${
                  barcodeType === 'qr'
                    ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <QrCode className="w-4 h-4" /> QR Code
              </button>
              <button
                onClick={() => { setBarcodeType('CODE128'); setContent('PAPERPDF-2026'); }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-[8px] text-xs font-semibold transition-all cursor-pointer ${
                  barcodeType !== 'qr'
                    ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Barcode className="w-4 h-4" /> 1D Barcode
              </button>
            </div>

            {/* If QR -> Sub Presets */}
            {barcodeType === 'qr' && (
              <div className="space-y-3">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {[
                    { id: 'url', label: 'URL / Link', icon: Globe },
                    { id: 'text', label: 'Plain Text', icon: QrCode },
                    { id: 'wifi', label: 'Wi-Fi Network', icon: Wifi },
                    { id: 'vcard', label: 'Contact Card', icon: User },
                    { id: 'upi', label: 'Payment / UPI', icon: CreditCard }
                  ].map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.id}
                        onClick={() => setQrPreset(p.id as any)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap transition-colors border cursor-pointer ${
                          qrPreset === p.id
                            ? 'bg-[#6a5fc1]/15 border-[#6a5fc1] text-[#422082] dark:text-[#c2ef4e]'
                            : 'bg-[var(--surface-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                {/* Preset Input Fields */}
                {qrPreset === 'url' && (
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Target Website URL</label>
                    <input
                      type="url"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="https://example.com"
                      className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5]"
                    />
                  </div>
                )}

                {qrPreset === 'text' && (
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Text Content / Message</label>
                    <textarea
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      rows={3}
                      placeholder="Enter raw text to encode..."
                      className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5] resize-none"
                    />
                  </div>
                )}

                {qrPreset === 'wifi' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Network SSID</label>
                      <input
                        type="text"
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="e.g. Office_5G"
                        className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Wi-Fi Password</label>
                      <input
                        type="password"
                        value={wifiPass}
                        onChange={(e) => setWifiPass(e.target.value)}
                        placeholder="Password"
                        className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                      />
                    </div>
                  </div>
                )}

                {qrPreset === 'vcard' && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={vcardName}
                      onChange={(e) => setVcardName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={vcardPhone}
                        onChange={(e) => setVcardPhone(e.target.value)}
                        placeholder="Phone Number"
                        className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                      />
                      <input
                        type="email"
                        value={vcardEmail}
                        onChange={(e) => setVcardEmail(e.target.value)}
                        placeholder="Email Address"
                        className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                      />
                    </div>
                  </div>
                )}

                {qrPreset === 'upi' && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="UPI ID (e.g. user@okhdfc)"
                      className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                    />
                    <input
                      type="number"
                      value={upiAmount}
                      onChange={(e) => setUpiAmount(e.target.value)}
                      placeholder="Amount (optional)"
                      className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* If 1D Barcode */}
            {barcodeType !== 'qr' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Barcode Standard</label>
                    <select
                      value={barcodeType}
                      onChange={(e) => setBarcodeType(e.target.value as BarcodeType)}
                      className="w-full px-3 py-2 text-xs rounded-[8px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                    >
                      <option value="CODE128">Code 128 (Standard Alpha-Numeric)</option>
                      <option value="EAN13">EAN-13 (13 Digit Retail)</option>
                      <option value="EAN8">EAN-8 (8 Digit Retail)</option>
                      <option value="UPC">UPC-A (12 Digit Product)</option>
                      <option value="CODE39">Code 39 (Industrial)</option>
                      <option value="ITF14">ITF-14 (Packaging)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Barcode Value / Digits</label>
                    <input
                      type="text"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Enter code"
                      className="w-full px-3 py-2 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)] font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Customization & Colors */}
            <div className="pt-2 border-t border-[var(--border-hairline)] grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Code Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={fgColor}
                    onChange={(e) => setFgColor(e.target.value)}
                    className="w-8 h-8 rounded-[6px] cursor-pointer border border-[var(--border-strong)]"
                  />
                  <span className="text-xs font-mono">{fgColor}</span>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Background</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={bgColor === 'transparent' ? '#ffffff' : bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="w-8 h-8 rounded-[6px] cursor-pointer border border-[var(--border-strong)]"
                  />
                  <button
                    onClick={() => setBgColor(bgColor === 'transparent' ? '#ffffff' : 'transparent')}
                    className={`text-[10px] px-2 py-1 rounded-[4px] border cursor-pointer ${
                      bgColor === 'transparent' ? 'bg-[#6a5fc1]/15 border-[#6a5fc1] text-[#422082] dark:text-[#c2ef4e]' : 'bg-[var(--surface-elevated)] border-[var(--border-hairline)]'
                    }`}
                  >
                    {bgColor === 'transparent' ? 'Trans' : 'Solid'}
                  </button>
                </div>
              </div>
              {barcodeType === 'qr' && (
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Error Correction</label>
                  <select
                    value={qrErrorCorrection}
                    onChange={(e) => setQrErrorCorrection(e.target.value as 'L' | 'M' | 'Q' | 'H')}
                    className="w-full px-2 py-1 text-xs rounded-[6px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
                  >
                    <option value="L">L (7% Recovery)</option>
                    <option value="M">M (15% Standard)</option>
                    <option value="Q">Q (25% High)</option>
                    <option value="H">H (30% Max)</option>
                  </select>
                </div>
              )}
            </div>

            {/* PDF Stamp Options (if document loaded or prompt to upload) */}
            {documentBytes ? (
              <div className="p-3 bg-[#6a5fc1]/10 border border-[#6a5fc1]/30 rounded-[10px] space-y-2.5">
                <div className="text-xs font-semibold text-[#422082] dark:text-[#c2ef4e] flex items-center gap-1.5">
                  <Stamp className="w-3.5 h-3.5" /> Stamp onto Loaded Document
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Target Page</label>
                    <select
                      value={targetPage}
                      onChange={(e) => setTargetPage(Number(e.target.value))}
                      className="w-full px-2 py-1 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                    >
                      {Array.from({ length: pageDimensions?.length || 1 }, (_, i) => (
                        <option key={i + 1} value={i + 1}>Page {i + 1}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Position</label>
                    <select
                      value={position}
                      onChange={(e) => setPosition(e.target.value as any)}
                      className="w-full px-2 py-1 text-xs rounded-[6px] bg-[var(--surface-panel)] border border-[var(--border-strong)]"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="top-left">Top Left</option>
                      <option value="center">Center</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Stamp Size ({stampSize}px)</label>
                    <input
                      type="range"
                      min="50"
                      max="200"
                      value={stampSize}
                      onChange={(e) => setStampSize(Number(e.target.value))}
                      className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e] cursor-pointer mt-2"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[var(--surface-canvas)] border border-[var(--border-hairline)] rounded-[10px] flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">Stamp directly onto a PDF?</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Upload a document to position & stamp this code</div>
                </div>
                <label className="btn-cap px-3 py-1.5 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase cursor-pointer transition-colors shadow-sm">
                  Upload PDF
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const reader = new FileReader();
                        reader.onload = (ev) => {
                          if (ev.target?.result instanceof ArrayBuffer) {
                            loadDocument(new Uint8Array(ev.target.result), f.name);
                          }
                        };
                        reader.readAsArrayBuffer(f);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Preview & Actions Column */}
          <div className="md:col-span-5 flex flex-col items-center justify-center p-6 bg-[var(--surface-canvas)] rounded-[12px] border border-[var(--border-hairline)]">
            <div className="w-full flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-[var(--text-muted)]">Live Vector Preview</span>
              <span className="text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-hairline)] font-mono uppercase">
                {barcodeType}
              </span>
            </div>

            {/* Render Box */}
            <div className="w-56 h-56 rounded-[10px] bg-white border border-[var(--border-strong)] p-4 flex items-center justify-center shadow-inner overflow-hidden">
              {errorMsg ? (
                <div className="text-center p-2 text-rose-500 text-xs">{errorMsg}</div>
              ) : previewUrl ? (
                <img src={previewUrl} alt="Barcode Preview" className="max-w-full max-h-full object-contain" />
              ) : (
                <div className="w-6 h-6 border-2 border-[#6a5fc1] border-t-transparent rounded-full animate-spin" />
              )}
            </div>

            {/* Quick Action Buttons */}
            <div className="w-full space-y-2 mt-4">
              {documentBytes && (
                <button
                  onClick={handleStampPdf}
                  disabled={isStamping || !!errorMsg}
                  className="btn-cap w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] disabled:opacity-50 text-white dark:text-[#1f1633] text-xs uppercase shadow-md transition-all cursor-pointer"
                >
                  {stampSuccess ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Stamped onto Page {targetPage}!
                    </>
                  ) : (
                    <>
                      <Stamp className="w-4 h-4" /> {isStamping ? 'Stamping...' : `Stamp to PDF Page ${targetPage}`}
                    </>
                  )}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleDownloadPng}
                  disabled={!previewUrl || !!errorMsg}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-[8px] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Save PNG
                </button>
                <button
                  onClick={handleCopyImage}
                  disabled={!previewUrl || !!errorMsg}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-[8px] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {isCopied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
