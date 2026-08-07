import React, { useState, useRef, useEffect } from 'react';
import { Send, Mic, MicOff, MapPin, ChevronLeft, Volume2, VolumeX, MessageCircle, Phone, Camera } from 'lucide-react';
import { chatWithGroq } from '../services/groqService';
import {
    startListening, stopListening, getIsListening,
    speak, stopSpeaking, getIsSpeaking,
    isSpeechRecognitionSupported, isSpeechSynthesisSupported
} from '../services/voiceService';
import { LiveVoiceAssistant } from './LiveVoiceAssistant';
import { VisionAssistant } from './VisionAssistant';
import { normalizeText } from '../utils/validation';

interface PilgrimSupportChatProps {
    onBack: () => void;
    darkMode?: boolean;
    initialMode?: 'chat' | 'voice' | 'vision';
}

type AssistantMode = 'chat' | 'voice' | 'vision';
const MAX_ASSISTANT_MESSAGE_LENGTH = 400;

export const PilgrimSupportChat: React.FC<PilgrimSupportChatProps> = ({ onBack, darkMode = false, initialMode = 'chat' }) => {
    const [mode, setMode] = useState<AssistantMode>(initialMode);
    const [message, setMessage] = useState('');
    const [isRecording, setIsRecording] = useState(false);
    const [interimTranscript, setInterimTranscript] = useState('');
    const [ttsEnabled, setTtsEnabled] = useState(true);
    const [isSpeakingState, setIsSpeakingState] = useState(false);
    const [messages, setMessages] = useState([
        { id: 1, sender: 'bot', text: 'Salam! I am your AI Assistant. You can chat, use voice, or try the vision camera. How can I help you today?', time: 'Now' }
    ]);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const [isTyping, setIsTyping] = useState(false);
    const [sendError, setSendError] = useState('');
    const [voiceSupported] = useState(isSpeechRecognitionSupported());
    const [ttsSupported] = useState(isSpeechSynthesisSupported());

    const quickChips = [
        { label: "Where is the WC?", icon: "🚻" },
        { label: "I am lost", icon: "📍" },
        { label: "Need Water", icon: "💧" },
        { label: "Medical Help", icon: "🚑" },
    ];

    const modeTabs: { id: AssistantMode; label: string; emoji: string }[] = [
        { id: 'chat', label: 'Chat', emoji: '💬' },
        { id: 'voice', label: 'Voice', emoji: '🎤' },
        { id: 'vision', label: 'Vision', emoji: '📷' },
    ];

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isTyping, interimTranscript]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopListening();
            stopSpeaking();
        };
    }, []);

    // Cleanup voice when switching modes
    const handleModeSwitch = (newMode: AssistantMode) => {
        if (newMode !== mode) {
            stopListening();
            stopSpeaking();
            setIsRecording(false);
            setInterimTranscript('');
            setIsSpeakingState(false);
            setSendError('');
            setMode(newMode);
        }
    };

    const handleSend = async (text: string = message) => {
        const cleanedText = normalizeText(text);

        if (isTyping) {
            setSendError('Please wait for the current reply before sending another message.');
            return;
        }

        if (!cleanedText) {
            setSendError('Message cannot be empty.');
            return;
        }

        if (cleanedText.length > MAX_ASSISTANT_MESSAGE_LENGTH) {
            setSendError(`Message must be ${MAX_ASSISTANT_MESSAGE_LENGTH} characters or fewer.`);
            return;
        }

        setSendError('');
        stopSpeaking();
        setIsSpeakingState(false);

        const userMsg = { id: Date.now(), sender: 'user', text: cleanedText, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
        setMessages(prev => [...prev, userMsg]);
        setMessage('');
        setInterimTranscript('');
        setIsTyping(true);

        try {
            const history = messages.map(m => ({
                role: m.sender === 'user' ? 'user' : 'assistant',
                content: m.text
            }));
            history.push({ role: 'user', content: cleanedText });

            const responseText = await chatWithGroq(history as any);

            const botMsg = {
                id: Date.now() + 1,
                sender: 'bot',
                text: responseText,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };
            setMessages(prev => [...prev, botMsg]);

            if (ttsEnabled && ttsSupported) {
                setIsSpeakingState(true);
                speak(responseText, {
                    rate: 1.0,
                    onEnd: () => setIsSpeakingState(false),
                    onStart: () => setIsSpeakingState(true),
                });
            }
        } catch (error) {
            console.error("Chat Error:", error);
            setSendError('The assistant could not respond right now. Please try again.');
            setMessages(prev => [...prev, {
                id: Date.now() + 1,
                sender: 'bot',
                text: "I'm having trouble connecting to the network. Please check your connection and try again.",
                time: "Now"
            }]);
        } finally {
            setIsTyping(false);
        }
    };

    const toggleRecord = () => {
        if (isRecording) {
            stopListening();
            setIsRecording(false);
            if (interimTranscript.trim()) {
                handleSend(interimTranscript.trim());
            }
            setInterimTranscript('');
        } else {
            stopSpeaking();
            setIsSpeakingState(false);
            setInterimTranscript('');
            setSendError('');
            const started = startListening(
                (transcript, isFinal) => {
                    if (isFinal) {
                        setInterimTranscript('');
                        setIsRecording(false);
                        stopListening();
                        handleSend(transcript);
                    } else {
                        setInterimTranscript(transcript);
                    }
                },
                (error) => {
                    setIsRecording(false);
                    setInterimTranscript('');
                    setMessages(prev => [...prev, { id: Date.now(), sender: 'bot', text: `⚠️ ${error}`, time: 'Now' }]);
                },
                () => {
                    setIsRecording(false);
                    setInterimTranscript(prev => {
                        if (prev.trim()) handleSend(prev.trim());
                        return '';
                    });
                }
            );
            if (started) setIsRecording(true);
        }
    };

    const toggleTts = () => {
        if (ttsEnabled) { stopSpeaking(); setIsSpeakingState(false); }
        setTtsEnabled(!ttsEnabled);
    };

    return (
        <div className={`flex flex-col h-full ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
            {/* Header */}
            <div className={`p-4 pt-10 pb-2 shadow-md z-10 rounded-b-3xl ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center space-x-2">
                        <button onClick={onBack} className={`p-2 -ml-2 rounded-full ${darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-600 hover:bg-gray-100'}`}>
                            <ChevronLeft size={24} />
                        </button>
                        <div className="relative">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-primary to-yellow-400 flex items-center justify-center text-white font-bold shadow-sm">
                                AI
                            </div>
                            <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></div>
                        </div>
                        <div>
                            <h1 className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>Mulabbi AI Assistant</h1>
                            <p className="text-xs text-green-500">
                                {mode === 'chat' ? (isSpeakingState ? '🔊 Speaking...' : isRecording ? '🎤 Listening...' : 'Online') :
                                    mode === 'voice' ? '🎤 Voice Mode' : '📷 Vision Mode'}
                            </p>
                        </div>
                    </div>
                    {mode === 'chat' && ttsSupported && (
                        <button
                            onClick={toggleTts}
                            className={`p-2 rounded-full transition-colors ${ttsEnabled
                                ? (darkMode ? 'text-primary hover:bg-gray-700' : 'text-primary hover:bg-gray-100')
                                : (darkMode ? 'text-gray-500 hover:bg-gray-700' : 'text-gray-400 hover:bg-gray-100')
                                }`}
                        >
                            {ttsEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
                        </button>
                    )}
                </div>

                {/* ===== MODE TABS ===== */}
                <div className="flex space-x-1 rounded-2xl p-1" style={{ background: darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' }}>
                    {modeTabs.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => handleModeSwitch(tab.id)}
                            className={`flex-1 flex items-center justify-center space-x-1.5 py-2 rounded-xl text-xs font-bold transition-all ${mode === tab.id
                                    ? (tab.id === 'vision'
                                        ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md'
                                        : tab.id === 'voice'
                                            ? 'bg-gradient-to-r from-primary to-secondary text-white shadow-md'
                                            : (darkMode ? 'bg-white/15 text-white shadow-md' : 'bg-white text-gray-800 shadow-md')
                                    )
                                    : (darkMode ? 'text-gray-400 hover:text-white' : 'text-gray-500 hover:text-gray-800')
                                }`}
                        >
                            <span>{tab.emoji}</span>
                            <span>{tab.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* ===== MODE CONTENT ===== */}
            {mode === 'voice' ? (
                <div className="flex-1 overflow-hidden">
                    <LiveVoiceAssistant
                        onClose={() => handleModeSwitch('chat')}
                        onOpenChat={() => handleModeSwitch('chat')}
                        darkMode={darkMode}
                    />
                </div>
            ) : mode === 'vision' ? (
                <div className="flex-1 overflow-hidden">
                    <VisionAssistant
                        onClose={() => handleModeSwitch('chat')}
                        darkMode={darkMode}
                    />
                </div>
            ) : (
                <>
                    {/* Messages */}
                    <div className={`flex-1 overflow-y-auto p-4 space-y-4 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
                        {messages.map((msg) => (
                            <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                                {msg.sender === 'bot' && (
                                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center mr-2 mt-1">
                                        <span className="text-xs">🤖</span>
                                    </div>
                                )}
                                <div className={`max-w-[75%] rounded-2xl px-4 py-3 shadow-sm ${msg.sender === 'user'
                                    ? 'bg-primary text-white rounded-br-none'
                                    : (darkMode ? 'bg-[#4a4a49] text-gray-200 border-gray-600' : 'bg-white text-gray-800 border-gray-100') + ' rounded-bl-none'
                                    }`}>
                                    <p className="text-sm leading-relaxed">{msg.text}</p>
                                </div>
                            </div>
                        ))}

                        {isRecording && (
                            <div className="flex justify-end">
                                <div className="bg-red-50 text-red-500 px-4 py-3 rounded-2xl rounded-br-none text-sm font-medium shadow-sm">
                                    <div className="flex items-center space-x-2 mb-1">
                                        <div className="flex items-center space-x-1">
                                            <div className="w-1.5 h-3 bg-red-400 rounded-full animate-pulse" style={{ animationDelay: '0ms' }}></div>
                                            <div className="w-1.5 h-5 bg-red-500 rounded-full animate-pulse" style={{ animationDelay: '150ms' }}></div>
                                            <div className="w-1.5 h-4 bg-red-400 rounded-full animate-pulse" style={{ animationDelay: '300ms' }}></div>
                                            <div className="w-1.5 h-6 bg-red-500 rounded-full animate-pulse" style={{ animationDelay: '100ms' }}></div>
                                            <div className="w-1.5 h-3 bg-red-400 rounded-full animate-pulse" style={{ animationDelay: '250ms' }}></div>
                                        </div>
                                        <span className="text-xs font-bold text-red-500">Listening...</span>
                                    </div>
                                    {interimTranscript && (
                                        <p className="text-xs text-red-400 italic">{interimTranscript}</p>
                                    )}
                                </div>
                            </div>
                        )}

                        {isSpeakingState && (
                            <div className="flex justify-start">
                                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center mr-2 mt-1">
                                    <span className="text-xs">🔊</span>
                                </div>
                                <div className={`rounded-2xl px-4 py-2 shadow-sm ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-primary/5 border-primary/20'} rounded-bl-none`}>
                                    <div className="flex items-center space-x-1">
                                        <div className="w-1 h-2 bg-primary rounded-full animate-pulse" style={{ animationDelay: '0ms' }}></div>
                                        <div className="w-1 h-3 bg-primary rounded-full animate-pulse" style={{ animationDelay: '100ms' }}></div>
                                        <div className="w-1 h-4 bg-primary rounded-full animate-pulse" style={{ animationDelay: '200ms' }}></div>
                                        <div className="w-1 h-3 bg-primary rounded-full animate-pulse" style={{ animationDelay: '300ms' }}></div>
                                        <div className="w-1 h-2 bg-primary rounded-full animate-pulse" style={{ animationDelay: '400ms' }}></div>
                                        <span className={`text-xs ml-2 ${darkMode ? 'text-gray-400' : 'text-primary/60'}`}>Speaking...</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {isTyping && (
                            <div className="flex justify-start">
                                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center mr-2 mt-1">
                                    <span className="text-xs">🤖</span>
                                </div>
                                <div className={`rounded-2xl px-4 py-3 shadow-sm ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'} rounded-bl-none`}>
                                    <div className="flex space-x-1">
                                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Quick Chips */}
                    <div className={`px-4 py-2 overflow-x-auto no-scrollbar flex space-x-2 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
                        {quickChips.map((chip, idx) => (
                            <button
                                key={idx}
                                onClick={() => handleSend(chip.label)}
                                disabled={isTyping || isRecording}
                                className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors disabled:opacity-50 ${darkMode ? 'bg-[#4a4a49] border-gray-600 text-gray-300 hover:bg-gray-600' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'}`}
                            >
                                <span className="mr-1">{chip.icon}</span> {chip.label}
                            </button>
                        ))}
                    </div>

                    {/* Input Area */}
                    <div className={`p-3 pb-6 border-t ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                        {sendError && (
                            <div className={`mb-3 rounded-2xl px-4 py-3 text-sm border ${darkMode ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-100 text-red-600'}`}>
                                {sendError}
                            </div>
                        )}
                        <div className={`flex items-center rounded-3xl px-2 py-1 ${darkMode ? 'bg-gray-700' : 'bg-gray-100'}`}>
                            <button
                                onClick={() => handleSend("Here is my location: [21.42, 39.82]")}
                                disabled={isRecording || isTyping}
                                className={`p-2 rounded-full ${darkMode ? 'text-gray-400 hover:bg-gray-600' : 'text-gray-500 hover:bg-gray-200'}`}
                                title="Send Location"
                            >
                                <MapPin size={20} />
                            </button>
                            <input
                                type="text"
                                value={interimTranscript || message}
                                onChange={(e) => {
                                    setMessage(e.target.value);
                                    setInterimTranscript('');
                                    if (sendError) setSendError('');
                                }}
                                placeholder={isRecording ? "Listening..." : "Type or tap mic to speak..."}
                                className="flex-1 bg-transparent px-2 py-3 outline-none text-sm font-medium"
                                style={{ color: darkMode ? 'white' : 'black' }}
                                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                                maxLength={MAX_ASSISTANT_MESSAGE_LENGTH}
                                disabled={isRecording || isTyping}
                            />
                            {(message.trim() || interimTranscript.trim()) && !isRecording ? (
                                <button
                                    onClick={() => handleSend(interimTranscript || message)}
                                    disabled={isTyping}
                                    className="p-2 bg-primary text-white rounded-full shadow-md active:scale-95 transition-transform disabled:opacity-50"
                                >
                                    <Send size={18} />
                                </button>
                            ) : (
                                <button
                                    onClick={toggleRecord}
                                    disabled={!voiceSupported || isTyping}
                                    className={`p-2 rounded-full transition-all duration-300 ${isRecording
                                        ? 'bg-red-500 text-white shadow-lg shadow-red-300 animate-pulse scale-110'
                                        : voiceSupported
                                            ? (darkMode ? 'text-gray-400 hover:bg-gray-600 hover:text-white' : 'text-gray-500 hover:bg-gray-200')
                                            : 'text-gray-300 cursor-not-allowed'
                                        }`}
                                    title={voiceSupported ? (isRecording ? 'Stop recording' : 'Start voice input') : 'Voice not supported in this browser'}
                                >
                                    {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
                                </button>
                            )}
                        </div>
                        {!voiceSupported && (
                            <p className="text-xs text-center text-gray-400 mt-1">Voice input not available. Use Chrome or Edge for voice features.</p>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};
