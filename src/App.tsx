import React, { useEffect, useState } from 'react';
import { IconContext } from '@phosphor-icons/react';
import { usePDFStore } from './store/pdfStore';
import { TopBar } from './components/TopBar';
import { ToolRail } from './components/ToolRail';
import { Sidebar } from './components/Sidebar';
import { Workspace } from './components/Workspace';
import { InspectorPanel } from './components/InspectorPanel';
import { EmptyState } from './components/EmptyState';
import { CommandPalette } from './components/CommandPalette';
import { ToastContainer } from './components/ToastContainer';
import { MergeModal } from './components/Modals/MergeModal';
import { SplitModal } from './components/Modals/SplitModal';
import { OrganizeModal } from './components/Modals/OrganizeModal';
import { SignatureModal } from './components/Modals/SignatureModal';
import { CompressModal } from './components/Modals/CompressModal';
import { PageNumbersModal } from './components/Modals/PageNumbersModal';
import { PdfToImagesModal } from './components/Modals/PdfToImagesModal';
import { ImagesToPdfModal } from './components/Modals/ImagesToPdfModal';
import { ProtectModal } from './components/Modals/ProtectModal';
import { WordConverterModal } from './components/Modals/WordConverterModal';
import { OcrModal } from './components/Modals/OcrModal';
import { FormResponsesModal } from './components/Modals/FormResponsesModal';
import { PdfDiffModal } from './components/Modals/PdfDiffModal';
import { TableExtractorModal } from './components/Modals/TableExtractorModal';
import { PdfToPptModal } from './components/Modals/PdfToPptModal';
import { BarcodeModal } from './components/Modals/BarcodeModal';
import { BatchProcessingModal } from './components/Modals/BatchProcessingModal';
import { TtsReaderModal } from './components/Modals/TtsReaderModal';
import { ExportModal } from './components/Modals/ExportModal';
import { ComplianceModal } from './components/Modals/ComplianceModal';

export const App: React.FC = () => {
  const { documentBytes, activeModal, setActiveModal, isLoading, loadingMessage } = usePDFStore();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Global Cmd/Ctrl + K Command Palette Shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <IconContext.Provider value={{ weight: 'duotone' }}>
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--surface-canvas)] text-[var(--text-primary)] antialiased font-sans select-none transition-colors">
      {/* Slim Top Application Bar */}
      <TopBar
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        isInspectorOpen={isInspectorOpen}
        onToggleInspector={() => setIsInspectorOpen((prev) => !prev)}
      />

      {/* Main Studio Area */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {documentBytes ? (
          <>
            <ToolRail />
            <Sidebar isOpen={isSidebarOpen} onToggle={() => setIsSidebarOpen(!isSidebarOpen)} />
            <Workspace />
            {isInspectorOpen && <InspectorPanel />}
          </>
        ) : (
          <EmptyState />
        )}
      </div>

      {/* Global Command Palette & Toast Notifications */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
      />
      <ToastContainer />

      {/* Modals */}
      {activeModal === 'merge' && <MergeModal />}
      {activeModal === 'split' && <SplitModal />}
      {activeModal === 'organize' && <OrganizeModal />}
      {activeModal === 'signature' && <SignatureModal />}
      {activeModal === 'compress' && <CompressModal />}
      {activeModal === 'pageNumbers' && <PageNumbersModal />}
      {activeModal === 'pdfToImages' && <PdfToImagesModal />}
      {activeModal === 'imagesToPdf' && <ImagesToPdfModal />}
      {activeModal === 'protect' && <ProtectModal />}
      {activeModal === 'wordConverter' && <WordConverterModal />}
      {activeModal === 'ocr' && <OcrModal />}
      {activeModal === 'formResponses' && <FormResponsesModal />}
      {activeModal === 'pdfDiff' && <PdfDiffModal />}
      {activeModal === 'tableExtractor' && <TableExtractorModal />}
      {activeModal === 'pdfToPpt' && <PdfToPptModal />}
      {activeModal === 'barcodeGenerator' && <BarcodeModal />}
      {activeModal === 'batchStudio' && <BatchProcessingModal />}
      {activeModal === 'ttsReader' && <TtsReaderModal />}
      {activeModal === 'export' && <ExportModal />}
      {activeModal === 'compliance' && <ComplianceModal onClose={() => setActiveModal(null)} />}

      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-50 bg-[#150f23]/75 backdrop-blur-sm flex flex-col items-center justify-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#6a5fc1]/30 border-t-[#c2ef4e] rounded-full animate-spin" />
          <span className="text-xs font-medium text-white animate-pulse">
            {loadingMessage || 'Processing document...'}
          </span>
        </div>
      )}
      </div>
    </IconContext.Provider>
  );
};

export default App;
