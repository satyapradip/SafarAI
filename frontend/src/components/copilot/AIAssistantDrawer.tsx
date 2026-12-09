'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Mic, Volume2, VolumeX, Send, X, Languages, MessageSquareText } from 'lucide-react';
import { apiClient, getSessionEpoch } from '@/lib/api-client';
import { buildCopilotQueryPayload } from '@/lib/copilot-context';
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
  stationId?: string;
  tripId?: string;
}

export function AIAssistantDrawer({
  isOpen,
  onClose,
  currentLocation,
  onRequestLocation,
  isRequestingLocation = false,
  locationMessage = null,
  tripId,
  stationId,
}: AIAssistantDrawerProps) {
  const [tripLabel, setTripLabel] = useState<string>();
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (!tripId) return;
    const controller = new AbortController();
    const epoch = getSessionEpoch();
    apiClient<{ label: string }>('/copilot/trips/' + encodeURIComponent(tripId), {
      signal: controller.signal,
    })
      .then((trip) => {
        if (!controller.signal.aborted && epoch === getSessionEpoch()) setTripLabel(trip.label);
      })
      .catch(() => {
        /* The drawer keeps general guidance when trip details are unavailable. */
      });
    return () => controller.abort();
  }, [tripId]);
  useEffect(
    () => () => {
      pending.current?.abort();
      const recognition = speechRecognitionRef.current;
      if (recognition) {
        recognition.onresult = null;
        recognition.onend = null;
        recognition.onerror = null;
        recognition.stop();
      }
      window.speechSynthesis?.cancel();
    },
    []
  );
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'nearest' });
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
    const SpeechRecognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Speech input is unavailable in this browser. Type your question below.');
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
    if (!textToSend || pending.current) return;
    const controller = new AbortController();
    const epoch = getSessionEpoch();
    const current = () => !controller.signal.aborted && epoch === getSessionEpoch();
    pending.current = controller;
    setError('');

    const userMessage: Message = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: textToSend,
    };

    setMessages((prev) => [...prev, userMessage]);
    setQuery('');
    setIsLoading(true);

    try {
      const responseData = await apiClient<AssistantQueryResponse>('/copilot/query', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify(
          buildCopilotQueryPayload(textToSend, language, {
            currentLocation,
            tripId,
            stationId,
          })
        ),
      });

      if (!current()) return;
      if (!responseData?.answer) throw new Error('Missing answer');
      if (responseData.tripLabel) setTripLabel(responseData.tripLabel);
      const assistantMsg: Message = {
        id: `asst-${Date.now()}`,
        sender: 'assistant',
        text: responseData.answer,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (responseData.audioText) speakText(responseData.audioText);
    } catch {
      if (current()) {
        setMessages((prev) => prev.filter((message) => message.id !== userMessage.id));
        setQuery((current) => current || textToSend);
        setError(
          language === 'hi'
            ? 'उत्तर नहीं मिला। फिर प्रयास करें।'
            : 'Could not load an answer. Your question is ready to retry.'
        );
      }
    } finally {
      if (pending.current === controller) pending.current = null;
      if (current()) setIsLoading(false);
    }
  };

  const hi = language === 'hi';
  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      aria-labelledby="copilot-drawer-title"
      className="flex h-full w-full flex-col bg-surface text-slate-900 sm:max-w-lg"
    >
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 p-4">
        <h2 id="copilot-drawer-title" className="flex items-center gap-2 text-lg font-semibold">
          <MessageSquareText aria-hidden="true" />
          SafarAI CoPilot
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Toggle English / Hindi"
            className="p-2"
            onClick={() => setLanguage(hi ? 'en' : 'hi')}
          >
            <Languages className="inline h-4 w-4" /> {hi ? 'हिं' : 'EN'}
          </button>
          <button
            type="button"
            aria-label="Read answers aloud"
            aria-pressed={audioEnabled}
            className="p-2"
            onClick={() => {
              if (isSpeaking) window.speechSynthesis?.cancel();
              setAudioEnabled(!audioEnabled);
            }}
          >
            {audioEnabled ? <Volume2 /> : <VolumeX />}
          </button>
          <button type="button" aria-label="Close assistant" className="p-2" onClick={onClose}>
            <X />
          </button>
        </div>
      </header>
      <p className="border-b border-slate-200 px-5 py-3 text-sm" data-testid="copilot-context-chip">
        {tripLabel ??
          (tripId
            ? hi
              ? 'चुनी यात्रा · उत्तर के साथ विवरण'
              : 'Selected trip · details appear with your answer'
            : hi
              ? 'सामान्य यात्रा प्रश्न'
              : 'General travel questions')}
      </p>
      <div role="log" aria-live="polite" className="min-h-0 flex-1 space-y-5 overflow-auto p-5">
        {messages.length === 0 && (
          <section className="space-y-4 py-3">
            <h3 className="text-xl font-semibold">
              {hi ? 'यात्रा के लिए क्या जानना है?' : 'What do you need for the road?'}
            </h3>
            {(hi
              ? ['यात्रा की दूरी क्या है?', 'क्या बे खाली है?', 'यात्रा का खर्च कैसे निकालूँ?']
              : ['How long is my route?', 'Is a bay free now?', 'How do I estimate trip cost?']
            ).map((question) => (
              <button
                type="button"
                key={question}
                onClick={() => handleSendQuery(question)}
                className="block text-left text-sm text-action underline underline-offset-4"
              >
                {question}
              </button>
            ))}
          </section>
        )}
        {messages.map((message) => (
          <div
            key={message.id}
            className={
              message.sender === 'user' ? 'ml-8 rounded-lg bg-slate-100 p-3 text-slate-900' : 'mr-3'
            }
          >
            <span className="text-xs font-semibold">
              {message.sender === 'user' ? (hi ? 'आप' : 'You') : 'SafarAI'}
            </span>
            <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed">
              {message.text}
            </p>
          </div>
        ))}
        {isLoading && <p role="status">{hi ? 'जानकारी देख रहे हैं…' : 'Checking trip details…'}</p>}
        <div ref={messagesEndRef} />
      </div>
      <footer className="space-y-3 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {onRequestLocation && (
          <details className="text-xs">
            <summary className="cursor-pointer">{hi ? 'डिवाइस स्थान' : 'Device location'}</summary>
            <p id="copilot-location-explanation" className="my-2">
              {COPILOT_LOCATION_EXPLANATION}
            </p>
            {currentLocation ? (
              'Device location shared'
            ) : (
              <button
                type="button"
                data-testid="copilot-share-location"
                aria-describedby="copilot-location-explanation"
                onClick={onRequestLocation}
                disabled={isRequestingLocation}
                className="text-action underline"
              >
                Share my location
              </button>
            )}
            {locationMessage && <p role="alert">{locationMessage}</p>}
          </details>
        )}
        {error && (
          <p role="alert" className="text-sm">
            {error}
          </p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSendQuery();
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="copilot-question" className="sr-only">
            {hi ? 'यात्रा प्रश्न' : 'Travel question'}
          </label>
          <input
            id="copilot-question"
            maxLength={2000}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={hi ? 'यात्रा के बारे में पूछें' : 'Ask about your trip'}
            className="min-w-0 flex-1 rounded-lg border border-slate-400 bg-transparent p-3 text-base"
          />
          <button
            type="button"
            aria-label="Dictate travel question"
            aria-pressed={isListening}
            onClick={toggleListening}
            className="p-2"
          >
            <Mic />
          </button>
          <button
            type="submit"
            aria-label="Send question"
            disabled={isLoading || !query.trim()}
            className="rounded-lg bg-action p-3 text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </footer>
    </Sheet>
  );
}
