'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Volume2,
  VolumeX,
  Send,
  X,
  User,
  MapPin,
  AlertTriangle,
  Languages,
} from 'lucide-react';
import { ClaudeInspiredIcon } from './ClaudeInspiredIcon';
import { apiClient } from '@/lib/api-client';
import { buildCopilotQueryPayload, hasTripContext } from '@/lib/copilot-context';
import { COPILOT_LOCATION_EXPLANATION } from '@/lib/device-location';
import { Sheet } from '@/components/ui/dialog';
import { AssistantQueryResponse } from '@safarai/types';

/**
 * The part of the Web Speech API's SpeechRecognition used here. TypeScript's DOM library declares the
 * result types (SpeechRecognitionResultList) but not SpeechRecognition itself.
 */
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  audioText?: string;
  actionType?: string;
  timestamp: string;
}

export interface AIAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** A real device position fix, or null. Never a default location. */
  currentLocation: { latitude: number; longitude: number } | null;
  /** Asks for the device location after the traveler taps "Share my location"; omitted where not offered. */
  onRequestLocation?: () => void;
  isRequestingLocation?: boolean;
  /** Why the last location request failed (denied, unsupported, timed out); null otherwise. */
  locationMessage?: string | null;
  /** Battery level from an authoritative source; omitted when unknown. */
  currentSocPercent?: number;
  vehicleMode?: 'EV' | 'PETROL';
  tripId?: string;
  originName?: string;
  destinationName?: string;
  routePlanDetails?: string;
  /** Speed reported by the device; omitted when unknown. */
  speedKmh?: number;
}

export function AIAssistantDrawer({
  isOpen,
  onClose,
  currentLocation,
  onRequestLocation,
  isRequestingLocation = false,
  locationMessage = null,
  currentSocPercent,
  vehicleMode = 'EV',
  tripId,
  originName,
  destinationName,
  routePlanDetails,
  speedKmh,
}: AIAssistantDrawerProps) {
  const tripKnown = hasTripContext({ originName, destinationName });
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text:
        language === 'hi'
          ? `नमस्ते! मैं SafarAI CoPilot हूँ। ${tripKnown ? `आपकी ट्रिप: ${originName} से ${destinationName}।` : 'अभी कोई सक्रिय ट्रिप जानकारी उपलब्ध नहीं है।'} पास के शौचालय, ढाबे या सुरक्षा सलाह के बारे में पूछें।`
          : `Hello! I'm SafarAI CoPilot. ${tripKnown ? `Trip: ${originName} ➔ ${destinationName}.` : 'No active trip context is available.'} Ask me about nearby restrooms, food stops or safety advisories.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Quick query pill presets. Traffic and range are not offered: no live traffic source is connected and
  // the assistant does not calculate range or reachability.
  const quickPills =
    language === 'hi'
      ? [
          { label: '🚽 शौचालय कहाँ है?', query: 'पास में शौचालय कहाँ है?' },
          { label: '🍲 शुद्ध शाकाहारी ढाबा', query: '20 किमी में शुद्ध शाकाहारी ढाबा दिखाओ' },
          { label: '⚠️ हाईवे सावधानी', query: 'इस रास्ते में क्या सुरक्षा सावधानी बरतें?' },
        ]
      : [
          { label: '🚽 Nearby Restroom', query: 'Where is the nearest restroom?' },
          { label: '🍲 Veg Dhabas in 20km', query: 'Show pure veg dhabas within 20 km' },
          { label: '⚠️ Safety Advisories', query: 'What safety advisories apply here?' },
        ];

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Speech Synthesis (Audio Readback)
  const speakText = (text: string) => {
    if (!audioEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = 1.05;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  };

  // Web Speech API for voice dictation
  const toggleListening = () => {
    if (typeof window === 'undefined') return;
    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Speech recognition is not supported by your browser.');
      return;
    }

    if (isListening) {
      speechRecognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setQuery(transcript);
        handleSendQuery(transcript);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSendQuery = async (queryText?: string) => {
    const textToSend = (queryText || query).trim();
    if (!textToSend || isLoading) return;

    const userMessage: Message = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setQuery('');
    setIsLoading(true);

    try {
      const res = await apiClient<AssistantQueryResponse>('/copilot/query', {
        method: 'POST',
        body: JSON.stringify(
          buildCopilotQueryPayload(textToSend, language, {
            currentLocation,
            currentSocPercent,
            vehicleMode,
            tripId,
            originName,
            destinationName,
            routePlanDetails,
            speedKmh,
          })
        ),
      });

      // apiClient unwraps the API envelope; also accept a response that arrives wrapped once more.
      const responseData = (res as AssistantQueryResponse & { data?: AssistantQueryResponse })?.data || res;
      if (responseData && responseData.answer) {
        const assistantMsg: Message = {
          id: `asst-${Date.now()}`,
          sender: 'assistant',
          text: responseData.answer,
          audioText: responseData.audioText,
          actionType: responseData.actionType,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (responseData.audioText) {
          speakText(responseData.audioText);
        }
      }
    } catch {
      // The assistant could not be reached: say so and invent nothing in its place.
      const fallbackMsg: Message = {
        id: `asst-${Date.now()}`,
        sender: 'assistant',
        text:
          language === 'hi'
            ? 'सहायक से संपर्क नहीं हो सका। अभी कोई उत्तर उपलब्ध नहीं है।'
            : 'The assistant could not be reached. No answer is available right now.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  // A modal sheet (components/ui/dialog.tsx): focus moves in and is trapped, Escape and the backdrop close it,
  // and focus returns to the Copilot button. The drawer's own styling is restyled in a later step.
  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      aria-labelledby="copilot-drawer-title"
      className="sm:max-w-lg md:max-w-xl lg:w-[540px] xl:w-[580px] bg-[#141210] border-l border-stone-800"
    >
      {/* Header */}
      <div className="p-4 border-b border-stone-800/90 flex items-center justify-between bg-[#181513]/70">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#28211c] border border-[#D97757]/40 text-[#D97757] shadow-[0_4px_16px_rgba(217,119,87,0.15)]">
            <ClaudeInspiredIcon className="h-6 w-6" />
          </div>
          <div>
            <h3 id="copilot-drawer-title" className="text-base font-bold text-stone-100 flex items-center gap-2 tracking-tight">
              SafarAI CoPilot{' '}
            </h3>
            <p className="text-[11px] text-stone-400 font-medium">Travel assistant</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1f1b18] hover:bg-[#2a2420] border border-stone-800 text-xs font-semibold text-stone-300 hover:text-[#D97757] transition-all"
            title="Toggle English / Hindi"
          >
            <Languages className="h-3.5 w-3.5 text-[#D97757]" />
            <span>{language === 'en' ? 'EN' : 'हिंदी'}</span>
          </button>

          {/* Audio Readback Mute Toggle */}
          <button
            type="button"
            onClick={() => {
              if (isSpeaking && typeof window !== 'undefined') window.speechSynthesis.cancel();
              setAudioEnabled(!audioEnabled);
            }}
            className={`p-2 rounded-lg border text-xs transition-colors ${
              audioEnabled
                ? 'border-[#D97757]/40 bg-[#2b1f1a] text-[#E08A6C]'
                : 'border-stone-800 bg-[#1a1715] text-stone-500'
            }`}
            title={audioEnabled ? 'Audio speech active' : 'Speech muted'}
          >
            {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800/80 transition-colors"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Context Chip: only what is actually known */}
      <div
        className="px-4 py-2 border-b border-stone-800/70 bg-[#161310]/80 flex items-center justify-between text-[11px] text-stone-400"
        data-testid="copilot-context-chip"
      >
        <div className="flex items-center gap-2 truncate">
          <span className="font-semibold text-stone-300 truncate">
            {tripKnown ? `${originName} → ${destinationName}` : 'No active trip context available'}
          </span>
          <span className="text-stone-500 hidden sm:inline">
            • {currentSocPercent !== undefined ? `Battery ${currentSocPercent}%` : 'Battery unavailable'}
          </span>
        </div>
        {currentLocation || !onRequestLocation ? (
          <span className="text-xs px-2 py-0.5 rounded bg-stone-800/80 text-stone-300 flex-shrink-0">
            {currentLocation ? 'Device location shared' : 'Location not shared'}
          </span>
        ) : (
          <button
            type="button"
            onClick={onRequestLocation}
            disabled={isRequestingLocation}
            aria-describedby="copilot-location-explanation"
            className="text-xs px-2.5 py-1 rounded-md border border-stone-600 text-stone-100 hover:bg-stone-800 disabled:opacity-60 flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            data-testid="copilot-share-location"
          >
            {isRequestingLocation ? 'Locating…' : 'Share my location'}
          </button>
        )}
      </div>
      {!currentLocation && onRequestLocation && (
        <div className="px-4 py-2 border-b border-stone-800/70 text-xs text-stone-400 space-y-1">
          <p id="copilot-location-explanation">{COPILOT_LOCATION_EXPLANATION}</p>
          {locationMessage && (
            <p role="alert" className="text-amber-300" data-testid="copilot-location-error">
              {locationMessage}
            </p>
          )}
        </div>
      )}

      {/* Quick Pills Bar */}
      <div className="p-3 border-b border-stone-800/80 bg-[#161311]/50 overflow-x-auto scrollbar-none flex gap-2">
        {quickPills.map((pill, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendQuery(pill.query)}
            disabled={isLoading}
            className="flex-shrink-0 px-3.5 py-1.5 rounded-full bg-[#1e1a17] border border-stone-800/90 hover:border-[#D97757]/50 hover:bg-[#29221c] text-xs font-medium text-stone-300 hover:text-[#E8957A] transition-all"
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.sender === 'assistant' && (
              <div className="flex-shrink-0 w-8 h-8 rounded-xl bg-[#251e19] border border-[#D97757]/30 flex items-center justify-center text-[#D97757] shadow-sm">
                <ClaudeInspiredIcon className="h-5 w-5" />
              </div>
            )}

            <div
              className={`max-w-[85%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-gradient-to-r from-[#C25E3E] to-[#D97757] text-white font-medium rounded-tr-none shadow-md'
                  : 'bg-[#1c1916] border border-stone-800/80 text-stone-200 rounded-tl-none shadow-sm'
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>

              {/* Source label. No charger reroute is offered: rerouting is a planner decision. */}
              {(msg.actionType === 'SHOW_PLACES' || msg.actionType === 'SAFETY_ALERT') && (
                <div className="mt-3 pt-2.5 border-t border-stone-800 flex items-center gap-2">
                  {msg.actionType === 'SHOW_PLACES' && (
                    <span className="text-[11px] text-[#E08A6C] font-medium flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#251e19] border border-[#D97757]/30">
                      <MapPin className="h-3.5 w-3.5 text-[#D97757]" /> From SafarAI curated place records
                    </span>
                  )}
                  {msg.actionType === 'SAFETY_ALERT' && (
                    <span className="text-[11px] text-amber-300 font-medium flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-950/50 border border-amber-500/30">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> From SafarAI curated advisories
                    </span>
                  )}
                </div>
              )}

              <span className={`mt-1.5 block text-[10px] text-right ${msg.sender === 'user' ? 'text-orange-200/80' : 'text-stone-500'}`}>
                {msg.timestamp}
              </span>
            </div>

            {msg.sender === 'user' && (
              <div className="flex-shrink-0 w-8 h-8 rounded-xl bg-[#2b2520] border border-stone-700 flex items-center justify-center text-stone-300">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-3 text-xs text-stone-400 py-1.5 px-2">
            <div className="w-4 h-4 rounded-full border-2 border-[#D97757] border-t-transparent animate-spin" />
            <span className="italic">Waiting for the assistant...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Active Voice Listening Wave Visualizer */}
      {isListening && (
        <div className="px-4 py-2.5 bg-[#2a1d17] border-t border-[#D97757]/40 flex items-center justify-between text-xs text-[#E8957A] animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#D97757] animate-ping" />
            <span className="font-semibold">Listening for road query...</span>
          </div>
          {/* Animated 5-bar Sound Wave Equalizer */}
          <div className="flex items-center gap-1 h-4">
            <span className="w-1 bg-[#D97757] rounded-full animate-pulse h-3" />
            <span className="w-1 bg-[#E8957A] rounded-full animate-pulse h-4" />
            <span className="w-1 bg-[#D97757] rounded-full animate-pulse h-2.5" />
            <span className="w-1 bg-[#F3B49F] rounded-full animate-pulse h-4" />
            <span className="w-1 bg-[#D97757] rounded-full animate-pulse h-3" />
          </div>
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendQuery();
        }}
        className="p-3.5 border-t border-stone-800 bg-[#161311] flex items-center gap-2.5"
      >
        {/* Voice Dictation Button */}
        <button
          type="button"
          onClick={toggleListening}
          className={`p-2.5 rounded-xl border transition-colors ${
            isListening
              ? 'bg-[#D97757] border-[#E8957A] text-white animate-pulse'
              : 'bg-[#221e1a] border-stone-800 text-stone-300 hover:text-[#D97757] hover:border-[#D97757]/40'
          }`}
          title={isListening ? 'Listening... click to stop' : 'Tap to speak query'}
        >
          <Mic className="h-4 w-4" />
        </button>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            language === 'hi'
              ? 'मार्ग सम्बन्धी प्रश्न पूछें (उदा. ट्रैफिक, ढाबा)...'
              : 'Ask highway question (e.g. avoid traffic, food)...'
          }
          className="flex-1 bg-[#0e0d0c] border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-stone-100 placeholder-stone-500 focus:outline-none focus:border-[#D97757]/70 focus:ring-1 focus:ring-[#D97757]/30 transition-all"
        />

        <button
          type="submit"
          disabled={!query.trim() || isLoading}
          className="p-2.5 rounded-xl bg-[#D97757] hover:bg-[#C25E3E] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors shadow-sm"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </Sheet>
  );
}
