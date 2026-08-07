import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, Loader2, MoreVertical, Phone, RefreshCw, Send, User } from 'lucide-react';
import * as api from '../services/apiService';

interface TeamChatScreenProps {
  onBack?: () => void;
  darkMode?: boolean;
}

const TEAM_CHANNEL_ID = 'volunteer-operations';
const MAX_MESSAGE_LENGTH = 1000;

export const TeamChatScreen: React.FC<TeamChatScreenProps> = ({ onBack, darkMode = false }) => {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [channelTitle, setChannelTitle] = useState('Volunteer Operations');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const currentUser = useMemo(() => api.getStoredUser() || {}, []);
  const currentUserId = currentUser?.userId || currentUser?.id || '';
  const currentUserName = currentUser?.full_name || currentUser?.fullName || 'You';

  const scrollToBottom = useCallback(() => {
    window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
  }, []);

  const loadChat = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const response = await api.getTeamChatState(TEAM_CHANNEL_ID);
      setMessages(response.messages || []);
      setOnlineCount(response.onlineCount || 0);
      setChannelTitle(response.channel?.title || 'Volunteer Operations');
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load the volunteer operations channel.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChat();
  }, [loadChat]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    const socket = api.getSocket();

    const handleNewMessage = (incoming: any) => {
      if (incoming.channel_id !== TEAM_CHANNEL_ID) {
        return;
      }
      setMessages((prev) => {
        if (prev.some((item) => item.id === incoming.id)) {
          return prev;
        }
        return [...prev, incoming];
      });
    };

    const handlePresence = (payload: any) => {
      if (payload?.channelId === TEAM_CHANNEL_ID) {
        setOnlineCount(payload.onlineCount || 0);
      }
    };

    socket.on('team-chat:message', handleNewMessage);
    socket.on('team-chat:presence', handlePresence);

    return () => {
      socket.off('team-chat:message', handleNewMessage);
      socket.off('team-chat:presence', handlePresence);
    };
  }, []);

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = message.trim();

    if (!trimmed) {
      setSendError('Message cannot be empty.');
      return;
    }

    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    try {
      setSending(true);
      setSendError('');
      const response = await api.sendTeamChatMessage({
        channelId: TEAM_CHANNEL_ID,
        message: trimmed,
      });
      const created = response.message;
      setMessages((prev) => {
        if (prev.some((item) => item.id === created.id)) {
          return prev;
        }
        return [...prev, created];
      });
      setMessage('');
    } catch (err: any) {
      setSendError(err?.message || 'Could not send that update right now.');
    } finally {
      setSending(false);
    }
  };

  const formatTime = (value: string) => {
    try {
      return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  if (loading) {
    return (
      <div className={`flex flex-col h-full items-center justify-center ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-white text-gray-800'}`}>
        <Loader2 className="animate-spin text-primary" size={28} />
        <p className="text-sm mt-3">Loading volunteer operations channel...</p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
      <div className={`p-4 shadow-sm flex items-center justify-between z-10 border-b ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
        <div className="flex items-center space-x-3">
          {onBack && (
            <button onClick={onBack} className={`p-2 -ml-2 rounded-full ${darkMode ? 'hover:bg-gray-600 text-gray-300' : 'hover:bg-gray-100 text-gray-600'}`}>
              <ChevronLeft size={24} />
            </button>
          )}
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-full ${darkMode ? 'bg-blue-900/30 text-blue-400' : 'bg-blue-100 text-blue-600'}`}>
              <User size={20} />
            </div>
            <div>
              <h1 className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>{channelTitle}</h1>
              <p className="text-xs text-green-500 font-medium flex items-center">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1"></span>
                {onlineCount} online
              </p>
            </div>
          </div>
        </div>
        <div className={`flex space-x-2 ${darkMode ? 'text-gray-400' : 'text-gray-400'}`}>
          <button type="button" className={`p-2 rounded-full ${darkMode ? 'hover:bg-gray-600' : 'hover:bg-gray-50'}`} title="Voice coordination coming soon">
            <Phone size={20} />
          </button>
          <button type="button" className={`p-2 rounded-full ${darkMode ? 'hover:bg-gray-600' : 'hover:bg-gray-50'}`} title="Channel actions">
            <MoreVertical size={20} />
          </button>
        </div>
      </div>

      <div className={`flex-1 overflow-y-auto p-4 space-y-4 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
        {loadError && (
          <div className={`rounded-2xl px-4 py-3 text-sm border ${darkMode ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-100 text-red-600'}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle size={16} className="mt-0.5" />
                <span>{loadError}</span>
              </div>
              <button type="button" onClick={() => void loadChat()} className="inline-flex items-center gap-1 font-bold">
                <RefreshCw size={14} />
                Retry
              </button>
            </div>
          </div>
        )}

        {!loadError && messages.length === 0 && (
          <div className={`rounded-2xl px-4 py-6 text-sm text-center border ${darkMode ? 'bg-[#4a4a49] border-gray-600 text-gray-300' : 'bg-white border-gray-100 text-gray-500'}`}>
            No volunteer coordination messages yet. Share the first update when your team is ready.
          </div>
        )}

        {messages.map((msg) => {
          const isMe = msg.sender_id === currentUserId;
          const senderName = isMe ? currentUserName : (msg.sender_name || 'Volunteer');

          return (
            <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
              {!isMe && (
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600 mr-2 mt-1">
                  {senderName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className={`max-w-[75%] rounded-2xl px-4 py-3 shadow-sm ${
                isMe
                  ? 'bg-secondary text-white rounded-br-none'
                  : (darkMode ? 'bg-[#4a4a49] text-gray-200 border-gray-600' : 'bg-white text-gray-800 border-gray-100')
              } ${!isMe ? 'rounded-bl-none border' : ''}`}>
                {!isMe && <p className="text-[10px] font-bold text-gray-500 mb-1">{senderName}</p>}
                <p className="text-sm whitespace-pre-wrap">{msg.message}</p>
                <p className={`text-[10px] text-right mt-1 ${isMe ? 'text-green-100' : 'text-gray-400'}`}>{formatTime(msg.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={chatEndRef} />
      </div>

      <form onSubmit={handleSend} className={`p-4 border-t ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
        {sendError && (
          <div className={`rounded-xl px-4 py-3 text-sm border mb-3 ${darkMode ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-100 text-red-600'}`}>
            {sendError}
          </div>
        )}

        <div className="flex items-center space-x-2">
          <input
            type="text"
            placeholder="Share an update with the volunteer team..."
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (sendError) {
                setSendError('');
              }
            }}
            maxLength={MAX_MESSAGE_LENGTH}
            className={`flex-1 rounded-full px-4 py-3 outline-none focus:ring-2 focus:ring-secondary/50 ${darkMode ? 'bg-gray-700 text-white placeholder-gray-400' : 'bg-gray-100 text-gray-800'}`}
          />
          <button
            type="submit"
            disabled={sending || !message.trim() || Boolean(loadError)}
            className="p-3 bg-secondary text-white rounded-full shadow-md hover:bg-green-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {sending ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
          </button>
        </div>
      </form>
    </div>
  );
};
