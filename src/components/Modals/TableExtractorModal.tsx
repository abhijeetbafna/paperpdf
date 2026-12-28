import React, { useState, useEffect } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import * as pdfjsLib from 'pdfjs-dist';
import { 
  getPageTextItems, 
  clusterItemsToGrid, 
  exportToExcel, 
  exportToCsv, 
  exportToJson, 
  exportToMarkdown,
  type TableItem 
} from '../../core/tableEngine';
import { 
  X, 
  Table, 
  FileSpreadsheet, 
  Download, 
  Copy, 
  Check, 
  ChevronLeft, 
  ChevronRight, 
  Plus,
  Trash2,
  FileCode,
  FileText
} from 'lucide-react';

import { ModalDocumentDropzone } from './ModalDocumentDropzone';

export const TableExtractorModal: React.FC = () => {
  const { activeModal, setActiveModal, documentBytes, fileName, pageDimensions } = usePDFStore();
  const numPages = pageDimensions?.length || 1;

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [isExtracting, setIsExtracting] = useState(false);
  
  const [grid, setGrid] = useState<string[][]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [copiedFormat, setCopiedFormat] = useState<string | null>(null);

  // Load PDF document proxy
  useEffect(() => {
    let isMounted = true;
    async function loadPdf() {
      if (activeModal === 'tableExtractor' && documentBytes) {
        try {
          const loadingTask = pdfjsLib.getDocument({ data: documentBytes });
          const doc = await loadingTask.promise;
          if (isMounted) {
            setPdfDoc(doc);
            setCurrentPage(1);
          }
        } catch (err) {
          console.error('Failed to load PDF for table extraction:', err);
        }
      }
    }
    loadPdf();
    return () => {
      isMounted = false;
    };
  }, [activeModal, documentBytes]);

  // Extract table on current page
  useEffect(() => {
    let isMounted = true;
    async function runExtraction() {
      if (!pdfDoc) return;
      setIsExtracting(true);
      try {
        const items: TableItem[] = await getPageTextItems(pdfDoc, currentPage);
        const tableGrid = clusterItemsToGrid(items);
        if (isMounted) {
          setGrid(tableGrid);
        }
      } catch (err) {
        console.error('Error extracting table from page:', err);
      } finally {
        if (isMounted) setIsExtracting(false);
      }
    }

    runExtraction();
    return () => {
      isMounted = false;
    };
  }, [pdfDoc, currentPage]);

  useEffect(() => {
    if (activeModal !== 'tableExtractor') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'tableExtractor') return null;

  const handleCellChange = (rIdx: number, cIdx: number, val: string) => {
    const updated = grid.map((row, r) => {
      if (r !== rIdx) return row;
      const newRow = [...row];
      newRow[cIdx] = val;
      return newRow;
    });
    setGrid(updated);
  };

  const handleAddRow = () => {
    const numCols = grid.length > 0 ? grid[0].length : 3;
    setGrid([...grid, new Array(numCols).fill('')]);
  };

  const handleDeleteRow = (rIdx: number) => {
    setGrid(grid.filter((_, r) => r !== rIdx));
  };

  const handleAddColumn = () => {
    setGrid(grid.map(row => [...row, '']));
  };

  const handleExportExcel = () => {
    const name = (fileName || 'document').replace(/\.[^/.]+$/, '');
    exportToExcel(grid, `${name}_page_${currentPage}_table.xlsx`);
  };

  const handleExportCsv = () => {
    const csvContent = exportToCsv(grid);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(fileName || 'document').replace(/\.[^/.]+$/, '')}_page_${currentPage}_table.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const jsonContent = exportToJson(grid, hasHeader);
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(fileName || 'document').replace(/\.[^/.]+$/, '')}_page_${currentPage}_table.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyClipboard = (format: 'csv' | 'json' | 'markdown') => {
    let text = '';
    if (format === 'csv') text = exportToCsv(grid);
    if (format === 'json') text = exportToJson(grid, hasHeader);
    if (format === 'markdown') text = exportToMarkdown(grid, hasHeader);

    navigator.clipboard.writeText(text);
    setCopiedFormat(format);
    setTimeout(() => setCopiedFormat(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#150f23]/75 backdrop-blur-sm p-4 overflow-y-auto animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="table-extractor-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-popover text-[var(--text-primary)]"
      >
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 text-[#422082] dark:text-[#c2ef4e] flex items-center justify-center font-bold">
              <Table className="w-5 h-5" />
            </div>
            <div>
              <h2 id="table-extractor-modal-title" className="font-display text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <span>Smart PDF Table to Excel & CSV Extractor</span>
                <span className="text-[10px] font-mono-code font-bold tracking-wider uppercase px-2 py-0.5 rounded-[4px] bg-[#422082] text-[#c2ef4e]">
                  AI Spatial Clustering
                </span>
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Detect, inspect, and export tabular data from financial statements, invoices, and forms into spreadsheet formats.
              </p>
            </div>
          </div>

          <button
            onClick={() => setActiveModal(null)}
            className="p-1.5 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 bg-[var(--surface-canvas)] border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Page Navigator */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Scan Page:</span>
            <div className="flex items-center gap-1 bg-[var(--surface-panel)] border border-[var(--border-strong)] px-2 py-1 rounded-[8px] text-xs">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono font-medium">{currentPage} of {numPages}</span>
              <button
                onClick={() => setCurrentPage(p => Math.min(numPages, p + 1))}
                disabled={currentPage === numPages}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] ml-3 cursor-pointer select-none">
              <input 
                type="checkbox" 
                checked={hasHeader} 
                onChange={(e) => setHasHeader(e.target.checked)}
                className="rounded accent-[#6a5fc1]"
              />
              <span>First row is Header</span>
            </label>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleAddRow}
              className="flex items-center gap-1 px-2.5 py-1 bg-[var(--surface-panel)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] rounded-[8px] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3 text-[#6a5fc1] dark:text-[#c2ef4e]" />
              <span>Add Row</span>
            </button>
            <button
              onClick={handleAddColumn}
              className="flex items-center gap-1 px-2.5 py-1 bg-[var(--surface-panel)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] rounded-[8px] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3 text-[#6a5fc1] dark:text-[#c2ef4e]" />
              <span>Add Col</span>
            </button>
          </div>
        </div>

        {/* Spreadsheet Area */}
        <div className="flex-1 p-6 overflow-auto min-h-[340px] bg-[var(--surface-canvas)] flex flex-col">
          {!documentBytes ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6">
              <ModalDocumentDropzone 
                title="Upload PDF Document to Extract Tables"
                subtitle="Automatically reconstructs spreadsheet cells into Excel, CSV, and Markdown"
              />
            </div>
          ) : isExtracting ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 border-3 border-[#6a5fc1] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium text-[var(--text-muted)]">Scanning coordinates and clustering table cells...</p>
            </div>
          ) : grid.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-[var(--border-strong)] rounded-[12px] bg-[var(--surface-panel)]">
              <Table className="w-10 h-10 text-[var(--text-muted)] mb-2" />
              <h4 className="text-sm font-bold text-[var(--text-primary)] mb-1">No Tabular Data Found on Page {currentPage}</h4>
              <p className="text-xs text-[var(--text-muted)] max-w-sm">
                Try switching pages or use the Add Row button above to construct a custom table matrix manually.
              </p>
            </div>
          ) : (
            <div className="bg-[var(--surface-panel)] rounded-[10px] border border-[var(--border-hairline)] shadow-md overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <tbody>
                  {grid.map((row, rIdx) => {
                    const isHeaderRow = hasHeader && rIdx === 0;
                    return (
                      <tr 
                        key={rIdx} 
                        className={`border-b border-[var(--border-hairline)] group ${
                          isHeaderRow 
                            ? 'bg-[var(--surface-elevated)] font-bold text-[var(--text-primary)]' 
                            : 'hover:bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {/* Row Index Indicator */}
                        <td className="w-8 px-2 py-1.5 text-center text-[10px] font-mono text-[var(--text-muted)] bg-[var(--surface-canvas)] border-r border-[var(--border-hairline)] select-none">
                          {rIdx + 1}
                        </td>

                        {/* Cells */}
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="p-1 border-r border-[var(--border-hairline)] min-w-[120px]">
                            <input
                              type="text"
                              value={cell}
                              onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                              className={`w-full px-2 py-1 bg-transparent rounded hover:bg-[var(--surface-panel)] focus:bg-[var(--surface-panel)] focus:ring-1 focus:ring-[#9dc1f5] outline-none text-xs ${
                                isHeaderRow ? 'font-bold text-[var(--text-primary)]' : ''
                              }`}
                            />
                          </td>
                        ))}

                        {/* Row Action */}
                        <td className="w-8 px-1 py-1 text-center">
                          <button
                            onClick={() => handleDeleteRow(rIdx)}
                            className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-rose-500 rounded transition-opacity cursor-pointer"
                            title="Delete Row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer: Multi-Format Exporters */}
        <div className="px-6 py-4 bg-[var(--surface-panel)] border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Copy to Clipboard:</span>
            <button
              onClick={() => handleCopyClipboard('csv')}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-medium rounded-[8px] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copiedFormat === 'csv' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>CSV</span>
            </button>

            <button
              onClick={() => handleCopyClipboard('json')}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-medium rounded-[8px] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copiedFormat === 'json' ? <Check className="w-3 h-3 text-emerald-500" /> : <FileCode className="w-3 h-3" />}
              <span>JSON</span>
            </button>

            <button
              onClick={() => handleCopyClipboard('markdown')}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-medium rounded-[8px] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copiedFormat === 'markdown' ? <Check className="w-3 h-3 text-emerald-500" /> : <FileText className="w-3 h-3" />}
              <span>Markdown</span>
            </button>
          </div>

          {/* Direct File Downloads */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCsv}
              disabled={grid.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-bold rounded-[8px] transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Download .CSV</span>
            </button>

            <button
              onClick={handleExportJson}
              disabled={grid.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-bold rounded-[8px] transition-colors disabled:opacity-40 cursor-pointer"
            >
              <FileCode className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
              <span>Download .JSON</span>
            </button>

            <button
              onClick={handleExportExcel}
              disabled={grid.length === 0}
              className="btn-cap flex items-center gap-1.5 px-4 py-2 bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] text-xs uppercase rounded-[8px] shadow-md transition-all disabled:opacity-40 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#c2ef4e] dark:text-[#422082]" />
              <span>Export to Excel (.xlsx)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
