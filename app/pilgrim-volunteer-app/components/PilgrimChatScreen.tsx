import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, Send, User, Loader2, MessageCircle, AlertCircle, RefreshCw } from 'lucide-react';
import * as api from '../services/apiService';

interface PilgrimChatScreenProps {
  onBack?: () => void;
  darkMode?: boolean;
  incidentId?: string;
  otherUserId?: string;
  otherUserName?: string;
  isVolunteerView?: boolean;
}

const MAX_MESSAGE_LENGTH = 1000;

export const PilgrimChatScreen: React.FC<PilgrimChatScreenProps> = ({
  onBack,
  darkMode = false,
  incidentId: propIncidentId,
  otherUserId: propOtherUserId,
  otherUserName: propOtherUserName,
  isVolunteerView = false,
}) => {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [retryingMessageId, setRetryingMessageId] = useState<string | null>(null);
  const [incidentId, setIncidentId] = useState(propIncidentId || '');
  const [otherUserId, setOtherUserId] = useState(propOtherUserId || '');
  const [otherUserName, setOtherUserName] = useState(propOtherUserName || 'Volunteer');
  const [incidentInfo, setIncidentInfo] = useState<any>(null);
  const [noActiveIncident, setNoActiveIncident] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const currentUserId = useRef<string>('');

  useEffect(() => {
    try {
      const storedUser = api.getStoredUser();
      if (storedUser) {
        currentUserId.current = storedUser.userId || storedUser.id || '';
      }

      const token = api.getToken();
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        currentUserId.current = payload.userId || payload.id || currentUserId.current;
      }
    } catch {
      currentUserId.current = '';
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, []);

  const loadThread = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setNoActiveIncident(false);

    try {
      let activeIncidentId = propIncidentId;
      let activeOtherUserId = propOtherUserId;
      let activeOtherUserName = propOtherUserName;
      let activeIncidentInfo = null;

      if (!activeIncidentId) {
        const data = await api.getMyActiveIncident();
        if (!data.active) {
          setNoActiveIncident(true);
          setMessages([]);
          return;
        }

        activeIncidentId = data.active.incident.id;
        activeIncidentInfo = data.active.incident;

        if (isVolunteerView && data.active.pilgrim) {
          activeOtherUserId = data.active.pilgrim.userId;
          activeOtherUserName = data.active.pilgrim.name;
        } else if (data.active.volunteer) {
          activeOtherUserId = data.active.volunteer.userId;
          activeOtherUserName = data.active.volunteer.name;
        }
      }

      if (!activeIncidentId) {
        setNoActiveIncident(true);
        setMessages([]);
        return;
      }

      setIncidentId(activeIncidentId);
      setIncidentInfo(activeIncidentInfo);
      setOtherUserId(activeOtherUserId || '');
      setOtherUserName(activeOtherUserName || (isVolunteerView ? 'Pilgrim' : 'Volunteer'));

      const msgData = await api.getMessages(activeIncidentId);
      setMessages(msgData.messages || []);
      setSendError('');
      scrollToBottom();
    } catch (err: any) {
      console.error('Chat init error:', err);
      setLoadError(err?.message || 'Unable to open the conversation right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [isVolunteerView, propIncidentId, propOtherUserId, propOtherUserName, scrollToBottom]);

  useEffect(() => {
    loadThread();
  }, [loadThread]);

  useEffect(() => {
    const socket = api.getSocket();
    const handleNewMessage = (data: any) => {
      if (data.incident_id === incidentId) {
        setMessages(prev => {
          if (prev.find(m => m.id === data.id)) return prev;
          return [...prev, data];
        });
        scrollToBottom();
      }
    };

    socket.on('message:new', handleNewMessage);
    return () => { socket.off('message:new', handleNewMessage); };
  }, [incidentId, scrollToBottom]);

  const sendTextMessage = async (rawText: string, retryMessageId?: string) => {
    const text = rawText.trim();

    if (!text) {
      setSendError('Message cannot be empty.');
      return;
    }

    if (text.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    if (!incidentId) {
      setSendError('This chat is not linked to an active incident yet.');
      return;
    }

    if (!otherUserId) {
      setSendError(isVolunteerView
        ? 'Messaging unlocks once a pilgrim is linked to this task.'
        : 'Messaging unlocks once a volunteer is assigned to your incident.');
      return;
    }

    setSending(true);
    setSendError('');
    if (retryMessageId) {
      setRetryingMessageId(retryMessageId);
    } else {
      setMessage('');
    }

    const tempMsg = retryMessageId ? null : {
      id: `temp-${Date.now()}`,
      incident_id: incidentId,
      sender_id: currentUserId.current,
      sender_name: 'You',
      receiver_id: otherUserId,
      message: text,
      message_type: 'TEXT',
      created_at: new Date().toISOString(),
    };

    if (tempMsg) {
      setMessages(prev => [...prev, tempMsg]);
      scrollToBottom();
    } else {
      setMessages(prev => prev.map(m => m.id === retryMessageId ? { ...m, failed: false } : m));
    }

    try {
      const result = await api.sendMessage({
        incident_id: incidentId,
        receiver_id: otherUserId,
        message: text,
      });

      if (tempMsg) {
        setMessages(prev =>
          prev.map(m => m.id === tempMsg.id ? { ...result.message, sender_name: 'You' } : m)
        );
      } else if (retryMessageId) {
        setMessages(prev =>
          prev.map(m => m.id === retryMessageId ? { ...result.message, sender_name: 'You' } : m)
        );
      }
    } catch (err: any) {
      const nextError = err?.message || 'Message could not be sent. Please try again.';
      setSendError(nextError);

      if (tempMsg) {
        setMessages(prev =>
          prev.map(m => m.id === tempMsg.id ? { ...m, failed: true } : m)
        );
      } else if (retryMessageId) {
        setMessages(prev =>
          prev.map(m => m.id === retryMessageId ? { ...m, failed: true } : m)
        );
      }
    } finally {
      setSending(false);
      setRetryingMessageId(null);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendTextMessage(message);
  };

  const formatTime = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const canSend = Boolean(incidentId && otherUserId && !loading && !noActiveIncident && !loadError);

  if (!loading && noActiveIncident) {
    return (
      <div className={`flex flex-col h-full items-center justify-center p-8 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
        <div className={`text-center ${darkMode ? 'text-white' : 'text-gray-800'}`}>
          <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${darkMode ? 'bg-gray-700' : 'bg-gray-100'}`}>
            <MessageCircle size={40} className="text-gray-400" />
          </div>
          <h2 className="text-xl font-bold mb-2">No Active Conversation</h2>
          <p className={`text-sm mb-6 max-w-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            {isVolunteerView
              ? 'You do not have an active task with a pilgrim yet. Accept a task to start chatting.'
              : 'You do not have an active incident yet. Request help through SOS or the health check to connect with a volunteer.'}
          </p>
          {onBack && (
            <button onClick={onBack} className="px-6 py-2 bg-primary text-white rounded-xl font-bold">
              Go Back
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!loading && loadError) {
    return (
      <div className={`flex flex-col h-full items-center justify-center p-8 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
        <div className={`text-center max-w-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>
          <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${darkMode ? 'bg-red-900/30 text-red-300' : 'bg-red-50 text-red-500'}`}>
            <AlertCircle size={40} />
          </div>
          <h2 className="text-xl font-bold mb-2">Conversation Unavailable</h2>
          <p className={`text-sm mb-6 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{loadError}</p>
          <div className="flex items-center justify-center gap-3">
            <button onClick={loadThread} className="px-5 py-2.5 bg-primary text-white rounded-xl font-bold flex items-center space-x-2">
              <RefreshCw size={16} />
              <span>Retry</span>
            </button>
            {onBack && (
              <button onClick={onBack} className={`px-5 py-2.5 rounded-xl font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-600'}`}>
                Back
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full animate-in slide-in-from-right duration-300 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
      <div className={`p-4 shadow-md flex items-center justify-between z-10 text-white rounded-b-3xl ${isVolunteerView ? (darkMode ? 'bg-secondary/80' : 'bg-secondary') : (darkMode ? 'bg-primary/80' : 'bg-primary')}`}>
        <div className="flex items-center space-x-3">
          {onBack && (
            <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-white/20">
              <ChevronLeft size={24} />
            </button>
          )}
          <div className="flex items-center space-x-3">
            <div className="bg-white/20 p-2 rounded-full">
              <User size={20} />
            </div>
            <div>
              <h1 className="font-bold text-sm">{otherUserName}</h1>
              <p className="text-xs text-white/80 flex items-center">
                <span className="w-1.5 h-1.5 bg-green-400 rounded-full mr-1"></span>
                {isVolunteerView ? 'Pilgrim' : 'Volunteer'} • Support Thread
              </p>
            </div>
          </div>
        </div>
        {(incidentInfo || incidentId) && (
          <div className="flex items-center space-x-1 bg-white/15 px-2 py-1 rounded-lg">
            <AlertCircle size={12} />
            <span className="text-[10px] font-bold">{incidentInfo?.type || 'INCIDENT'}</span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 size={32} className="animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className={`flex-1 overflow-y-auto p-4 space-y-3 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
            <div className="text-center">
              <span className={`inline-block text-[10px] px-3 py-1 rounded-full ${darkMode ? 'bg-gray-700 text-gray-400' : 'bg-gray-200 text-gray-500'}`}>
                Messages are linked to incident #{incidentId?.substring(0, 8) || 'pending'}
              </span>
            </div>

            {!otherUserId && (
              <div className={`rounded-2xl px-4 py-3 text-sm border ${darkMode ? 'bg-amber-900/20 border-amber-800 text-amber-300' : 'bg-amber-50 border-amber-100 text-amber-700'}`}>
                {isVolunteerView
                  ? 'A pilgrim has not been linked to this task yet. Messaging will unlock once the task is assigned to a specific person.'
                  : 'A volunteer has not been assigned yet. You can keep checking back here after your incident is picked up.'}
              </div>
            )}

            {sendError && (
              <div className={`rounded-2xl px-4 py-3 text-sm border ${darkMode ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-100 text-red-600'}`}>
                {sendError}
              </div>
            )}

            {messages.length === 0 && (
              <div className="text-center py-8">
                <MessageCircle size={32} className={`mx-auto mb-2 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
                <p className={`text-sm ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>No messages yet.</p>
              </div>
            )}

            {messages.map((msg) => {
              const isMe = msg.sender_id === currentUserId.current;
              const isRetrying = retryingMessageId === msg.id;

              return (
                <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-sm ${isMe
                    ? `${darkMode ? 'bg-primary/80 text-white' : 'bg-primary text-white'} rounded-br-none`
                    : `${darkMode ? 'bg-[#4a4a49] text-gray-200 border border-gray-600' : 'bg-white text-gray-800 border border-gray-100'} rounded-bl-none`
                    } ${msg.failed ? 'opacity-80' : ''}`}>
                    {!isMe && (
                      <p className={`text-[10px] font-bold mb-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                        {msg.sender_name}
                      </p>
                    )}
                    <p className="text-sm whitespace-pre-wrap break-words">{msg.message}</p>
                    <div className="flex items-center justify-end space-x-2 mt-1">
                      {msg.failed && (
                        <button
                          onClick={() => sendTextMessage(msg.message, msg.id)}
                          disabled={isRetrying || sending}
                          className="text-[9px] font-bold text-red-200 underline underline-offset-2 disabled:no-underline"
                        >
                          {isRetrying ? 'Retrying...' : 'Retry'}
                        </button>
                      )}
                      <p className={`text-[9px] ${isMe ? 'text-white/60' : (darkMode ? 'text-gray-500' : 'text-gray-400')}`}>
                        {formatTime(msg.created_at)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSend} className={`p-4 border-t flex items-center space-x-2 pb-8 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
            <input
              type="text"
              placeholder={!otherUserId
                ? 'Waiting for assignment...'
                : `Message ${otherUserName}...`}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (sendError) setSendError('');
              }}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={!canSend}
              className={`flex-1 rounded-full px-5 py-3 outline-none focus:ring-2 focus:ring-primary/50 transition-all ${darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-gray-50 border border-gray-200'
                } ${!canSend ? 'opacity-60 cursor-not-allowed' : ''}`}
            />
            <button
              type="submit"
              disabled={!message.trim() || sending || !canSend}
              className={`p-3 rounded-full shadow-lg active:scale-95 transition-transform disabled:opacity-50 ${isVolunteerView ? 'bg-secondary text-white shadow-green-200' : 'bg-primary text-white shadow-primary/30'
                }`}
            >
              {sending ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
            </button>
          </form>
        </>
      )}
    </div>
  );
};
