import React from 'react';
import { usePDFStore } from '../store/pdfStore';
import {
  SlidersHorizontal as Sliders,
  Trash as Trash2,
  Files as Combine,
  Scissors,
  ArrowsInLineVertical as Zap,
  Lock,
  Hash,
  QrCode,
  Square,
  Circle,
  ArrowUpRight,
  Minus,
  FileText,
  TextAa as Sparkles,
} from '@phosphor-icons/react';

const INK_COLORS = ['#2563eb', '#18181b', '#dc2626', '#059669', '#d97706', '#7c3aed'];
const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa'];

export const InspectorPanel: React.FC = () => {
  const {
    activeTool,
    drawColor,
    setDrawColor,
    drawStrokeWidth,
    setDrawStrokeWidth,
    highlightColor,
    setHighlightColor,
    shapeType,
    setShapeType,
    annotations,
    selectedAnnotationId,
    deleteAnnotation,
    textModifications,
    pageDimensions,
    deletedPages,
    setActiveModal,
  } = usePDFStore();

  const selectedAnnotation = annotations.find((a) => a.id === selectedAnnotationId);
  const activePages = pageDimensions.filter((p) => !deletedPages.includes(p.pageNumber - 1));
  const modifiedTextCount = Object.keys(textModifications).length;

  return (
    <aside className="hidden lg:flex w-64 border-l border-[var(--border-hairline)] bg-[var(--surface-elevated)]/95 backdrop-blur-md flex-col h-full select-none z-20 shrink-0 transition-colors">
      {/* Header */}
      <div className="h-10 px-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-panel)]/80">
        <div className="flex items-center gap-1.5 text-[11px] font-mono-code font-semibold tracking-wider text-[var(--text-primary)] uppercase">
          <Sliders className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" />
          <span>Inspector</span>
        </div>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] capitalize">
          {activeTool.replace('-', ' ')}
        </span>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5 text-xs">
        {/* Selected Annotation Controls */}
        {selectedAnnotation && (
          <div className="p-3 rounded-[10px] bg-[#6a5fc1]/10 border border-[#6a5fc1]/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)] capitalize">
                Selected: {selectedAnnotation.type.replace('-', ' ')}
              </span>
              <button
                type="button"
                onClick={() => deleteAnnotation(selectedAnnotation.id)}
                className="p-1.5 rounded-[8px] bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-colors cursor-pointer"
                title="Delete selected item (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[11px] font-mono text-[var(--text-muted)]">
              Page {selectedAnnotation.pageIndex + 1}
            </div>
          </div>
        )}

        {/* Tool-Specific Controls: Draw / Shape */}
        {(activeTool === 'draw' || activeTool === 'shape') && (
          <div className="space-y-4">
            {activeTool === 'shape' && (
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Shape Type
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'rectangle', icon: <Square className="w-3.5 h-3.5" />, label: 'Rect' },
                    { id: 'ellipse', icon: <Circle className="w-3.5 h-3.5" />, label: 'Oval' },
                    { id: 'arrow', icon: <ArrowUpRight className="w-3.5 h-3.5" />, label: 'Arrow' },
                    { id: 'line', icon: <Minus className="w-3.5 h-3.5" />, label: 'Line' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setShapeType(s.id as any)}
                      className={`flex flex-col items-center gap-1 py-2 rounded-[8px] border text-[10px] font-medium transition-colors cursor-pointer ${
                        shapeType === s.id
                          ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white border-[#150f23] dark:border-[#6a5fc1]'
                          : 'bg-[var(--surface-panel)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      {s.icon}
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                Stroke Color
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {INK_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setDrawColor(color)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      drawColor === color
                        ? 'scale-110 border-[#6a5fc1] dark:border-[#c2ef4e] ring-2 ring-[#9dc1f5]/50'
                        : 'border-[var(--surface-panel)]'
                    }`}
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Stroke Width
                </label>
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {drawStrokeWidth}px
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={14}
                value={drawStrokeWidth}
                onChange={(e) => setDrawStrokeWidth(Number(e.target.value))}
                className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e] cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* Tool-Specific Controls: Highlight */}
        {activeTool === 'highlight' && (
          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              Highlighter Color
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {HIGHLIGHT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setHighlightColor(color)}
                  className={`w-7 h-7 rounded-[8px] border-2 transition-transform cursor-pointer ${
                    highlightColor === color
                      ? 'scale-110 border-[#6a5fc1] dark:border-[#c2ef4e] ring-2 ring-[#9dc1f5]/50'
                      : 'border-[var(--border-strong)]'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Helpful Tip for Edit Text */}
        {activeTool === 'edit-text' && (
          <div className="p-3 rounded-[10px] bg-[#6a5fc1]/10 border border-[#6a5fc1]/30 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[#422082] dark:text-[#c2ef4e]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>In-Place Text Mode</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              Click any existing text block on the page to edit it directly. Font family, size, and color are matched automatically.
            </p>
          </div>
        )}

        {/* Document Overview */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" />
            <span>Document Summary</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-[10px] bg-[var(--surface-panel)] border border-[var(--border-hairline)]">
              <div className="text-[10px] text-[var(--text-muted)]">Active Pages</div>
              <div className="text-sm font-mono font-bold text-[var(--text-primary)]">
                {activePages.length}
              </div>
            </div>
            <div className="p-2.5 rounded-[10px] bg-[var(--surface-panel)] border border-[var(--border-hairline)]">
              <div className="text-[10px] text-[var(--text-muted)]">Edits & Marks</div>
              <div className="text-sm font-mono font-bold text-[var(--text-primary)]">
                {modifiedTextCount + annotations.length}
              </div>
            </div>
          </div>
        </div>

        {/* Quick Document Actions */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
          <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
            Document Actions
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'merge', label: 'Merge', icon: <Combine className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" /> },
              { id: 'split', label: 'Split', icon: <Scissors className="w-3.5 h-3.5 text-[#fa7faa]" /> },
              { id: 'compress', label: 'Compress', icon: <Zap className="w-3.5 h-3.5 text-emerald-500" /> },
              { id: 'protect', label: 'Protect', icon: <Lock className="w-3.5 h-3.5 text-rose-500" /> },
              { id: 'pageNumbers', label: 'Page #', icon: <Hash className="w-3.5 h-3.5 text-[var(--text-muted)]" /> },
              { id: 'barcodeGenerator', label: 'QR Stamp', icon: <QrCode className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" /> },
            ].map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => setActiveModal(act.id as any)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-[8px] bg-[var(--surface-panel)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {act.icon}
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
