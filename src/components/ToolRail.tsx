import React, { useRef } from 'react';
import { usePDFStore } from '../store/pdfStore';
import { useToastStore } from '../store/toastStore';
import type { ToolMode } from '../types/pdf';
import {
  Cursor as MousePointer2,
  PencilSimpleLine as Edit3,
  TextT as Type,
  Image as ImageIcon,
  CheckSquare,
  Highlighter,
  Pencil,
  Square,
  PenNib as PenTool,
  Eraser,
  ShieldWarning as ShieldAlert,
  SquaresFour as LayoutGrid,
} from '@phosphor-icons/react';

interface RailButtonProps {
  active?: boolean;
  onClick: () => void;
  title: string;
  shortcut?: string;
  icon: React.ReactNode;
  accent?: 'blue' | 'rose' | 'amber' | 'indigo';
}

const RailButton: React.FC<RailButtonProps> = ({
  active,
  onClick,
  title,
  shortcut,
  icon,
  accent = 'blue',
}) => {
  const activeStyle =
    accent === 'rose'
      ? 'bg-[#fa7faa] text-[#150f23] shadow-sm'
      : accent === 'amber'
        ? 'bg-[#150f23] text-[#c2ef4e] border border-[#362d59] dark:bg-[#281d40] dark:border-[#c2ef4e]/50 shadow-sm'
        : accent === 'indigo'
          ? 'bg-[#422082] text-white shadow-sm'
          : 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm';

  return (
    <button
      type="button"
      onClick={onClick}
      title={shortcut ? `${title} (${shortcut})` : title}
      className={`group relative w-9 h-9 rounded-[8px] flex items-center justify-center transition-all cursor-pointer ${
        active
          ? activeStyle
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
      }`}
    >
      {icon}
      {shortcut && !active && (
        <span className="absolute bottom-0.5 right-1 text-[8px] font-mono opacity-40 group-hover:opacity-80">
          {shortcut}
        </span>
      )}
    </button>
  );
};

export const ToolRail: React.FC = () => {
  const {
    activeTool,
    setActiveTool,
    setActiveModal,
    addAnnotation,
    selectAnnotation,
    currentPage,
    annotations,
  } = usePDFStore();
  const { showToast } = useToastStore();
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const naturalWidth = img.naturalWidth || img.width || 220;
        const naturalHeight = img.naturalHeight || img.height || 160;
        const maxWidth = 220;
        const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1;
        const id = `img-${Date.now()}`;
        const maxZ = annotations.reduce((acc, a) => {
          const z = 'zIndex' in a && typeof a.zIndex === 'number' ? a.zIndex : 0;
          return Math.max(acc, z);
        }, annotations.length);
        addAnnotation({
          id,
          type: 'image',
          pageIndex: Math.max(0, currentPage - 1),
          domX: 80,
          domY: 120,
          width: Math.max(16, Math.round(naturalWidth * scale)),
          height: Math.max(16, Math.round(naturalHeight * scale)),
          naturalWidth,
          naturalHeight,
          zIndex: maxZ + 1,
          dataUrl,
          name: file.name,
          opacity: 1,
          rotation: 0,
          aspectRatioLocked: true,
        });
        setActiveTool('select');
        selectAnnotation(id);
        showToast(`Inserted ${file.name} onto Page ${currentPage}`, 'success');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const select = (tool: ToolMode) => () => setActiveTool(tool);

  return (
    <aside className="w-13 border-r border-[var(--border-hairline)] bg-[var(--surface-panel)]/95 backdrop-blur-md flex flex-col items-center py-2.5 gap-1 select-none z-30 shrink-0 overflow-y-auto">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleImageUpload}
        className="hidden"
      />

      {/* Pointer */}
      <RailButton
        active={activeTool === 'select'}
        onClick={select('select')}
        title="Select & Move"
        shortcut="V"
        icon={<MousePointer2 className="w-4 h-4" />}
      />

      <div className="w-6 h-px bg-[var(--border-hairline)] my-1" />

      {/* Content Editing */}
      <RailButton
        active={activeTool === 'edit-text'}
        onClick={select('edit-text')}
        title="Edit Existing Text"
        shortcut="E"
        accent="indigo"
        icon={<Edit3 className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'add-text' || activeTool === 'text'}
        onClick={select('add-text')}
        title="Add Text Box"
        shortcut="T"
        icon={<Type className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'image'}
        onClick={() => imageInputRef.current?.click()}
        title="Insert Image"
        icon={<ImageIcon className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'form-field'}
        onClick={select('form-field')}
        title="Insert Form Field (AcroForm)"
        accent="amber"
        icon={<CheckSquare className="w-4 h-4" />}
      />

      <div className="w-6 h-px bg-[var(--border-hairline)] my-1" />

      {/* Markup & Sign */}
      <RailButton
        active={activeTool === 'highlight'}
        onClick={select('highlight')}
        title="Highlight"
        shortcut="H"
        accent="amber"
        icon={<Highlighter className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'draw'}
        onClick={select('draw')}
        title="Freehand Ink Draw"
        icon={<Pencil className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'shape'}
        onClick={select('shape')}
        title="Shapes (Rect, Ellipse, Arrow, Line)"
        accent="indigo"
        icon={<Square className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'signature'}
        onClick={() => setActiveModal('signature')}
        title="Add Digital Signature"
        icon={<PenTool className="w-4 h-4" />}
      />

      <div className="w-6 h-px bg-[var(--border-hairline)] my-1" />

      {/* Erase & Redact */}
      <RailButton
        active={activeTool === 'whiteout'}
        onClick={select('whiteout')}
        title="Whiteout Eraser"
        shortcut="W"
        icon={<Eraser className="w-4 h-4" />}
      />
      <RailButton
        active={activeTool === 'redact'}
        onClick={select('redact')}
        title="Permanent Redaction"
        shortcut="R"
        accent="rose"
        icon={<ShieldAlert className="w-4 h-4" />}
      />

      <div className="flex-1" />

      {/* Organize Shortcut */}
      <div className="w-6 h-px bg-[var(--border-hairline)] my-1" />
      <RailButton
        onClick={() => setActiveModal('organize')}
        title="Organize Pages Grid"
        icon={<LayoutGrid className="w-4 h-4" />}
      />
    </aside>
  );
};
