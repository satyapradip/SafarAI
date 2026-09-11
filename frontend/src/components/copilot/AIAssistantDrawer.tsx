'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Mic,
  Volume2,
  VolumeX,
  Send,
  X,
  Bot,
  User,
  Zap,
  MapPin,
  AlertTriangle,
  Loader2,
  Languages,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { AssistantQueryResponse } from '@safarai/types';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  audioText?: string;
  actionType?: string;
  timestamp: string;
}

interface AIAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentLocation: { latitude: number; longitude: number };
  currentSocPercent?: number;
  vehicleMode?: 'EV' | 'PETROL';
  tripId?: string;
  onActionTriggered?: (actionType: string, actionData?: unknown) => void;
}

export function AIAssistantDrawer({
  isOpen,
  onClose,
  currentLocation,
  currentSocPercent,
  vehicleMode = 'EV',
  tripId,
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
          ? 'नमस्ते! मैं SafarAI CoPilot हूँ। मुझसे पास के स्वच्छ शौचालय, शुद्ध शाकाहारी ढाबे, या चार्जिंग की स्थिति पूछें।'
          : "Hello! I'm your SafarAI Highway CoPilot. Ask me about nearby clean restrooms, veg dhabas, EV range, or road advisories.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const speechRecognitionRef = useRef<any>(null);

  // Quick query pill presets
  const quickPills =
    language === 'hi'
      ? [
          { label: '🚽 स्वच्छ शौचालय कहाँ है?', query: 'पास में स्वच्छ शौचालय कहाँ है?' },
          { label: '⚡ क्या बिना चार्ज पहुँचेगा?', query: 'क्या मैं बिना चार्ज किए पुणे पहुँच सकता हूँ?' },
          { label: '🍲 शुद्ध शाकाहारी ढाबा (20 किमी)', query: '20 किमी में शुद्ध शाकाहारी ढाबा दिखाओ' },
          { label: '⚠️ घाट में क्या सावधानी बरतें?', query: 'इस घाट में क्या सावधानी बरतें?' },
        ]
      : [
          { label: '🚽 Cleanest Restroom Ahead', query: 'Where is the nearest clean restroom?' },
          { label: '⚡ Can I Reach Next Stop?', query: 'Can I reach destination without charging?' },
          { label: '🍲 Veg Dhabas in 20km', query: 'Show pure veg dhabas within 20 km' },
          { label: '⚠️ Highway Scam Radar', query: 'What are the scam warnings for this highway section?' },
        ];

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Speech Synthesis (Audio Readback)
  const speakText = (text: string) => {
    if (!audioEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = 1.05;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  // Web Speech API for voice dictation
  const toggleListening = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition: any; webkitSpeechRecognition: any }).SpeechRecognition ||
      (window as unknown as { SpeechRecognition: any; webkitSpeechRecognition: any }).webkitSpeechRecognition;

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
      recognition.onresult = (event: any) => {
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
        }),
      });

      const responseData = (res as any)?.data || res;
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
            ? 'क्षमा करें, नेटवर्क धीमा है। पास के टोल प्लाज़ा या ढाबे पर रुकने की सलाह दी जाती है।'
            : 'Connection slow. We advise pulling into the nearest monitored toll plaza or fuel station.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-slate-950/95 border-l border-cyan-500/30 shadow-[0_0_50px_rgba(6,182,212,0.25)] backdrop-blur-2xl flex flex-col animate-slideLeft">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-cyan-600/20 border border-cyan-400 text-cyan-300">
            <Sparkles className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-100 flex items-center gap-1.5">
              SafarAI CoPilot <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/40 text-cyan-300">AI</span>
            </h3>
            <p className="text-[11px] text-slate-400">Gemini 2.5 Flash Lite • Hands-Free</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-300 transition"
            title="Toggle English / Hindi"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{language === 'en' ? 'EN' : 'हिंदी'}</span>
          </button>

          {/* Audio Readback Mute Toggle */}
          <button
            type="button"
            onClick={() => {
              if (isSpeaking) window.speechSynthesis.cancel();
              setAudioEnabled(!audioEnabled);
            }}
            className={`p-1.5 rounded-lg border text-xs ${
              audioEnabled
                ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            }`}
            title={audioEnabled ? 'Audio speech active' : 'Speech muted'}
          >
            {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Quick Pills Bar */}
      <div className="p-3 border-b border-slate-800/80 bg-slate-900/40 overflow-x-auto scrollbar-none flex gap-2">
        {quickPills.map((pill, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendQuery(pill.query)}
            disabled={isLoading}
            className="flex-shrink-0 px-3 py-1.5 rounded-full bg-slate-800/90 border border-slate-700 hover:border-cyan-400 hover:bg-cyan-950/40 text-xs font-medium text-slate-200 transition"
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
            className={`flex items-start gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.sender === 'assistant' && (
              <div className="flex-shrink-0 w-7 h-7 rounded-lg bg-cyan-900/60 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
                <Bot className="h-4 w-4" />
              </div>
            )}

            <div
              className={`max-w-[82%] rounded-2xl p-3 text-xs sm:text-sm ${
                msg.sender === 'user'
                  ? 'bg-cyan-600 text-white rounded-tr-none'
                  : 'bg-slate-900/90 border border-slate-800 text-slate-200 rounded-tl-none'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

              {/* Action Trigger Pill */}
              {msg.actionType && msg.actionType !== 'NONE' && (
                <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center gap-1.5">
                  {msg.actionType === 'REROUTE_CHARGER' && (
                    <button
                      type="button"
                      onClick={() => onActionTriggered?.('REROUTE_CHARGER')}
                      className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white flex items-center gap-1"
                    >
                      <Zap className="h-3 w-3" />
                      Reroute to Nearest Charger
                    </button>
                  )}
                  {msg.actionType === 'SHOW_PLACES' && (
                    <span className="text-[11px] text-cyan-300 font-semibold flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> Places highlighted on HUD
                    </span>
                  )}
                  {msg.actionType === 'SAFETY_ALERT' && (
                    <span className="text-[11px] text-amber-400 font-semibold flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> Safety alert logged
                    </span>
                  )}
                </div>
              )}

              <span className="mt-1 block text-[10px] text-slate-400 text-right">
                {msg.timestamp}
              </span>
            </div>

            {msg.sender === 'user' && (
              <div className="flex-shrink-0 w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}
        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
            <span>Consulting highway corridor intelligence...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Active Voice Listening Wave Visualizer */}
      {isListening && (
        <div className="px-4 py-2 bg-red-950/80 border-t border-red-500/40 flex items-center justify-between text-xs text-red-300 animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
            <span className="font-bold">Listening for road query...</span>
          </div>
          {/* Animated 5-bar Sound Wave Equalizer */}
          <div className="flex items-center gap-1 h-4">
            <span className="w-1 bg-red-400 rounded-full animate-pulse h-3" />
            <span className="w-1 bg-red-300 rounded-full animate-pulse h-4" />
            <span className="w-1 bg-red-400 rounded-full animate-pulse h-2.5" />
            <span className="w-1 bg-red-200 rounded-full animate-pulse h-4" />
            <span className="w-1 bg-red-400 rounded-full animate-pulse h-3" />
          </div>
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendQuery();
        }}
        className="p-3 border-t border-slate-800 bg-slate-900/60 flex items-center gap-2"
      >
        {/* Voice Dictation Button */}
        <button
          type="button"
          onClick={toggleListening}
          className={`p-2.5 rounded-xl border transition ${
            isListening
              ? 'bg-red-600 border-red-400 text-white animate-pulse'
              : 'bg-slate-800 border-slate-700 text-cyan-400 hover:bg-slate-700'
          }`}
          title={isListening ? 'Listening... click to stop' : 'Tap to speak query'}
        >
          {isListening ? <Mic className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={language === 'hi' ? 'प्रश्न पूछें (उदा. पास में ढाबा)...' : 'Ask road question (e.g. clean washroom)...'}
          className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />

        <button
          type="submit"
          disabled={!query.trim() || isLoading}
          className="p-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
