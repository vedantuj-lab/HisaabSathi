import { VoiceLanguage } from '../types/hisaab.ts';

export interface SpeechRecognitionResult {
  transcript: string;
  confidence: number;
  provider: string;
}

export function getSpeechLangCode(lang: VoiceLanguage): string {
  switch (lang) {
    case 'hi-IN':
      return 'hi-IN';
    case 'mr-IN':
      return 'mr-IN';
    case 'hinglish':
    case 'en-IN':
    default:
      return 'en-IN';
  }
}

export function isBrowserSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
  );
}

export function isMediaRecorderAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(navigator?.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function isSpeechSynthesisAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

// Active audio playback state across server Audio and browser SpeechSynthesis
let activeAudioEl: HTMLAudioElement | null = null;

export function stopAllAudio() {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function pauseAudioPlayback(): boolean {
  if (activeAudioEl && !activeAudioEl.paused) {
    activeAudioEl.pause();
    return true;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      return true;
    }
  }
  return false;
}

export function resumeAudioPlayback(): boolean {
  if (activeAudioEl && activeAudioEl.paused) {
    activeAudioEl.play().catch(() => {});
    return true;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      return true;
    }
  }
  return false;
}

export function speakText(text: string, lang: VoiceLanguage) {
  speakResponseAudio({ text, lang }).catch(() => {});
}

export async function speakResponseAudio(params: {
  text: string;
  lang: VoiceLanguage;
  tryServerTts?: (
    text: string,
    lang: VoiceLanguage
  ) => Promise<{ configured: boolean; audioBase64?: string; mimeType?: string }>;
  onStateChange?: (state: 'playing' | 'paused' | 'idle') => void;
  onAudioUnavailable?: (reason: string) => void;
}) {
  const { text, lang, tryServerTts, onStateChange, onAudioUnavailable } = params;
  if (!text?.trim()) return;

  stopAllAudio();

  if (tryServerTts) {
    try {
      const serverTts = await tryServerTts(text, lang);
      if (serverTts.configured && serverTts.audioBase64) {
        const audio = new Audio(
          `data:${serverTts.mimeType || 'audio/wav'};base64,${serverTts.audioBase64}`
        );
        activeAudioEl = audio;
        audio.onplay = () => onStateChange?.('playing');
        audio.onpause = () => {
          if (!audio.ended) onStateChange?.('paused');
        };
        audio.onended = () => {
          activeAudioEl = null;
          onStateChange?.('idle');
        };
        audio.onerror = () => {
          activeAudioEl = null;
          onStateChange?.('idle');
          onAudioUnavailable?.('Audio playback failed; full text response remains visible.');
        };
        await audio.play();
        return;
      }
    } catch {
      // Fall through cleanly to browser speechSynthesis
    }
  }

  if (!isSpeechSynthesisAvailable()) {
    onStateChange?.('idle');
    onAudioUnavailable?.(
      'Audio playback is unavailable in this browser. The complete response text is displayed above.'
    );
    return;
  }

  try {
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = getSpeechLangCode(lang);
    utterance.lang = targetLang;
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices?.() || [];
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.split('-')[0].toLowerCase()));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => onStateChange?.('playing');
    utterance.onpause = () => onStateChange?.('paused');
    utterance.onresume = () => onStateChange?.('playing');
    utterance.onend = () => onStateChange?.('idle');
    utterance.onerror = () => {
      onStateChange?.('idle');
      onAudioUnavailable?.('Audio output interrupted; text response remains available.');
    };
    onStateChange?.('playing');
    window.speechSynthesis.speak(utterance);
  } catch {
    onStateChange?.('idle');
    onAudioUnavailable?.('Browser speech playback failed; text response remains visible.');
  }
}

export function startBrowserSpeechRecognition(
  lang: VoiceLanguage,
  onResult: (result: SpeechRecognitionResult) => void,
  onError: (msg: string) => void
): () => void {
  const SpeechRecognitionCtor =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRecognitionCtor) {
    onError(
      'Live browser speech recognition is unavailable in this browser/frame. Use server recording (when configured) or type/edit your message below.'
    );
    return () => {};
  }

  const recognition = new SpeechRecognitionCtor();
  recognition.lang = getSpeechLangCode(lang);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  let finished = false;

  recognition.onresult = (event: any) => {
    finished = true;
    const res = event.results?.[0]?.[0];
    const transcript = String(res?.transcript || '').trim();
    const confidence = typeof res?.confidence === 'number' ? res.confidence : 0.78;
    if (!transcript) {
      onError('Silence or unclear audio detected. Please speak clearly or type below.');
      return;
    }
    onResult({
      transcript,
      confidence,
      provider: 'Web Speech API',
    });
  };

  recognition.onerror = (event: any) => {
    finished = true;
    const code = String(event?.error || 'unknown');
    if (code === 'no-speech') {
      onError('Background noise or silence detected (no speech). Please repeat clearly.');
    } else if (code === 'not-allowed' || code === 'service-not-allowed') {
      onError('Microphone permission denied. Enable mic access or type your message below.');
    } else if (code === 'audio-capture') {
      onError('No working microphone detected on this device. Please type your request below.');
    } else if (code === 'network') {
      onError('Network interruption during speech recognition. Retry or type your message.');
    } else if (code === 'language-not-supported') {
      onError('Selected speech language is unavailable in this browser mic; try Hinglish/English or type directly.');
    } else if (code !== 'aborted') {
      onError(`Speech capture paused (${code}). Try repeating or typing below.`);
    }
  };

  recognition.onend = () => {
    if (!finished) {
      onError('Listening stopped before clear speech was captured. Retry or type below.');
    }
  };

  try {
    recognition.start();
  } catch (err: any) {
    onError(err?.message || 'Could not start microphone listening.');
  }

  return () => {
    finished = true;
    try {
      recognition.stop();
    } catch {
      // ignore stop errors
    }
  };
}

export async function startServerAudioRecording(
  onAudioReady: (audioBase64: string, mimeType: string) => void,
  onError: (msg: string) => void
): Promise<() => void> {
  if (!isMediaRecorderAvailable()) {
    onError('Audio recording is not supported in this browser. Type your request below.');
    return () => {};
  }

  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let cancelled = false;

  const cleanupTracks = () => {
    stream?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    stream = null;
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    recorder = new MediaRecorder(stream, { mimeType });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      cleanupTracks();
      if (cancelled) return;
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size < 400) {
        onError('Recording was empty or too short. Please speak clearly.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const resultStr = String(reader.result || '');
        const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
        if (!base64) {
          onError('Could not encode audio recording.');
          return;
        }
        onAudioReady(base64, mimeType.split(';')[0]);
      };
      reader.readAsDataURL(blob);
    };

    recorder.onerror = () => {
      cleanupTracks();
      onError('Microphone audio recording failed.');
    };

    recorder.start();
  } catch (err: any) {
    cleanupTracks();
    const msg = String(err?.name || err?.message || '');
    if (msg.includes('NotAllowed') || msg.includes('Permission')) {
      onError('Microphone permission denied. Allow mic access or type your message below.');
    } else if (msg.includes('NotFound')) {
      onError('No microphone device found. Please type your request below.');
    } else {
      onError(`Could not access microphone (${msg || 'device error'}).`);
    }
    return () => {};
  }

  return () => {
    try {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        cancelled = true;
        cleanupTracks();
      }
    } catch {
      cleanupTracks();
    }
  };
}
