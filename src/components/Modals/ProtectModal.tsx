import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { protectPdfDocument, sanitizePdfMetadata, unlockProtectedPdf, type SanitizedMetadataReport } from '../../core/securityEngine';
import { 
  X, 
  ShieldCheck, 
  Lock, 
  Unlock, 
  Eye, 
  EyeOff, 
  Sparkles, 
  Loader2, 
  CheckCircle2, 
  AlertTriangle
} from 'lucide-react';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';

export const ProtectModal: React.FC = () => {
  const { 
    activeModal, 
    setActiveModal, 
    documentBytes, 
    fileName,
    loadDocument
  } = usePDFStore();

  const [tab, setTab] = useState<'encrypt' | 'unlock' | 'sanitize'>('encrypt');

  // Encryption state
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [restrictPrinting, setRestrictPrinting] = useState(false);
  const [restrictCopying, setRestrictCopying] = useState(true);
  const [restrictModifying, setRestrictModifying] = useState(true);
  const [sanitizeOnEncrypt, setSanitizeOnEncrypt] = useState(true);

  // Unlock state
  const [unlockPassword, setUnlockPassword] = useState('');

  // Execution state
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sanitizeReport, setSanitizeReport] = useState<SanitizedMetadataReport | null>(null);

  useEffect(() => {
    if (activeModal !== 'protect') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'protect') return null;

  const handleEncrypt = async (action: 'download' | 'apply') => {
    if (!documentBytes) return;
    if (!userPassword) {
      setErrorMessage('Please enter a user password to encrypt this document.');
      return;
    }
    if (userPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-type your password.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const protectedBytes = await protectPdfDocument(documentBytes, {
        userPassword,
        ownerPassword: userPassword,
        permissions: {
          copying: !restrictCopying,
          modifying: !restrictModifying,
          printing: restrictPrinting ? 'none' : 'highResolution',
          annotating: !restrictModifying,
          fillingForms: !restrictModifying,
        },
        sanitizeMetadata: sanitizeOnEncrypt,
      });

      const outputName = fileName 
        ? fileName.replace(/\.pdf$/i, '_protected.pdf') 
        : 'protected_document.pdf';

      if (action === 'download') {
        const blob = new Blob([protectedBytes as unknown as BlobPart], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = outputName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setSuccessMessage('Password protected PDF downloaded successfully!');
      } else {
        await loadDocument(protectedBytes, outputName);
        setActiveModal(null);
      }
    } catch (err: any) {
      console.error('Encryption failed:', err);
      setErrorMessage(err?.message || 'Failed to encrypt document.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnlock = async () => {
    if (!documentBytes) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const unlockedBytes = await unlockProtectedPdf(documentBytes, unlockPassword);
      const outputName = fileName 
        ? fileName.replace(/\.pdf$/i, '_unlocked.pdf') 
        : 'unlocked_document.pdf';

      const blob = new Blob([unlockedBytes as unknown as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = outputName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setSuccessMessage('Password removed and clean PDF downloaded successfully!');
    } catch (err: any) {
      console.error('Unlock failed:', err);
      setErrorMessage('Incorrect password or file is not encrypted with this password.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSanitizeOnly = async () => {
    if (!documentBytes) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { sanitizedBytes, report } = await sanitizePdfMetadata(documentBytes);
      setSanitizeReport(report);

      const outputName = fileName 
        ? fileName.replace(/\.pdf$/i, '_sanitized.pdf') 
        : 'sanitized_document.pdf';

      const blob = new Blob([sanitizedBytes as unknown as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = outputName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setSuccessMessage('All metadata, GPS tags, and author info scrubbed clean!');
    } catch (err: any) {
      console.error('Sanitization failed:', err);
      setErrorMessage('Failed to sanitize metadata.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#150f23]/75 backdrop-blur-sm animate-fade-in select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="protect-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl max-w-xl w-full flex flex-col max-h-[90vh] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 id="protect-modal-title" className="font-display text-base font-bold tracking-tight">Security & Privacy Suite</h3>
              <p className="text-xs text-[var(--text-muted)]">
                AES-256 password encryption & metadata sanitizer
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

        {/* Tab Navigation */}
        <div className="flex border-b border-[var(--border-hairline)] px-6 bg-[var(--surface-canvas)]">
          <button
            type="button"
            onClick={() => { setTab('encrypt'); setErrorMessage(null); setSuccessMessage(null); }}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all cursor-pointer ${
              tab === 'encrypt'
                ? 'border-[#6a5fc1] text-[#422082] dark:border-[#c2ef4e] dark:text-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Protect with Password</span>
          </button>

          <button
            type="button"
            onClick={() => { setTab('unlock'); setErrorMessage(null); setSuccessMessage(null); }}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all cursor-pointer ${
              tab === 'unlock'
                ? 'border-[#6a5fc1] text-[#422082] dark:border-[#c2ef4e] dark:text-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Unlock PDF</span>
          </button>

          <button
            type="button"
            onClick={() => { setTab('sanitize'); setErrorMessage(null); setSuccessMessage(null); }}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all cursor-pointer ${
              tab === 'sanitize'
                ? 'border-[#6a5fc1] text-[#422082] dark:border-[#c2ef4e] dark:text-[#c2ef4e]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sanitize Metadata</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {!documentBytes ? (
            <div className="py-2">
              <ModalDocumentDropzone 
                title="Upload PDF Document to Protect & Encrypt"
                subtitle="Apply AES encryption, restrict permissions, or sanitize metadata"
              />
            </div>
          ) : (
            <>
              {tab === 'encrypt' && (
            <div className="space-y-4 animate-fade-in">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    User Password (Required to Open PDF)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      placeholder="Enter strong password..."
                      disabled={isProcessing}
                      className="w-full text-xs px-3 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5] pr-9 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-type password to confirm..."
                    disabled={isProcessing}
                    className="w-full text-xs px-3 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5] font-mono"
                  />
                </div>
              </div>

              {/* Permissions Checklist */}
              <div className="p-3.5 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Granular Permissions Lockdown
                </div>
                <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={restrictCopying}
                    onChange={(e) => setRestrictCopying(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-[#6a5fc1]"
                  />
                  <span>Prevent text copying and content extraction</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={restrictModifying}
                    onChange={(e) => setRestrictModifying(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-[#6a5fc1]"
                  />
                  <span>Prevent modifying pages, comments, or form fields</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={restrictPrinting}
                    onChange={(e) => setRestrictPrinting(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-[#6a5fc1]"
                  />
                  <span>Disable printing (high/low resolution)</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={sanitizeOnEncrypt}
                    onChange={(e) => setSanitizeOnEncrypt(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-[#6a5fc1]"
                  />
                  <span>Sanitize hidden document metadata and timestamps</span>
                </label>
              </div>
            </div>
          )}

          {tab === 'unlock' && (
            <div className="space-y-4 animate-fade-in">
              <p className="text-xs text-[var(--text-secondary)]">
                Unlock a password-protected PDF file by entering its password. A clean, completely unencrypted copy will be generated for you.
              </p>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Document Password
                </label>
                <input
                  type="password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="Enter the PDF password..."
                  disabled={isProcessing}
                  className="w-full text-xs px-3 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] focus:outline-none focus:ring-2 focus:ring-[#9dc1f5] font-mono"
                />
              </div>
            </div>
          )}

          {tab === 'sanitize' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 rounded-[10px] bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1.5 text-xs text-amber-800 dark:text-amber-200">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Permanent Privacy Scrub</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Removes author names, original software signatures, GPS locations, embedded keywords, creation timestamps, and hidden XMP metadata tags.
                </p>
              </div>

              {sanitizeReport && (
                <div className="p-3.5 rounded-[10px] bg-[var(--surface-canvas)] border border-[var(--border-hairline)] text-xs space-y-1">
                  <div className="font-bold text-[var(--text-primary)]">Sanitized Properties:</div>
                  {sanitizeReport.previousAuthor && <div>• Stripped Author: <span className="font-mono text-[var(--text-muted)]">{sanitizeReport.previousAuthor}</span></div>}
                  {sanitizeReport.previousProducer && <div>• Stripped Producer: <span className="font-mono text-[var(--text-muted)]">{sanitizeReport.previousProducer}</span></div>}
                  {sanitizeReport.hadCreationDate && <div>• Stripped Creation/Modification Timestamps</div>}
                </div>
              )}
            </div>
          )}

          {/* Feedback Messages */}
          {errorMessage && (
            <div className="p-3 rounded-[8px] bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-[#c2ef4e] text-xs font-semibold flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            100% In-Browser AES-256 Engine
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="px-4 py-2 text-xs font-semibold rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-panel)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {tab === 'encrypt' && (
              <button
                type="button"
                onClick={() => handleEncrypt('download')}
                disabled={isProcessing || !userPassword}
                className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-40 cursor-pointer"
              >
                {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                <span>Encrypt & Download</span>
              </button>
            )}

            {tab === 'unlock' && (
              <button
                type="button"
                onClick={handleUnlock}
                disabled={isProcessing}
                className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-40 cursor-pointer"
              >
                {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>Remove Password</span>
              </button>
            )}

            {tab === 'sanitize' && (
              <button
                type="button"
                onClick={handleSanitizeOnly}
                disabled={isProcessing}
                className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] rounded-[8px] text-xs uppercase shadow-md transition-all disabled:opacity-40 cursor-pointer"
              >
                {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Scrub & Download</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
