import { useCallback, useEffect, useRef, useState } from 'react';

export interface JapaneseSpeechState {
  isSupported: boolean;
  hasJapaneseVoice: boolean;
  speakingId: string | null;
  statusMessage: string | null;
  speak: (id: string, text: string, rate?: number) => void;
  stop: () => void;
}

export function useJapaneseSpeech(): JapaneseSpeechState {
  const [isSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;

    const loadVoices = () => {
      try {
        setVoices(synth.getVoices());
      } catch {
        setVoices([]);
      }
    };

    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);

    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
      try {
        synth.cancel();
      } catch {
        // ignore
      }
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, [isSupported]);

  const jaVoice =
    voices.find((v) => v.lang.toLowerCase() === 'ja-jp') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('ja')) ??
    null;

  const stop = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (isSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingId(null);
  }, [isSupported]);

  const speak = useCallback(
    (id: string, text: string, rate = 0.95) => {
      if (speakingId === id) {
        stop();
        return;
      }

      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }

      if (!isSupported) {
        setSpeakingId(id);
        setStatusMessage(
          'Browser speech audio is unavailable here — read the Kana and Romaji aloud to practice.'
        );
        fallbackTimerRef.current = window.setTimeout(() => {
          setSpeakingId(null);
        }, 1600);
        return;
      }

      try {
        const synth = window.speechSynthesis;
        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ja-JP';
        utterance.rate = rate;
        if (jaVoice) {
          utterance.voice = jaVoice;
        }

        let finished = false;
        utterance.onstart = () => {
          setSpeakingId(id);
          setStatusMessage(
            jaVoice
              ? null
              : 'Playing via system speech engine (install a ja-JP voice for best accent).'
          );
        };
        utterance.onend = () => {
          finished = true;
          setSpeakingId((curr) => (curr === id ? null : curr));
        };
        utterance.onerror = () => {
          finished = true;
          setSpeakingId((curr) => (curr === id ? null : curr));
          setStatusMessage(
            'Audio playback could not start on this device — use the Kana & Romaji guide below.'
          );
        };

        setSpeakingId(id);
        synth.speak(utterance);

        // Safety fallback in headless / muted browsers where onend never fires
        fallbackTimerRef.current = window.setTimeout(() => {
          if (!finished) {
            setSpeakingId((curr) => (curr === id ? null : curr));
          }
        }, 4500);
      } catch {
        setSpeakingId(null);
        setStatusMessage(
          'Speech synthesis is unavailable in this browser — practice using the Kana & Romaji.'
        );
      }
    },
    [isSupported, jaVoice, speakingId, stop]
  );

  return {
    isSupported,
    hasJapaneseVoice: Boolean(jaVoice),
    speakingId,
    statusMessage,
    speak,
    stop,
  };
}
