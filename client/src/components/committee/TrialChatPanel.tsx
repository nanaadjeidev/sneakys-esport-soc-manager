import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessage, ChatMessageIcon } from '../../types';

interface TrialChatPanelProps {
  messages: ChatMessage[];
  currentUserId: number | undefined;
  onSendMessage: (text: string) => void;
  isConnected: boolean;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function getAvatarColor(name: string): string {
  const colors = [
    'bg-purple-500', 'bg-blue-500', 'bg-green-500', 'bg-amber-500',
    'bg-red-500', 'bg-indigo-500', 'bg-pink-500', 'bg-teal-500',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function SystemIcon({ icon }: { icon?: ChatMessageIcon }) {
  const cls = 'w-3 h-3 flex-shrink-0';
  switch (icon) {
    case 'round':
      return (
        <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
        </svg>
      );
    case 'rating':
      return (
        <svg className={cls} fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      );
    case 'finish':
      return (
        <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'join':
      return (
        <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
        </svg>
      );
    case 'leave':
      return (
        <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h12v-1a6 6 0 00-6-6zM21 12h-6" />
        </svg>
      );
    default:
      return (
        <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
  }
}

function SystemMessage({ message }: { message: ChatMessage }) {
  return (
    <div className="flex items-center gap-2 py-0.5 px-1">
      <div className="flex-1 h-px bg-slate-600/60" />
      <div className="flex items-center gap-1.5 text-xs text-slate-300 flex-shrink-0 max-w-[80%] text-center">
        <div className="flex items-center gap-1.5 bg-slate-800/60 rounded-full px-2 py-0.5">
          <SystemIcon icon={message.icon} />
          <span className="leading-tight">{message.text}</span>
          <span className="text-slate-500 tabular-nums">{formatTime(message.timestamp)}</span>
        </div>
      </div>
      <div className="flex-1 h-px bg-slate-600/60" />
    </div>
  );
}

function ChatBubble({ message, isSelf }: { message: ChatMessage; isSelf: boolean }) {
  const avatarColor = getAvatarColor(message.displayName);
  const initial = message.displayName.charAt(0).toUpperCase();

  return (
    <div className={`flex items-end gap-2 ${isSelf ? 'flex-row-reverse' : ''}`}>
      {message.avatarUrl ? (
        <img
          src={message.avatarUrl}
          className="w-6 h-6 rounded-full flex-shrink-0 object-cover"
          alt={message.displayName}
        />
      ) : (
        <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-white text-[10px] font-bold ${avatarColor}`}>
          {initial}
        </div>
      )}

      <div className={`flex flex-col gap-0.5 max-w-[78%] ${isSelf ? 'items-end' : 'items-start'}`}>
        {!isSelf && (
          <span className="text-[11px] text-slate-400 px-1 font-medium">{message.displayName}</span>
        )}
        <div className={`px-3 py-2 text-sm text-white leading-snug break-words ${
          isSelf
            ? 'bg-indigo-600/50 border border-indigo-400/20 rounded-2xl rounded-br-sm'
            : 'bg-white/8 border border-white/10 rounded-2xl rounded-bl-sm'
        }`}>
          {message.text}
        </div>
        <span className="text-[10px] text-slate-600 px-1 tabular-nums">{formatTime(message.timestamp)}</span>
      </div>
    </div>
  );
}

export const TrialChatPanel: React.FC<TrialChatPanelProps> = ({
  messages,
  currentUserId,
  onSendMessage,
  isConnected,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [lastSeenCount, setLastSeenCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const unreadCount = Math.max(0, messages.length - lastSeenCount);

  // Auto-scroll to bottom when new messages arrive (only when open)
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Mark all as seen when panel is open
  useEffect(() => {
    if (isOpen) {
      setLastSeenCount(messages.length);
    }
  }, [isOpen, messages.length]);

  const handleOpen = () => {
    setIsOpen(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleClose = () => {
    setIsOpen(false);
    setLastSeenCount(messages.length);
  };

  const handleSend = () => {
    const text = inputValue.trim();
    if (!text || !isConnected) return;
    onSendMessage(text);
    setInputValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-3">
      {/* Chat Panel */}
      {isOpen && (
        <div className="flex flex-col w-[calc(100vw-2rem)] sm:w-80 rounded-2xl overflow-hidden bg-slate-900/98 border border-white/10 shadow-2xl backdrop-blur-xl"
          style={{ height: 'min(460px, calc(100vh - 7rem))' }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 flex-shrink-0 bg-white/3">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isConnected ? 'bg-green-400' : 'bg-slate-500'}`} />
              <span className="text-sm font-semibold text-white">Trial Chat</span>
              <span className="text-xs text-slate-500">{messages.filter(m => m.type === 'chat').length} messages</span>
            </div>
            <button
              onClick={handleClose}
              className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-slate-400 hover:text-white"
              aria-label="Close chat"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-500">
                <svg className="w-10 h-10 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <p className="text-xs text-center leading-relaxed">
                  Chat with other operators.<br />System events will appear here too.
                </p>
              </div>
            )}
            {messages.map(msg =>
              msg.type === 'system' ? (
                <SystemMessage key={msg.id} message={msg} />
              ) : (
                <ChatBubble key={msg.id} message={msg} isSelf={msg.userId === currentUserId} />
              )
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="flex items-center gap-2 px-3 py-3 border-t border-white/10 flex-shrink-0 bg-white/3">
            <input
              ref={inputRef}
              value={inputValue}
              onChange={e => setInputValue(e.target.value.slice(0, 500))}
              onKeyDown={handleKeyDown}
              placeholder={isConnected ? 'Message operators...' : 'Connecting...'}
              disabled={!isConnected}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-white/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              style={{ fontSize: '16px' }}
              maxLength={500}
            />
            <button
              onClick={handleSend}
              disabled={!inputValue.trim() || !isConnected}
              className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-xl bg-indigo-600/80 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Send message"
            >
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Toggle Button */}
      <button
        onClick={isOpen ? handleClose : handleOpen}
        className="relative w-12 h-12 flex items-center justify-center rounded-full bg-slate-800 hover:bg-slate-700 border border-white/20 shadow-xl transition-all hover:scale-105 active:scale-95 text-white"
        aria-label={isOpen ? 'Close chat' : 'Open chat'}
      >
        {isOpen ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
        )}
        {!isOpen && unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 flex items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white px-1 shadow-md">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
};
