import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import type { FormFieldAnnotation } from '../../types/pdf';
import { ModalDocumentDropzone } from './ModalDocumentDropzone';
import { 
  X, 
  FileSpreadsheet, 
  Download, 
  Upload, 
  Check, 
  Table 
} from 'lucide-react';

export const FormResponsesModal: React.FC = () => {
  const { 
    activeModal, 
    setActiveModal, 
    documentBytes,
    annotations, 
    updateAnnotation, 
    fileName 
  } = usePDFStore();

  const [successStatus, setSuccessStatus] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'formResponses') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'formResponses') return null;

  const formFields = annotations.filter((a): a is FormFieldAnnotation => a.type === 'form-field');

  const exportToJson = () => {
    const data: Record<string, any> = {};
    formFields.forEach((field) => {
      data[field.name || field.id] = field.value;
    });

    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = fileName ? fileName.replace(/\.pdf$/i, '') : 'form';
    link.download = `${baseName}_form_data.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSuccessStatus('Form data exported to JSON!');
  };

  const exportToCsv = () => {
    const headers = ['Field Name', 'Field Type', 'Value', 'Page'];
    const rows = formFields.map((f) => [
      `"${(f.name || f.id).replace(/"/g, '""')}"`,
      `"${f.fieldType}"`,
      `"${String(f.value || '').replace(/"/g, '""')}"`,
      f.pageIndex + 1,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = fileName ? fileName.replace(/\.pdf$/i, '') : 'form';
    link.download = `${baseName}_form_data.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSuccessStatus('Form data exported to CSV spreadsheet!');
  };

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        let updatedCount = 0;
        formFields.forEach((field) => {
          const key = field.name || field.id;
          if (parsed[key] !== undefined) {
            updateAnnotation(field.id, { value: parsed[key] });
            updatedCount++;
          }
        });
        setSuccessStatus(`Successfully populated ${updatedCount} form fields from JSON!`);
      } catch (err) {
        console.error('Failed to parse JSON:', err);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#150f23]/75 backdrop-blur-sm animate-fade-in select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="form-responses-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl max-w-2xl w-full flex flex-col max-h-[85vh] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 id="form-responses-modal-title" className="font-display text-base font-bold tracking-tight">Form Data Manager</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Inspect, export (CSV/JSON), and auto-fill interactive form responses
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
        <div className="p-6 overflow-y-auto space-y-4">
          {!documentBytes ? (
            <ModalDocumentDropzone
              title="Select a PDF to manage & fill form data"
              subtitle="Upload an interactive form document to extract, bulk fill, or export responses to CSV and JSON."
            />
          ) : formFields.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Table className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                No interactive form fields found in this document
              </p>
              <p className="text-[11px] text-[var(--text-muted)] max-w-sm mx-auto">
                Use the <strong>"Forms"</strong> tool in the left tool rail to place interactive text boxes, checkboxes, and dropdowns onto any page.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-secondary)]">
                  Document Form Fields ({formFields.length})
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-[8px] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import JSON</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleJsonImport}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={exportToJson}
                    className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-[8px] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportToCsv}
                    className="btn-cap flex items-center gap-1 text-xs px-2.5 py-1 rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] uppercase shadow-sm transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Table of fields */}
              <div className="border border-[var(--border-hairline)] rounded-[10px] overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-canvas)] border-b border-[var(--border-hairline)] text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    <tr>
                      <th className="p-2.5">Field Name</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5">Current Value</th>
                      <th className="p-2.5 text-right">Page</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                    {formFields.map((field) => (
                      <tr key={field.id} className="hover:bg-[var(--surface-canvas)]">
                        <td className="p-2.5 font-semibold text-[var(--text-primary)]">
                          {field.name || `field_${field.id.slice(0, 6)}`}
                        </td>
                        <td className="p-2.5 text-[var(--text-muted)] capitalize">{field.fieldType}</td>
                        <td className="p-2.5 font-normal text-[var(--text-secondary)] truncate max-w-[160px]">
                          {field.fieldType === 'checkbox'
                            ? field.value ? '✓ Checked' : '✗ Unchecked'
                            : String(field.value || '(empty)')}
                        </td>
                        <td className="p-2.5 text-right text-[var(--text-muted)]">P.{field.pageIndex + 1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
            AcroForm Engine • 100% In-Browser
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="btn-cap px-4 py-2 text-xs uppercase rounded-[8px] bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
