import React, { useState } from 'react';
import { StudioModal } from './StudioModal';
import { ShieldCheck, Lock, FileText, Code } from '@phosphor-icons/react';

type PolicyTab = 'privacy' | 'security' | 'terms' | 'licenses';

interface ComplianceModalProps {
  onClose: () => void;
  initialTab?: PolicyTab;
}

const TABS: { id: PolicyTab; label: string; icon: React.ReactNode }[] = [
  { id: 'privacy', label: 'Privacy Policy', icon: <Lock className="w-3.5 h-3.5" /> },
  { id: 'security', label: 'Security Policy', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { id: 'terms', label: 'Terms of Use', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'licenses', label: 'Open-Source', icon: <Code className="w-3.5 h-3.5" /> },
];

export const ComplianceModal: React.FC<ComplianceModalProps> = ({
  onClose,
  initialTab = 'privacy',
}) => {
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);

  return (
    <StudioModal
      title="Compliance, Privacy & Security Policies"
      subtitle="Transparent local-first architecture (updated December 27, 2026)"
      icon={<ShieldCheck className="w-4 h-4 text-[#150f23] dark:text-[#c2ef4e]" />}
      onClose={onClose}
      maxWidth="2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="btn-cap px-4 py-2 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase transition-colors cursor-pointer"
        >
          Close
        </button>
      }
    >
      <div className="space-y-5">
        {/* Policy Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-[10px] bg-[#f0f0f0] dark:bg-[#150f23] border border-[#e5e7eb] dark:border-[#362d59]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`btn-cap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[11px] uppercase transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white'
                  : 'text-[#4a405c] dark:text-[#bdb8c0] hover:text-[#1f1633] dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Policy Content */}
        <div className="space-y-4 text-xs sm:text-sm text-[#4a405c] dark:text-[#bdb8c0] leading-relaxed">
          {activeTab === 'privacy' && (
            <>
              <div className="p-3.5 rounded-[10px] bg-[#150f23] text-white border border-[#362d59] flex items-center gap-2.5 text-xs">
                <span className="w-2 h-2 rounded-full bg-[#c2ef4e] shrink-0" />
                <span>
                  <strong className="text-[#c2ef4e]">Zero-Upload Guarantee:</strong> Your files are processed strictly in browser memory and never leave your device.
                </span>
              </div>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">1. Data Processing</h3>
                <p>
                  All PDF parsing, text editing, redaction, OCR (WebAssembly Tesseract), table extraction, visual diffing, text-to-speech, and format conversions execute client-side. No document bytes, images, or signatures are transmitted to remote servers.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">2. Cookies &amp; Telemetry</h3>
                <p>
                  PaperPDF sets no tracking cookies and runs no analytics, ads, or session-replay scripts. Only <code className="font-mono-code text-xs px-1.5 py-0.5 rounded bg-[#f0f0f0] dark:bg-[#150f23]">localStorage</code> is used to persist your theme preference.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">3. Data Retention</h3>
                <p>
                  Closing or refreshing your browser tab immediately clears all in-memory PDF data.
                </p>
              </section>
            </>
          )}

          {activeTab === 'security' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">Hardened Security Headers</h3>
                <p>
                  Deployments ship with strict static headers defined in <code className="font-mono-code text-xs px-1.5 py-0.5 rounded bg-[#f0f0f0] dark:bg-[#150f23]">vercel.json</code>:
                </p>
                <ul className="list-disc pl-5 space-y-1 font-mono-code text-xs">
                  <li>X-Content-Type-Options: nosniff</li>
                  <li>X-Frame-Options: DENY</li>
                  <li>Referrer-Policy: no-referrer</li>
                  <li>Permissions-Policy: camera=(), microphone=(), geolocation=()</li>
                </ul>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">Permanent Redaction &amp; Text Purge</h3>
                <p>
                  When existing text is edited or redacted, PaperPDF replaces the underlying content stream on modified pages during export so removed text operators cannot be copied underneath.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">Reporting Vulnerabilities</h3>
                <p>
                  Report security issues responsibly via GitHub Security Advisories at <span className="font-mono-code text-xs underline">github.com/abhijeetbafna/paperpdf</span>.
                </p>
              </section>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">1. Acceptance &amp; License</h3>
                <p>
                  PaperPDF is provided free of charge under the MIT License for personal, commercial, and enterprise use with zero watermarks.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">2. User Responsibility</h3>
                <p>
                  You are responsible for ensuring you have the legal right to edit, redact, or convert any document you process and for verifying exported outputs before distribution.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#1f1633] dark:text-white">3. Warranty Disclaimer</h3>
                <p>
                  The software is provided &ldquo;as is&rdquo;, without warranty of any kind, express or implied. Always keep backups of critical original documents.
                </p>
              </section>
            </>
          )}

          {activeTab === 'licenses' && (
            <div className="space-y-3">
              <p>
                PaperPDF is licensed under the <strong className="text-[#1f1633] dark:text-white">MIT License</strong> (© 2026 Abhijeet Bafna) and built with these open-source packages:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-code text-xs">
                {[
                  ['react / react-dom', 'MIT'],
                  ['pdf-lib', 'MIT'],
                  ['pdfjs-dist', 'Apache-2.0'],
                  ['tesseract.js', 'Apache-2.0'],
                  ['xlsx (SheetJS)', 'Apache-2.0'],
                  ['docx / mammoth', 'MIT / BSD-2-Clause'],
                  ['pptxgenjs', 'MIT'],
                  ['@phosphor-icons/react', 'MIT'],
                  ['zustand', 'MIT'],
                  ['tailwindcss / vite', 'MIT'],
                ].map(([pkg, lic]) => (
                  <div
                    key={pkg}
                    className="flex items-center justify-between px-3 py-2 rounded-[8px] bg-[#f0f0f0] dark:bg-[#150f23] border border-[#e5e7eb] dark:border-[#362d59]"
                  >
                    <span className="text-[#1f1633] dark:text-white truncate">{pkg}</span>
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[#6a5fc1]/15 text-[#422082] dark:text-[#c2ef4e] text-[10px] shrink-0">
                      {lic}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </StudioModal>
  );
};
