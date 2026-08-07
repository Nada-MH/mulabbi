import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    X, Camera, CameraOff, FlipHorizontal2, Volume2, VolumeX,
    Mic, Loader2, Eye, Send, Globe, MicOff
} from 'lucide-react';
import { chatWithVision, VisionMessage } from '../services/groqService';
import {
    startCamera, stopCamera, captureFrame, captureFrameAsDataUrl, isCameraSupported
} from '../services/visionService';
import {
    startListening, stopListening,
    speak, stopSpeaking,
    isSpeechRecognitionSupported, isSpeechSynthesisSupported
} from '../services/voiceService';
import { normalizeText } from '../utils/validation';

interface VisionAssistantProps {
    onClose: () => void;
    darkMode?: boolean;
}

type VisionState = 'idle' | 'camera-starting' | 'listening' | 'capturing' | 'processing' | 'speaking' | 'error';

interface ConversationEntry {
    id: number;
    role: 'user' | 'assistant';
    text: string;
    thumbnail?: string;
    timestamp: string;
}

const QUICK_PROMPTS = [
    { emoji: '📿', label: 'Check Ihram', prompt: 'Am I wearing my Ihram correctly? Please check my clothing.', camera: 'user' as const },
    { emoji: '🚪', label: 'What Gate?', prompt: 'What gate or entrance am I standing at?', camera: 'environment' as const },
    { emoji: '📖', label: 'Read Sign', prompt: 'Read and translate the Arabic text or sign I am pointing at.', camera: 'environment' as const },
    { emoji: '🧭', label: 'Where Am I?', prompt: 'Where am I? Describe what you can see and help me navigate.', camera: 'environment' as const },
    { emoji: '👥', label: 'Crowd Check', prompt: 'How crowded does this area look? Is it safe to proceed?', camera: 'environment' as const },
];

export const VisionAssistant: React.FC<VisionAssistantProps> = ({ onClose, darkMode = false }) => {
    const MAX_VISION_PROMPT_LENGTH = 200;
    const [state, setState] = useState<VisionState>('idle');
    const [cameraActive, setCameraActive] = useState(false);
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
    const [conversation, setConversation] = useState<ConversationEntry[]>([]);
    const [history, setHistory] = useState<VisionMessage[]>([]);
    const [transcript, setTranscript] = useState('');
    const [textInput, setTextInput] = useState('');
    const [error, setError] = useState('');
    const [promptError, setPromptError] = useState('');
    const [ttsEnabled, setTtsEnabled] = useState(true);
    const [lastThumbnail, setLastThumbnail] = useState<string | null>(null);
    const [flashEffect, setFlashEffect] = useState(false);
    const [selectedLang, setSelectedLang] = useState<'en-US' | 'ar-SA'>('ar-SA');
    const [isLiveMode, setIsLiveMode] = useState(false);

    const videoRef = useRef<HTMLVideoElement>(null);
    const conversationRef = useRef<HTMLDivElement>(null);
    const timeoutRefs = useRef<NodeJS.Timeout[]>([]);
    const isLiveModeRef = useRef(false);

    const voiceSupported = isSpeechRecognitionSupported();
    const ttsSupported = isSpeechSynthesisSupported();
    const cameraSupported = isCameraSupported();

    useEffect(() => {
        isLiveModeRef.current = isLiveMode;
    }, [isLiveMode]);

    useEffect(() => {
        conversationRef.current?.scrollTo({ top: conversationRef.current.scrollHeight, behavior: 'smooth' });
    }, [conversation, transcript]);

    useEffect(() => {
        if (cameraSupported && videoRef.current) {
            initCamera();
        }
        return () => cleanup();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const cleanup = () => {
        stopCamera();
        stopListening();
        stopSpeaking();
        timeoutRefs.current.forEach(clearTimeout);
        timeoutRefs.current = [];
    };

    const scheduleTimeout = (callback: () => void, ms: number) => {
        const id = setTimeout(() => {
            callback();
            timeoutRefs.current = timeoutRefs.current.filter(t => t !== id);
        }, ms);
        timeoutRefs.current.push(id);
    };

    const validateVisionPrompt = (value: string) => {
        const trimmed = normalizeText(value);
        if (!trimmed) return 'Describe what you want the camera to check.';
        if (trimmed.length > MAX_VISION_PROMPT_LENGTH) {
            return `Prompt must be ${MAX_VISION_PROMPT_LENGTH} characters or fewer.`;
        }
        return '';
    };

    const initCamera = async (mode?: 'user' | 'environment') => {
        if (!videoRef.current) return;
        setState('camera-starting');
        try {
            await startCamera(videoRef.current, mode || facingMode);
            setCameraActive(true);
            setState('idle');
        } catch (err: any) {
            console.error("Camera Initialization Error:", err);
            setError(err.message || 'Failed to start camera');
            setState('error');
            setCameraActive(false);
        }
    };

    const toggleCamera = async () => {
        const newMode = facingMode === 'user' ? 'environment' : 'user';
        setFacingMode(newMode);
        stopCamera();
        setCameraActive(false);
        await initCamera(newMode);
    };

    const doCapture = (): { base64: string | null; thumbnail: string | null } => {
        if (!videoRef.current) return { base64: null, thumbnail: null };
        const base64 = captureFrame(videoRef.current, 512, 0.7);
        const thumbnail = captureFrameAsDataUrl(videoRef.current, 128, 0.5);
        if (base64) {
            setFlashEffect(true);
            setLastThumbnail(thumbnail);
            setTimeout(() => setFlashEffect(false), 200);
        }
        return { base64, thumbnail };
    };

    const processVisionQuery = async (text: string, preferredCamera?: 'user' | 'environment') => {
        const cleanedText = normalizeText(text);
        const nextPromptError = validateVisionPrompt(cleanedText);
        if (nextPromptError) {
            setPromptError(nextPromptError);
            return false;
        }

        setPromptError('');
        setError('');

        if (!cameraSupported) {
            setState('error');
            setError('Camera is not supported in this browser.');
            return false;
        }

        if (!cameraActive) {
            setState('error');
            setError('Start the camera before sending a vision request.');
            return false;
        }

        if (preferredCamera && preferredCamera !== facingMode) {
            try {
                setFacingMode(preferredCamera);
                stopCamera();
                if (videoRef.current) {
                    await startCamera(videoRef.current, preferredCamera);
                    setCameraActive(true);
                }
                await new Promise(r => setTimeout(r, 500));
            } catch (err: any) {
                setState('error');
                setCameraActive(false);
                setError(err?.message || 'Could not switch the camera. Please try again.');
                return false;
            }
        }

        setState('capturing');
        const { base64, thumbnail } = doCapture();

        if (!base64) {
            setState('error');
            setError('Could not capture camera frame. Ensure camera is active.');
            return;
        }

        const userEntry: ConversationEntry = {
            id: Date.now(),
            role: 'user',
            text: cleanedText,
            thumbnail: thumbnail || undefined,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setConversation(prev => [...prev, userEntry]);

        setState('processing');
        try {
            const response = await chatWithVision(base64, cleanedText, history);

            const newHistory: VisionMessage[] = [
                ...history,
                { role: 'user', content: cleanedText },
                { role: 'assistant', content: response },
            ];
            setHistory(newHistory);

            const assistantEntry: ConversationEntry = {
                id: Date.now() + 1,
                role: 'assistant',
                text: response,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            setConversation(prev => [...prev, assistantEntry]);

            if (ttsEnabled && ttsSupported) {
                setState('speaking');
                speak(response, {
                    rate: 1.05,
                    onEnd: () => {
                        setState('idle');
                        // HANDS-FREE LOOP: Automatically start listening again if live mode is active
                        if (isLiveModeRef.current) {
                            startVoiceInput();
                        }
                    },
                    onStart: () => setState('speaking'),
                });
            } else {
                setState('idle');
                // Even without TTS, restart listening if live mode is on
                if (isLiveModeRef.current) {
                    startVoiceInput();
                }
            }
            return true;
        } catch (err) {
            setState('error');
            setError('Failed to get AI response. Please try again.');
            scheduleTimeout(() => setState('idle'), 3000);
            return false;
        }
    };

    const startVoiceInput = useCallback(() => {
        if (!cameraActive) {
            setState('error');
            setError('Start the camera before using hands-free vision.');
            setIsLiveMode(false);
            return;
        }

        setTranscript('');
        setError('');
        setPromptError('');

        const started = startListening(
            (text, isFinal) => {
                setTranscript(text);
                if (isFinal) {
                    stopListening();
                    setTranscript('');
                    processVisionQuery(text); // Auto-captures frame here
                }
            },
            (err) => {
                setState('error');
                setError(err);
                if (isLiveModeRef.current) setIsLiveMode(false);
            },
            () => {
                // onEnd
            },
            { continuous: false, interimResults: true, lang: selectedLang }
        );

        if (started) {
            setState('listening');
        } else {
            setIsLiveMode(false);
        }
    }, [cameraActive, history, selectedLang, facingMode]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleTextSubmit = async () => {
        const submitted = await processVisionQuery(textInput);
        if (submitted) {
            setTextInput('');
        }
    };

    const handleQuickPrompt = (prompt: string, camera: 'user' | 'environment') => {
        setPromptError('');
        processVisionQuery(prompt, camera);
    };

    const toggleMic = () => {
        if (isLiveMode || state === 'listening') {
            stopListening();
            setIsLiveMode(false);
            setState('idle');
            if (transcript.trim()) processVisionQuery(transcript.trim());
            setTranscript('');
        } else {
            setIsLiveMode(true);
            stopSpeaking();
            startVoiceInput();
        }
    };

    const getStateLabel = () => {
        switch (state) {
            case 'camera-starting': return 'Starting camera...';
            case 'listening': return 'Listening...';
            case 'capturing': return 'Capturing frame...';
            case 'processing': return 'Analyzing vision...';
            case 'speaking': return 'Speaking...';
            case 'error': return 'Error';
            default: return cameraActive ? 'Camera online' : 'Camera off';
        }
    };

    return (
        <div className={`flex flex-col h-full relative overflow-hidden ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>

            {/* ===== LIVE CAMERA VIEWPORT (TOP) ===== */}
            <div className={`relative w-full ${darkMode ? 'bg-black' : 'bg-gray-900'} shadow-md`} style={{ height: '40%' }}>
                <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    autoPlay
                    playsInline
                    muted
                    style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
                />

                {flashEffect && (
                    <div className="absolute inset-0 bg-white/60 animate-pulse z-10" style={{ animationDuration: '150ms' }} />
                )}

                {!cameraActive && state !== 'camera-starting' && (
                    <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center">
                        <CameraOff size={32} className="text-white/30 mb-2" />
                        <p className="text-white/40 text-xs">Camera unavailable</p>
                        <button onClick={() => initCamera()} className="mt-3 px-4 py-1.5 bg-cyan-500/20 text-cyan-400 text-xs rounded-full font-medium">
                            Retry Camera
                        </button>
                    </div>
                )}

                {state === 'camera-starting' && (
                    <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center">
                        <Loader2 size={28} className="text-cyan-400 animate-spin mb-2" />
                        <span className="text-cyan-400 text-xs font-medium tracking-widest uppercase">Initializing Vision</span>
                    </div>
                )}

                {/* Camera Top ControlsOverlay */}
                <div className="absolute top-0 left-0 right-0 p-3 pt-4 flex justify-between items-start bg-gradient-to-b from-black/60 to-transparent z-20">
                    <div className="flex space-x-2">
                        <span className="text-[10px] bg-black/40 backdrop-blur-sm px-2 py-1 rounded-full text-white/90 flex items-center shadow">
                            <Eye size={10} className="mr-1 text-cyan-400" /> UI
                        </span>
                        <span className="text-[10px] bg-black/40 backdrop-blur-sm px-2 py-1 rounded-full text-white/90 shadow">
                            {facingMode === 'user' ? '🤳 Front' : '📷 Rear'}
                        </span>
                    </div>
                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setSelectedLang(selectedLang === 'en-US' ? 'ar-SA' : 'en-US')}
                            className="bg-black/40 backdrop-blur-sm px-2.5 py-1.5 rounded-full text-white hover:bg-black/60 transition-colors shadow flex items-center space-x-1"
                        >
                            <Globe size={14} />
                            <span className="text-[10px] font-bold">{selectedLang === 'en-US' ? 'EN' : 'AR'}</span>
                        </button>
                        {ttsSupported && (
                            <button
                                onClick={() => { setTtsEnabled(!ttsEnabled); if (ttsEnabled) stopSpeaking(); }}
                                className="bg-black/40 backdrop-blur-sm p-1.5 rounded-full text-white hover:bg-black/60 transition-colors shadow flex items-center justify-center w-8 h-8"
                            >
                                {ttsEnabled ? <Volume2 size={14} /> : <VolumeX size={14} className="opacity-50" />}
                            </button>
                        )}
                        {cameraSupported && (
                            <button
                                onClick={toggleCamera}
                                className="bg-black/40 backdrop-blur-sm p-1.5 rounded-full text-white hover:bg-black/60 transition-colors shadow flex items-center justify-center w-8 h-8"
                            >
                                <FlipHorizontal2 size={16} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Status Overlay Footer */}
                <div className="absolute bottom-3 left-3 flex items-center z-20">
                    <div className="flex items-center bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-full shadow-lg border border-white/10">
                        <div className={`w-2 h-2 rounded-full mr-2 ${state === 'listening' ? 'bg-red-500 animate-pulse' :
                            state === 'speaking' ? 'bg-green-400 animate-pulse' :
                                state === 'processing' ? 'bg-amber-400 animate-pulse' :
                                    'bg-cyan-400'
                            }`} />
                        <span className="text-white text-[10px] font-bold tracking-wider uppercase">{getStateLabel()}</span>
                    </div>
                </div>

                {lastThumbnail && (
                    <div className="absolute bottom-3 right-3 w-12 h-12 rounded-lg overflow-hidden border-2 border-white/20 shadow-xl z-20">
                        <img src={lastThumbnail} alt="Capture" className="w-full h-full object-cover" />
                    </div>
                )}
            </div>

            {/* ===== QUICK PROMPTS ===== */}
            <div className={`px-2 py-2 overflow-x-auto no-scrollbar flex space-x-2 shadow-sm z-10 border-b ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                {QUICK_PROMPTS.map((qp, i) => (
                    <button
                        key={i}
                        onClick={() => handleQuickPrompt(qp.prompt, qp.camera)}
                        disabled={state === 'processing' || state === 'capturing' || !cameraActive}
                        className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition-colors border ${darkMode
                            ? 'bg-[#3d3d3c] text-gray-200 border-gray-600 hover:bg-gray-700 disabled:opacity-40'
                            : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100 disabled:opacity-40'
                            }`}
                    >
                        <span className="mr-1">{qp.emoji}</span> {qp.label}
                    </button>
                ))}
            </div>

            {/* ===== CONVERSATION AREA ===== */}
            <div ref={conversationRef} className={`flex-1 overflow-y-auto px-4 py-3 space-y-3 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
                {conversation.length === 0 && !transcript && (
                    <div className={`flex flex-col items-center justify-center h-full text-center ${darkMode ? 'opacity-40' : 'opacity-50'}`}>
                        <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-3 ${darkMode ? 'bg-gray-800' : 'bg-gray-200'}`}>
                            <Camera size={28} className={darkMode ? 'text-gray-400' : 'text-gray-500'} />
                        </div>
                        <p className={`text-sm font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Vision Assistant Ready</p>
                        <p className={`text-xs mt-1 ${darkMode ? 'text-gray-500' : 'text-gray-500'}`}>Point camera & tap the mic to explore</p>
                    </div>
                )}

                {conversation.map(entry => (
                    <div key={entry.id} className={`flex ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        {entry.role === 'assistant' && (
                            <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center mr-2 mt-1">
                                <span className="text-xs">👁️</span>
                            </div>
                        )}
                        <div className={`max-w-[75%] rounded-2xl px-4 py-3 shadow-sm ${entry.role === 'user'
                            ? 'bg-primary text-white rounded-br-none'
                            : (darkMode ? 'bg-[#4a4a49] text-gray-200 border-gray-600' : 'bg-white text-gray-800 border-gray-100') + ' rounded-bl-none'
                            }`}>

                            {entry.thumbnail && (
                                <div className="w-full max-w-[120px] aspect-video rounded-lg overflow-hidden mb-2 border border-black/10">
                                    <img src={entry.thumbnail} alt="Captured focus" className="w-full h-full object-cover" />
                                </div>
                            )}
                            <p className="text-sm leading-relaxed">{entry.text}</p>
                        </div>
                    </div>
                ))}

                {/* Transcript Bubble */}
                {transcript && (
                    <div className="flex justify-end">
                        <div className="bg-red-50 text-red-500 px-4 py-3 rounded-2xl rounded-br-none text-sm font-medium shadow-sm border border-red-100">
                            <div className="flex items-center space-x-2 mb-1">
                                <span className="text-xs font-bold text-red-500">I heard...</span>
                            </div>
                            <p className="text-xs text-red-400 italic">{transcript}</p>
                        </div>
                    </div>
                )}

                {/* Processing Indicator */}
                {state === 'processing' && (
                    <div className="flex justify-start">
                        <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center mr-2 mt-1">
                            <span className="text-xs">👁️</span>
                        </div>
                        <div className={`rounded-2xl px-4 py-3 shadow-sm ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'} rounded-bl-none flex items-center space-x-2`}>
                            <Loader2 size={16} className="animate-spin text-cyan-500" />
                            <span className={`text-xs font-medium ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Looking carefully...</span>
                        </div>
                    </div>
                )}
            </div>

            {/* ===== BOTTOM INPUT & HANDS-FREE CONTROLS ===== */}
            <div className={`p-4 border-t ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>

                {/* Error Box */}
                {error && (
                    <div className="mb-3 bg-red-50 text-red-500 px-3 py-2 rounded-xl text-xs font-medium border border-red-100">
                        ⚠️ {error}
                    </div>
                )}
                {promptError && (
                    <div className="mb-3 bg-red-50 text-red-500 px-3 py-2 rounded-xl text-xs font-medium border border-red-100">
                        ⚠️ {promptError}
                    </div>
                )}

                <div className="flex items-center space-x-3">
                    {/* Live Voice / Hands-Free Toggle */}
                    {voiceSupported && (
                        <div className="flex flex-col items-center -mb-2">
                            <button
                                onClick={toggleMic}
                                disabled={state === 'processing' || state === 'capturing' || !cameraActive}
                                className={`w-14 h-14 flex-shrink-0 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-90 disabled:opacity-40 relative ${isLiveMode || state === 'listening'
                                    ? 'bg-red-500 text-white shadow-red-500/40 animate-pulse'
                                    : 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-cyan-500/30'
                                    }`}
                                title={isLiveMode ? "Stop Hands-Free" : "Start Hands-Free Vision"}
                            >
                                {(isLiveMode || state === 'listening') && (
                                    <div className="absolute inset-0 rounded-full bg-red-400/30 animate-ping" style={{ animationDuration: '1.5s' }}></div>
                                )}
                                {isLiveMode || state === 'listening' ? <MicOff size={22} className="relative z-10" /> : <Mic size={22} className="relative z-10" />}
                            </button>
                            <span className={`text-[9px] font-bold mt-1.5 tracking-wider uppercase ${isLiveMode ? 'text-red-500 animate-pulse' : (darkMode ? 'text-gray-400' : 'text-cyan-600')}`}>
                                {isLiveMode ? 'Live Mode' : 'Hands-Free'}
                            </span>
                        </div>
                    )}

                    {/* Text input field */}
                    <div className={`flex-1 flex items-center rounded-full px-4 mb-3 border focus-within:ring-2 focus-within:ring-cyan-500/30 transition-shadow ${darkMode ? 'bg-[#3d3d3c] border-gray-600' : 'bg-gray-100 border-gray-200'}`}>
                        <input
                            type="text"
                            value={textInput}
                            onChange={e => {
                                setTextInput(e.target.value);
                                if (promptError) setPromptError('');
                                if (error) setError('');
                            }}
                            onKeyDown={e => { if (e.key === 'Enter') handleTextSubmit(); }}
                            placeholder={!cameraSupported ? 'Camera is not supported here' : !cameraActive ? 'Start the camera to ask vision questions' : 'Type what to look at...'}
                            disabled={state === 'processing' || state === 'capturing' || isLiveMode || !cameraSupported || !cameraActive}
                            maxLength={MAX_VISION_PROMPT_LENGTH}
                            className={`flex-1 bg-transparent py-3 outline-none text-sm font-medium ${darkMode ? 'text-white placeholder-gray-500' : 'text-gray-800 placeholder-gray-400'} disabled:opacity-40`}
                        />
                        <button
                            onClick={handleTextSubmit}
                            disabled={!textInput.trim() || state === 'processing' || state === 'capturing' || isLiveMode || !cameraSupported || !cameraActive}
                            className={`p-2 rounded-full transition-transform active:scale-95 ${!textInput.trim() || state === 'processing' || state === 'capturing' || isLiveMode || !cameraSupported || !cameraActive
                                ? 'text-gray-400 cursor-not-allowed'
                                : 'bg-cyan-500 text-white shadow-md'
                                }`}
                        >
                            <Send size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
