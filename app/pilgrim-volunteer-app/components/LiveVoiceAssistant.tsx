import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Volume2, VolumeX, X, MessageCircle, Loader2, Phone, PhoneOff, Globe } from 'lucide-react';
import { chatWithGroq, ChatMessage } from '../services/groqService';
import {
    startListening, stopListening,
    speak, stopSpeaking,
    isSpeechRecognitionSupported, isSpeechSynthesisSupported
} from '../services/voiceService';

interface LiveVoiceAssistantProps {
    onClose: () => void;
    onOpenChat: () => void;
    darkMode?: boolean;
}

type AssistantState = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

interface ConversationEntry {
    id: number;
    role: 'user' | 'assistant';
    text: string;
    timestamp: string;
}

export const LiveVoiceAssistant: React.FC<LiveVoiceAssistantProps> = ({ onClose, onOpenChat, darkMode = false }) => {
    const [state, setState] = useState<AssistantState>('idle');
    const [isLive, setIsLive] = useState(false); // Live conversation mode
    const [transcript, setTranscript] = useState('');
    const [conversation, setConversation] = useState<ConversationEntry[]>([]);
    const [history, setHistory] = useState<ChatMessage[]>([]);
    const [error, setError] = useState('');
    const [ttsEnabled, setTtsEnabled] = useState(true);
    const [selectedLang, setSelectedLang] = useState<'en-US' | 'ar-SA'>('ar-SA'); // Defaulting to Arabic to showcase the fix
    const [audioLevel, setAudioLevel] = useState(0); // For visualization
    const conversationRef = useRef<HTMLDivElement>(null);
    const isLiveRef = useRef(false);
    const timeoutRefs = useRef<NodeJS.Timeout[]>([]); // Track active timeouts to clear them
    const voiceSupported = isSpeechRecognitionSupported();
    const ttsSupported = isSpeechSynthesisSupported();

    // Keep ref in sync
    useEffect(() => {
        isLiveRef.current = isLive;
    }, [isLive]);

    // Helper to safely queue timeouts
    const scheduleTimeout = (callback: () => void, ms: number) => {
        const timeoutId = setTimeout(() => {
            callback();
            timeoutRefs.current = timeoutRefs.current.filter(id => id !== timeoutId);
        }, ms);
        timeoutRefs.current.push(timeoutId);
    };

    // Auto-scroll conversation
    useEffect(() => {
        conversationRef.current?.scrollTo({ top: conversationRef.current.scrollHeight, behavior: 'smooth' });
    }, [conversation, transcript]);

    // Audio level simulation for visual feedback
    useEffect(() => {
        let interval: any;
        if (state === 'listening') {
            interval = setInterval(() => {
                setAudioLevel(Math.random() * 0.7 + 0.3);
            }, 100);
        } else if (state === 'speaking') {
            interval = setInterval(() => {
                setAudioLevel(Math.random() * 0.5 + 0.2);
            }, 150);
        } else {
            setAudioLevel(0);
        }
        return () => clearInterval(interval);
    }, [state]);

    // Cleanup
    useEffect(() => {
        return () => {
            isLiveRef.current = false;
            setIsLive(false);
            stopListening();
            stopSpeaking();
            timeoutRefs.current.forEach(clearTimeout);
            timeoutRefs.current = [];
        };
    }, []);

    const beginListening = useCallback(() => {
        setTranscript('');
        setError('');

        const started = startListening(
            (text, isFinal) => {
                setTranscript(text);
                if (isFinal) {
                    stopListening();
                    processInput(text);
                }
            },
            (err) => {
                setState('error');
                setError(err);
                // Auto-retry in live mode after 2s
                if (isLiveRef.current) {
                    scheduleTimeout(() => {
                        if (isLiveRef.current) beginListening();
                    }, 2000);
                }
            },
            () => {
                // On end — if still in live mode and no processing, restart
                if (isLiveRef.current && state === 'listening') {
                    const currentTranscript = transcript;
                    if (currentTranscript.trim()) {
                        processInput(currentTranscript.trim());
                    } else {
                        scheduleTimeout(() => {
                            if (isLiveRef.current) beginListening();
                        }, 500);
                    }
                }
            },
            { continuous: true, interimResults: true, lang: selectedLang }
        );

        if (started) {
            setState('listening');
        }
    }, [history, selectedLang]); // eslint-disable-line react-hooks/exhaustive-deps

    const processInput = async (text: string) => {
        setState('processing');
        setTranscript('');

        // Add user entry
        const userEntry: ConversationEntry = {
            id: Date.now(),
            role: 'user',
            text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setConversation(prev => [...prev, userEntry]);

        try {
            const newHistory: ChatMessage[] = [...history, { role: 'user', content: text }];
            const response = await chatWithGroq(newHistory);
            const updatedHistory = [...newHistory, { role: 'assistant' as const, content: response }];
            setHistory(updatedHistory);

            // Add assistant entry
            const assistantEntry: ConversationEntry = {
                id: Date.now() + 1,
                role: 'assistant',
                text: response,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };
            setConversation(prev => [...prev, assistantEntry]);

            // Speak response
            if (ttsEnabled && ttsSupported) {
                setState('speaking');
                speak(response, {
                    rate: 1.05,
                    onEnd: () => {
                        setState('idle');
                        // Auto-listen again in live mode
                        if (isLiveRef.current) {
                            scheduleTimeout(() => {
                                if (isLiveRef.current) beginListening();
                            }, 600);
                        }
                    },
                    onStart: () => setState('speaking'),
                });
            } else {
                setState('idle');
                // Auto-listen in live mode even without TTS
                if (isLiveRef.current) {
                    scheduleTimeout(() => {
                        if (isLiveRef.current) beginListening();
                    }, 1000);
                }
            }
        } catch (err) {
            setState('error');
            setError('Could not get a response. Retrying...');
            if (isLiveRef.current) {
                scheduleTimeout(() => {
                    if (isLiveRef.current) beginListening();
                }, 2000);
            }
        }
    };

    const toggleLiveMode = () => {
        if (isLive) {
            // Turn OFF live mode
            isLiveRef.current = false;
            setIsLive(false);
            timeoutRefs.current.forEach(clearTimeout);
            timeoutRefs.current = [];
            stopListening();
            stopSpeaking();
            setState('idle');
        } else {
            // Turn ON live mode
            setIsLive(true);
            beginListening();
        }
    };

    const getStateColor = () => {
        switch (state) {
            case 'listening': return 'from-red-500 to-red-600';
            case 'processing': return 'from-amber-500 to-amber-600';
            case 'speaking': return 'from-green-500 to-green-600';
            case 'error': return 'from-gray-500 to-gray-600';
            default: return 'from-primary to-secondary';
        }
    };

    const getStateLabel = () => {
        switch (state) {
            case 'listening': return 'Listening...';
            case 'processing': return 'Thinking...';
            case 'speaking': return 'Speaking...';
            case 'error': return 'Error';
            default: return isLive ? 'Ready — speak anytime' : 'Tap to start conversation';
        }
    };

    const getRingCount = () => {
        switch (state) {
            case 'listening': return 4;
            case 'speaking': return 3;
            case 'processing': return 2;
            default: return 1;
        }
    };

    return (
        <div className={`flex flex-col h-full relative overflow-hidden ${darkMode ? 'bg-gradient-to-b from-[#2d2d2c] via-[#3d3d3c] to-[#2d2d2c] text-white' : 'bg-gradient-to-b from-gray-50 via-white to-gray-50 text-gray-800'}`}>
            {/* Ambient background effect */}
            <div className={`absolute inset-0 opacity-20 transition-all duration-1000 bg-gradient-radial ${state === 'listening' ? 'from-red-500/30' :
                state === 'speaking' ? 'from-green-500/30' :
                    state === 'processing' ? 'from-amber-500/30' :
                        'from-primary/20'
                } to-transparent`} style={{
                    background: `radial-gradient(circle at 50% 40%, ${state === 'listening' ? 'rgba(239,68,68,0.15)' :
                        state === 'speaking' ? 'rgba(34,197,94,0.15)' :
                            state === 'processing' ? 'rgba(245,158,11,0.12)' :
                                'rgba(190,146,79,0.1)'
                        }, transparent 70%)`
                }} />

            {/* Top Bar */}
            <div className="flex justify-between items-center p-4 pt-12 z-20">
                <button onClick={() => {
                    isLiveRef.current = false;
                    setIsLive(false);
                    timeoutRefs.current.forEach(clearTimeout);
                    timeoutRefs.current = [];
                    stopListening();
                    stopSpeaking();
                    onClose();
                }} className={`p-2 rounded-full transition-colors ${darkMode ? 'bg-white/5 hover:bg-white/10' : 'bg-gray-100 hover:bg-gray-200'}`}>
                    <X size={20} className={darkMode ? 'text-white' : 'text-gray-600'} />
                </button>
                <div className="text-center">
                    <h1 className={`text-sm font-bold tracking-wider uppercase ${darkMode ? 'text-white/80' : 'text-gray-800'}`}>Live Voice Assistant</h1>
                    <p className={`text-xs mt-0.5 font-medium ${isLive ? 'text-green-500' : (darkMode ? 'text-white/40' : 'text-gray-400')}`}>
                        {isLive ? '● Live Conversation' : '○ Tap to begin'}
                    </p>
                </div>
                <div className="flex items-center space-x-2">
                    <button
                        onClick={() => {
                            const newLang = selectedLang === 'en-US' ? 'ar-SA' : 'en-US';
                            setSelectedLang(newLang);
                            if (isLive) {
                                stopListening();
                                setTimeout(() => {
                                    // Let the state update catch up before restarting
                                    if (isLiveRef.current) toggleLiveMode(); // toggle off
                                    setTimeout(() => toggleLiveMode(), 100); // toggle on
                                }, 50);
                            }
                        }}
                        className={`flex items-center justify-center h-9 px-3 rounded-full transition-colors text-xs font-bold space-x-1 ${darkMode ? 'bg-white/5 hover:bg-white/10 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}
                    >
                        <Globe size={14} />
                        <span>{selectedLang === 'en-US' ? 'EN' : 'AR'}</span>
                    </button>
                    {ttsSupported && (
                        <button onClick={() => { setTtsEnabled(!ttsEnabled); if (ttsEnabled) stopSpeaking(); }} className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors ${darkMode ? 'bg-white/5 hover:bg-white/10' : 'bg-gray-100 hover:bg-gray-200'}`}>
                            {ttsEnabled ? <Volume2 size={18} className={darkMode ? 'text-white' : 'text-gray-600'} /> : <VolumeX size={18} className={darkMode ? 'text-white/40' : 'text-gray-400'} />}
                        </button>
                    )}
                </div>
            </div>

            {/* Conversation History */}
            <div ref={conversationRef} className="flex-1 overflow-y-auto px-6 py-2 z-10 space-y-3">
                {conversation.length === 0 && !transcript && (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                        <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${darkMode ? 'bg-white/5' : 'bg-gray-100'}`}>
                            <Mic size={28} className={darkMode ? 'text-white/20' : 'text-gray-300'} />
                        </div>
                        <p className={`text-sm font-medium mb-1 ${darkMode ? 'text-white/30' : 'text-gray-400'}`}>No conversation yet</p>
                        <p className={`text-xs ${darkMode ? 'text-white/15' : 'text-gray-400'}`}>Start live mode to have a real-time conversation</p>
                    </div>
                )}

                {conversation.map(entry => (
                    <div key={entry.id} className={`flex ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${entry.role === 'user'
                            ? (darkMode ? 'bg-white/10 backdrop-blur-sm rounded-br-sm' : 'bg-[#f1f1f1] border border-gray-100 rounded-br-sm')
                            : (darkMode ? 'bg-primary/20 backdrop-blur-sm rounded-bl-sm border border-primary/30' : 'bg-primary/5 border border-primary/10 rounded-bl-sm')
                            }`}>
                            <p className={`text-xs font-medium mb-0.5 ${darkMode ? 'text-white/40' : 'text-gray-400'}`}>{entry.role === 'user' ? 'You' : 'Mulabbi AI'}</p>
                            <p className={`text-sm leading-relaxed ${darkMode ? 'text-white/90' : 'text-gray-800'}`}>{entry.text}</p>
                        </div>
                    </div>
                ))}

                {/* Live transcript */}
                {transcript && (
                    <div className="flex justify-end">
                        <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 border rounded-br-sm ${darkMode ? 'bg-red-500/10 border-red-500/20' : 'bg-red-50 border-red-100'}`}>
                            <p className={`text-xs font-medium mb-0.5 flex items-center ${darkMode ? 'text-red-400' : 'text-red-500'}`}>
                                <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse mr-1.5"></span>
                                Hearing...
                            </p>
                            <p className={`text-sm italic ${darkMode ? 'text-white/70' : 'text-gray-600'}`}>{transcript}</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Main Control Area */}
            <div className="flex flex-col items-center pb-10 pt-4 z-20">
                {/* State Label */}
                <p className={`text-xs font-medium mb-4 ${darkMode ? 'text-white/50' : 'text-gray-500'}`}>{getStateLabel()}</p>

                {/* Animated Rings + Main Button */}
                <div className="relative flex items-center justify-center mb-4" style={{ width: 160, height: 160 }}>
                    {/* Animated rings */}
                    {Array.from({ length: getRingCount() }).map((_, i) => (
                        <div
                            key={i}
                            className={`absolute rounded-full border transition-all duration-500 ${state === 'listening' ? 'border-red-500/30' :
                                state === 'speaking' ? 'border-green-500/30' :
                                    state === 'processing' ? 'border-amber-500/20' :
                                        'border-primary/10'
                                }`}
                            style={{
                                width: 80 + i * 28,
                                height: 80 + i * 28,
                                opacity: Math.max(0.1, 1 - i * 0.25) * (state !== 'idle' ? 1 : 0.3),
                                transform: `scale(${1 + audioLevel * (i + 1) * 0.1})`,
                                transition: 'transform 100ms ease-out, opacity 500ms ease',
                                animation: state !== 'idle' ? `pulse ${1.5 + i * 0.3}s ease-in-out infinite` : 'none',
                            }}
                        />
                    ))}

                    {/* Processing spinner */}
                    {state === 'processing' && (
                        <div className="absolute w-24 h-24 rounded-full border-2 border-amber-500/40 border-t-amber-500 animate-spin" />
                    )}

                    {/* Main button */}
                    <button
                        onClick={toggleLiveMode}
                        className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 active:scale-90 bg-gradient-to-br ${getStateColor()}`}
                    >
                        {isLive ? (
                            state === 'listening' ? <Mic size={32} className="animate-pulse" /> :
                                state === 'processing' ? <Loader2 size={32} className="animate-spin" /> :
                                    state === 'speaking' ? <Volume2 size={32} /> :
                                        <PhoneOff size={28} />
                        ) : (
                            <Phone size={28} />
                        )}
                    </button>
                </div>

                {/* Action label */}
                <p className={`text-xs mb-3 ${darkMode ? 'text-white/30' : 'text-gray-400'}`}>
                    {isLive ? 'Tap to end conversation' : 'Tap to start live conversation'}
                </p>

                {/* Error */}
                {error && (
                    <div className="bg-red-500/10 rounded-xl px-4 py-2 mx-6 mb-2">
                        <p className="text-red-400 text-xs text-center">{error}</p>
                    </div>
                )}

                {/* Switch to text chat */}
                <button
                    onClick={() => {
                        isLiveRef.current = false;
                        setIsLive(false);
                        timeoutRefs.current.forEach(clearTimeout);
                        timeoutRefs.current = [];
                        stopListening();
                        stopSpeaking();
                        onOpenChat();
                    }}
                    className={`flex items-center space-x-1.5 transition-colors text-xs ${darkMode ? 'text-white/25 hover:text-white/50' : 'text-gray-400 hover:text-gray-600'}`}
                >
                    <MessageCircle size={14} />
                    <span>Switch to text chat</span>
                </button>
            </div>
        </div>
    );
};
