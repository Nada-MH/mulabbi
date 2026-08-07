// Mulabbi Platform v4 — Voice Service
// Uses Web Speech API for Speech-to-Text and Text-to-Speech
// Free, browser-native, no API keys needed

// ==================== Type Definitions ====================

interface VoiceServiceOptions {
    lang?: string;
    continuous?: boolean;
    interimResults?: boolean;
}

type SpeechRecognitionType = typeof window extends { SpeechRecognition: infer T } ? T : any;

// ==================== Speech Recognition (STT) ====================

let recognition: any = null;
let isListening = false;

export function isSpeechRecognitionSupported(): boolean {
    return !!(
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition
    );
}

export function startListening(
    onResult: (transcript: string, isFinal: boolean) => void,
    onError?: (error: string) => void,
    onEnd?: () => void,
    options: VoiceServiceOptions = {}
): boolean {
    if (!isSpeechRecognitionSupported()) {
        onError?.('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
        return false;
    }

    // Stop any existing session
    stopListening();

    const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    recognition = new SpeechRecognition();
    recognition.lang = options.lang || 'en-US';
    recognition.continuous = options.continuous ?? false;
    recognition.interimResults = options.interimResults ?? true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
        let transcript = '';
        let isFinal = false;

        for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                isFinal = true;
            }
        }

        onResult(transcript, isFinal);
    };

    recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        isListening = false;

        switch (event.error) {
            case 'no-speech':
                onError?.('No speech detected. Please try again.');
                break;
            case 'audio-capture':
                onError?.('No microphone found. Please check your mic.');
                break;
            case 'not-allowed':
                onError?.('Microphone access denied. Please allow mic access.');
                break;
            case 'network':
                onError?.('Network error. Please check your connection.');
                break;
            default:
                onError?.(`Speech error: ${event.error}`);
        }
    };

    recognition.onend = () => {
        isListening = false;
        onEnd?.();
    };

    recognition.onstart = () => {
        isListening = true;
    };

    try {
        recognition.start();
        return true;
    } catch (err) {
        console.error('Failed to start speech recognition:', err);
        onError?.('Failed to start voice input. Please try again.');
        return false;
    }
}

export function stopListening(): void {
    if (recognition) {
        try {
            recognition.stop();
        } catch (e) {
            // Already stopped
        }
        recognition = null;
        isListening = false;
    }
}

export function getIsListening(): boolean {
    return isListening;
}

// ==================== Speech Synthesis (TTS) ====================

let isSpeaking = false;
let currentUtterance: SpeechSynthesisUtterance | null = null;

export function isSpeechSynthesisSupported(): boolean {
    return 'speechSynthesis' in window;
}

export function speak(
    text: string,
    options: {
        lang?: string;
        rate?: number;
        pitch?: number;
        volume?: number;
        onEnd?: () => void;
        onStart?: () => void;
    } = {}
): boolean {
    if (!isSpeechSynthesisSupported()) {
        console.warn('Speech synthesis not supported');
        return false;
    }

    // Stop any current speech
    stopSpeaking();

    // Clean text for speech (remove markdown, emojis etc.)
    const cleanText = cleanTextForSpeech(text);
    if (!cleanText.trim()) return false;

    const utterance = new SpeechSynthesisUtterance(cleanText);

    // Detect language from text
    const detectedLang = detectLanguage(text);
    utterance.lang = options.lang || detectedLang;
    utterance.rate = options.rate ?? 1.0;
    utterance.pitch = options.pitch ?? 1.0;
    utterance.volume = options.volume ?? 1.0;

    // Try to find a good voice for the language
    const voices = window.speechSynthesis.getVoices();
    const langPrefix = utterance.lang.split('-')[0];
    const matchingVoice = voices.find(v => v.lang.startsWith(langPrefix) && v.localService) ||
        voices.find(v => v.lang.startsWith(langPrefix));
    if (matchingVoice) {
        utterance.voice = matchingVoice;
    }

    utterance.onstart = () => {
        isSpeaking = true;
        options.onStart?.();
    };

    utterance.onend = () => {
        isSpeaking = false;
        currentUtterance = null;
        options.onEnd?.();
    };

    utterance.onerror = (e) => {
        console.error('Speech synthesis error:', e);
        isSpeaking = false;
        currentUtterance = null;
        options.onEnd?.();
    };

    currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
    return true;
}

export function stopSpeaking(): void {
    if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
    }
    isSpeaking = false;
    currentUtterance = null;
}

export function getIsSpeaking(): boolean {
    return isSpeaking;
}

// ==================== Helpers ====================

function cleanTextForSpeech(text: string): string {
    return text
        // Remove markdown bold/italic
        .replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1')
        // Remove markdown links
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        // Remove markdown headers
        .replace(/^#{1,6}\s+/gm, '')
        // Remove bullet points
        .replace(/^[-*•]\s+/gm, '')
        // Remove numbered lists prefix
        .replace(/^\d+\.\s+/gm, '')
        // Remove emojis (keep text)
        .replace(/[\u{1F600}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}]/gu, '')
        // Collapse whitespace
        .replace(/\s+/g, ' ')
        .trim();
}

function detectLanguage(text: string): string {
    // Simple Arabic detection
    const arabicPattern = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
    if (arabicPattern.test(text)) {
        return 'ar-SA';
    }
    return 'en-US';
}

// Pre-load voices (some browsers need this)
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
    };
    // Trigger initial load
    window.speechSynthesis.getVoices();
}
