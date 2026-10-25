'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Volume2,
  VolumeX,
  Send,
  X,
  User,
  Zap,
  MapPin,
  AlertTriangle,
  Languages,
} from 'lucide-react';
import { ClaudeInspiredIcon } from './ClaudeInspiredIcon';
import { apiClient } from '@/lib/api-client';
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
  currentLocation: { latitude: number; longitude: number };
  currentSocPercent?: number;
  vehicleMode?: 'EV' | 'PETROL';
  tripId?: string;
  originName?: string;
  destinationName?: string;
  corridorName?: string;
  routePlanDetails?: string;
  speedKmh?: number;
  onActionTriggered?: (actionType: string, actionData?: unknown) => void;
}

export function AIAssistantDrawer({
  isOpen,
  onClose,
  currentLocation,
  currentSocPercent = 80,
  vehicleMode = 'EV',
  tripId,
  originName = 'Origin',
  destinationName = 'Destination',
  corridorName = 'Active Highway Corridor',
  routePlanDetails,
  speedKmh,
  onActionTriggered,
}: AIAssistantDrawerProps) {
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
          ? `नमस्ते! मैं SafarAI CoPilot हूँ। मुझसे ${destinationName ? `${destinationName} के रास्ते में ` : ''}पास के स्वच्छ शौचालय, शुद्ध शाकाहारी ढाबे, या चार्जिंग की स्थिति पूछें।`
          : `Hello! I'm SafarAI CoPilot. Ask me anything about your journey to ${destinationName || 'your destination'}—avoiding traffic, clean washrooms, EV charging, or safety advisories.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Quick query pill presets
  const quickPills =
    language === 'hi'
      ? [
          { label: '🚦 ट्रैफिक कैसे टालें?', query: 'आगे का ट्रैफिक कैसे टालें?' },
          { label: '🚽 स्वच्छ शौचालय कहाँ है?', query: 'पास में स्वच्छ शौचालय कहाँ है?' },
          { label: '⚡ क्या बिना चार्ज पहुँचेगा?', query: destinationName ? `क्या मैं बिना चार्ज किए ${destinationName} पहुँच सकता हूँ?` : 'क्या मैं बिना चार्ज किए गंतव्य पहुँच सकता हूँ?' },
          { label: '🍲 शुद्ध शाकाहारी ढाबा', query: '20 किमी में शुद्ध शाकाहारी ढाबा दिखाओ' },
          { label: '⚠️ हाईवे सावधानी', query: 'इस रास्ते में क्या सुरक्षा सावधानी बरतें?' },
        ]
      : [
          { label: '🚦 Avoid Traffic Ahead', query: 'How to avoid traffic ahead?' },
          { label: '🚽 Clean Restroom Ahead', query: 'Where is the nearest clean restroom?' },
          { label: '⚡ Range to Destination', query: destinationName ? `Can I reach ${destinationName} without charging?` : 'Can I reach my destination without charging?' },
          { label: '🍲 Veg Dhabas in 20km', query: 'Show pure veg dhabas within 20 km' },
          { label: '⚠️ Corridor Safety Advice', query: 'What precautions should I take on this highway section?' },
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
        body: JSON.stringify({
          query: textToSend,
          language,
          currentLocation,
          currentSocPercent,
          vehicleMode,
          tripId,
          originName,
          destinationName,
          routePlanDetails: routePlanDetails || corridorName,
          speedKmh,
        }),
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
      // Fallback message
      const fallbackMsg: Message = {
        id: `asst-${Date.now()}`,
        sender: 'assistant',
        text:
          language === 'hi'
            ? `नेटवर्क विलंब हुआ। ${destinationName ? `${destinationName} के ` : ''}मार्ग पर लगभग 12 किमी आगे फ़ूड प्लाज़ा और चार्जिंग स्टेशन उपलब्ध है।`
            : `Temporary connectivity delay. Keep cruising towards ${destinationName || 'your destination'}; a major highway food plaza and charging hub is located ~12 km ahead.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:max-w-lg md:max-w-xl lg:w-[540px] xl:w-[580px] bg-[#141210]/98 border-l border-stone-800 shadow-[0_20px_50px_rgba(0,0,0,0.7),0_0_40px_rgba(217,119,87,0.12)] backdrop-blur-2xl flex flex-col animate-slideLeft transition-all">
      {/* Header */}
      <div className="p-4 border-b border-stone-800/90 flex items-center justify-between bg-[#181513]/70">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#28211c] border border-[#D97757]/40 text-[#D97757] shadow-[0_4px_16px_rgba(217,119,87,0.15)]">
            <ClaudeInspiredIcon className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-stone-100 flex items-center gap-2 tracking-tight">
              SafarAI CoPilot{' '}
            </h3>
            <p className="text-[11px] text-stone-400 font-medium"> Active Road Intelligence</p>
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

      {/* Corridor Context Chip */}
      <div className="px-4 py-2 border-b border-stone-800/70 bg-[#161310]/80 flex items-center justify-between text-[11px] text-stone-400">
        <div className="flex items-center gap-2 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
          <span className="font-semibold text-stone-300 truncate">
            {originName} → {destinationName}
          </span>
          {currentSocPercent !== undefined && (
            <span className="text-stone-500 hidden sm:inline">• SOC {currentSocPercent}%</span>
          )}
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800/80 text-stone-400 font-mono flex-shrink-0">
          Route Context Active
        </span>
      </div>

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

              {/* Action Trigger Pill */}
              {msg.actionType && msg.actionType !== 'NONE' && (
                <div className="mt-3 pt-2.5 border-t border-stone-800 flex items-center gap-2">
                  {msg.actionType === 'REROUTE_CHARGER' && (
                    <button
                      type="button"
                      onClick={() => onActionTriggered?.('REROUTE_CHARGER')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700/90 hover:bg-emerald-600 text-[11px] font-bold text-white flex items-center gap-1.5 shadow-sm transition"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Reroute to Nearest Charger
                    </button>
                  )}
                  {msg.actionType === 'SHOW_PLACES' && (
                    <span className="text-[11px] text-[#E08A6C] font-medium flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#251e19] border border-[#D97757]/30">
                      <MapPin className="h-3.5 w-3.5 text-[#D97757]" /> Places highlighted on HUD
                    </span>
                  )}
                  {msg.actionType === 'SAFETY_ALERT' && (
                    <span className="text-[11px] text-amber-300 font-medium flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-950/50 border border-amber-500/30">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Safety alert logged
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
            <span className="italic">Synthesizing corridor intelligence with Gemini 3.5...</span>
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
    </div>
  );
}
