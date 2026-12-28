import React, { useState, useEffect, useRef } from 'react';
import { usePDFStore } from '../../store/pdfStore';
import { TtsEngine } from '../../core/ttsEngine';
import type { SpeechState } from '../../core/ttsEngine';
import { 
  X, 
  Volume2, 
  Play, 
  Pause, 
  Square, 
  SkipBack, 
  SkipForward, 
  Gauge, 
  Sliders, 
  FileText
} from 'lucide-react';

import { ModalDocumentDropzone } from './ModalDocumentDropzone';

export const TtsReaderModal: React.FC = () => {
  const { activeModal, setActiveModal, documentBytes, pdfDocProxy, pageDimensions, currentPage } = usePDFStore();
  
  const engineRef = useRef<TtsEngine | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>('');
  const [speed, setSpeed] = useState<number>(1.0);
  const [pitch, setPitch] = useState<number>(1.0);
  const [readScope, setReadScope] = useState<'current' | 'all'>('current');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);

  const [speechState, setSpeechState] = useState<SpeechState>({
    isPlaying: false,
    isPaused: false,
    currentSentenceIndex: 0,
    currentWordIndex: 0,
    sentences: [],
    currentText: ''
  });

  const activeSentenceRef = useRef<HTMLParagraphElement | null>(null);

  // Initialize TTS Engine
  useEffect(() => {
    if (!engineRef.current) {
      engineRef.current = new TtsEngine();
      engineRef.current.setOnStateChange((updated) => {
        setSpeechState((prev) => ({ ...prev, ...updated }));
      });
    }

    const timer = setTimeout(() => {
      if (engineRef.current) {
        const v = engineRef.current.getVoices();
        setVoices(v);
        if (v.length > 0 && !selectedVoiceName) {
          const pref = v.find((x) => x.lang.startsWith('en')) || v[0];
          setSelectedVoiceName(pref.name);
        }
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      engineRef.current?.stop();
    };
  }, []);

  // Extract text from PDF document when modal opens or scope changes
  useEffect(() => {
    if (activeModal !== 'ttsReader' || !pdfDocProxy) return;

    let isMounted = true;
    async function extractText() {
      setIsExtracting(true);
      try {
        let fullText = '';
        if (readScope === 'current') {
          const page = await pdfDocProxy!.getPage(currentPage || 1);
          const textContent = await page.getTextContent();
          fullText = textContent.items.map((item: any) => item.str).join(' ');
        } else {
          for (let i = 1; i <= pdfDocProxy!.numPages; i++) {
            const page = await pdfDocProxy!.getPage(i);
            const textContent = await page.getTextContent();
            fullText += `\n[Page ${i}]\n` + textContent.items.map((item: any) => item.str).join(' ');
          }
        }

        if (isMounted && engineRef.current) {
          engineRef.current.loadText(fullText);
        }
      } catch (err) {
        console.error('Text extraction failed:', err);
      } finally {
        if (isMounted) setIsExtracting(false);
      }
    }

    extractText();
    return () => { isMounted = false; };
  }, [activeModal, pdfDocProxy, currentPage, readScope]);

  // Auto-scroll to active sentence
  useEffect(() => {
    activeSentenceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [speechState.currentSentenceIndex]);

  useEffect(() => {
    if (activeModal !== 'ttsReader') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        engineRef.current?.stop();
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'ttsReader') return null;

  const handleVoiceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const name = e.target.value;
    setSelectedVoiceName(name);
    engineRef.current?.setVoice(name);
  };

  const handleSpeedChange = (val: number) => {
    setSpeed(val);
    engineRef.current?.setSpeed(val);
  };

  const handlePitchChange = (val: number) => {
    setPitch(val);
    engineRef.current?.setPitch(val);
  };

  const handlePlayPause = () => {
    if (speechState.isPlaying && !speechState.isPaused) {
      engineRef.current?.pause();
    } else if (speechState.isPaused) {
      engineRef.current?.resume();
    } else {
      engineRef.current?.play(speechState.currentSentenceIndex);
    }
  };

  const handleStop = () => {
    engineRef.current?.stop();
  };

  const handleNext = () => {
    engineRef.current?.nextSentence();
  };

  const handlePrev = () => {
    engineRef.current?.prevSentence();
  };

  const handleSentenceClick = (idx: number) => {
    engineRef.current?.play(idx);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#150f23]/75 backdrop-blur-sm p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tts-reader-modal-title"
        className="bg-[var(--surface-panel)] border border-[var(--border-hairline)] rounded-[12px] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-[var(--text-primary)]"
      >
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[8px] bg-[#6a5fc1]/15 border border-[#6a5fc1]/25 flex items-center justify-center text-[#422082] dark:text-[#c2ef4e]">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <h2 id="tts-reader-modal-title" className="font-display text-base font-bold">Natural Voice Document Reader (TTS)</h2>
              <p className="text-xs text-[var(--text-muted)]">High-fidelity text-to-speech with live karaoke word-tracking</p>
            </div>
          </div>
          <button
            onClick={() => {
              engineRef.current?.stop();
              setActiveModal(null);
            }}
            className="p-2 hover:bg-[var(--surface-elevated)] rounded-[8px] transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        {!documentBytes ? (
          <div className="p-8 flex items-center justify-center">
            <ModalDocumentDropzone 
              title="Upload PDF Document for Natural Voice Reading"
              subtitle="Listen to any PDF page or full document with synchronized voice highlighting"
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Controls Column */}
          <div className="md:col-span-5 space-y-4">
            
            {/* Scope Toggle */}
            <div className="flex p-1 bg-[var(--surface-elevated)] border border-[var(--border-hairline)] rounded-[10px] gap-1">
              <button
                onClick={() => setReadScope('current')}
                className={`flex-1 py-1.5 rounded-[8px] text-xs font-semibold transition-all cursor-pointer ${
                  readScope === 'current'
                    ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Current Page ({currentPage || 1})
              </button>
              <button
                onClick={() => setReadScope('all')}
                className={`flex-1 py-1.5 rounded-[8px] text-xs font-semibold transition-all cursor-pointer ${
                  readScope === 'all'
                    ? 'bg-[#150f23] dark:bg-[#6a5fc1] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Entire Document ({pageDimensions?.length || 1} pgs)
              </button>
            </div>

            {/* Voice Selection */}
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                Synthesizer Voice
              </label>
              <select
                value={selectedVoiceName}
                onChange={handleVoiceChange}
                className="w-full px-3 py-2 text-xs rounded-[8px] bg-[var(--surface-canvas)] border border-[var(--border-strong)]"
              >
                {voices.map((v, i) => (
                  <option key={`${v.name}-${i}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            {/* Sliders: Speed & Pitch */}
            <div className="p-4 bg-[var(--surface-canvas)] border border-[var(--border-hairline)] rounded-[10px] space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <Gauge className="w-3.5 h-3.5 text-[#6a5fc1] dark:text-[#c2ef4e]" /> Reading Speed
                  </span>
                  <span className="text-[#422082] dark:text-[#c2ef4e] font-mono">{speed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={speed}
                  onChange={(e) => handleSpeedChange(Number(e.target.value))}
                  className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <Sliders className="w-3.5 h-3.5 text-[#fa7faa]" /> Pitch / Tone
                  </span>
                  <span className="text-[#422082] dark:text-[#fa7faa] font-mono">{pitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.1"
                  value={pitch}
                  onChange={(e) => handlePitchChange(Number(e.target.value))}
                  className="w-full accent-[#6a5fc1] dark:accent-[#c2ef4e]"
                />
              </div>
            </div>

            {/* Transport Controls */}
            <div className="p-4 bg-[var(--surface-canvas)] border border-[var(--border-hairline)] rounded-[12px] flex items-center justify-center gap-4">
              <button
                onClick={handlePrev}
                disabled={speechState.currentSentenceIndex === 0}
                className="p-2.5 rounded-full hover:bg-[var(--surface-elevated)] disabled:opacity-30 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                title="Previous Sentence"
              >
                <SkipBack className="w-5 h-5" />
              </button>

              <button
                onClick={handlePlayPause}
                disabled={isExtracting || speechState.sentences.length === 0}
                className="w-14 h-14 rounded-full bg-[#150f23] dark:bg-white hover:bg-[#2a1f42] dark:hover:bg-[#f0f0f0] text-white dark:text-[#1f1633] flex items-center justify-center shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                title={speechState.isPlaying && !speechState.isPaused ? 'Pause' : 'Play'}
              >
                {speechState.isPlaying && !speechState.isPaused ? (
                  <Pause className="w-6 h-6" />
                ) : (
                  <Play className="w-6 h-6 ml-1" />
                )}
              </button>

              <button
                onClick={handleNext}
                disabled={speechState.currentSentenceIndex >= speechState.sentences.length - 1}
                className="p-2.5 rounded-full hover:bg-[var(--surface-elevated)] disabled:opacity-30 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                title="Next Sentence"
              >
                <SkipForward className="w-5 h-5" />
              </button>

              <button
                onClick={handleStop}
                disabled={!speechState.isPlaying}
                className="p-2.5 rounded-full hover:bg-rose-500/15 disabled:opacity-30 text-rose-500 transition-colors cursor-pointer"
                title="Stop Audio"
              >
                <Square className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Interactive Text Display Column */}
          <div className="md:col-span-7 flex flex-col bg-[var(--surface-canvas)] rounded-[12px] border border-[var(--border-hairline)] p-4 overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-muted)]">
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Synchronized Sentence Stream
              </span>
              <span>
                {speechState.sentences.length > 0 ? (
                  `${speechState.currentSentenceIndex + 1} / ${speechState.sentences.length}`
                ) : (
                  '0 sentences'
                )}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto py-4 px-2 space-y-3 max-h-[380px]">
              {isExtracting ? (
                <div className="flex flex-col items-center justify-center h-48 space-y-3">
                  <div className="w-6 h-6 border-2 border-[#6a5fc1] border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs text-[var(--text-muted)]">Extracting document speech text...</span>
                </div>
              ) : speechState.sentences.length === 0 ? (
                <div className="text-center text-xs text-[var(--text-muted)] py-16">
                  No readable text extracted from this page.
                </div>
              ) : (
                speechState.sentences.map((sentence, idx) => {
                  const isActive = idx === speechState.currentSentenceIndex;
                  return (
                    <p
                      key={idx}
                      ref={isActive ? activeSentenceRef : null}
                      onClick={() => handleSentenceClick(idx)}
                      className={`p-2.5 rounded-[10px] text-xs sm:text-sm leading-relaxed cursor-pointer transition-all ${
                        isActive
                          ? 'bg-[#6a5fc1]/15 border border-[#6a5fc1]/40 text-[var(--text-primary)] font-medium shadow-sm'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]'
                      }`}
                    >
                      {sentence}
                    </p>
                  );
                })
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
