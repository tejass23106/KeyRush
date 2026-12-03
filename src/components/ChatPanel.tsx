import React, { useRef, useEffect, useState } from 'react';
import { X, Send } from 'lucide-react';
import { ChatMessage } from '../types/chat';
import { QUICK_MESSAGE_CATEGORIES } from '../data/chatMessages';

interface ChatPanelProps {
  roomCode: string;
  currentPlayerId: string;
  currentPlayerName: string;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onClose: () => void;
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${hours}:${minutes} ${ampm}`;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  roomCode,
  currentPlayerId,
  messages,
  onSendMessage,
  onClose,
}) => {
  const [inputText, setInputText] = useState('');
  const [activeCategory, setActiveCategory] = useState(QUICK_MESSAGE_CATEGORIES[0].id);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const MAX_CHARS = 200;
  const remaining = MAX_CHARS - inputText.length;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    textareaRef.current?.focus();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const handleSend = () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const activeMessages =
    QUICK_MESSAGE_CATEGORIES.find((c) => c.id === activeCategory)?.messages ?? [];

  return (
    <div
      role="dialog"
      aria-label="Room chat"
      style={{
        position: 'fixed',
        bottom: '90px',
        left: '24px',
        width: 'min(360px, calc(100vw - 48px))',
        maxHeight: 'min(520px, calc(100dvh - 120px))',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
        zIndex: 1000,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontWeight: 600,
              fontSize: '0.9375rem',
              color: 'var(--text-primary)',
            }}
          >
            Room Chat
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              color: 'var(--accent-primary)',
              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 12%, transparent)',
              padding: '2px 6px',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            #{roomCode}
          </span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close chat"
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            padding: '4px',
            borderRadius: 'var(--radius-sm)',
            transition: 'color 0.15s',
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.color = 'var(--text-primary)')
          }
          onMouseLeave={(e) =>
            (e.currentTarget.style.color = 'var(--text-secondary)')
          }
        >
          <X size={18} />
        </button>
      </div>

      {/* Messages Area */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          minHeight: 0,
        }}
      >
        {messages.length === 0 && (
          <p
            style={{
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '0.8125rem',
              margin: 'auto',
            }}
          >
            No messages yet. Say hello!
          </p>
        )}
        {messages.map((msg) => {
          const isOwn = msg.senderId === currentPlayerId;
          return (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isOwn ? 'flex-end' : 'flex-start',
              }}
            >
              <span
                style={{
                  fontSize: '0.6875rem',
                  color: 'var(--text-secondary)',
                  marginBottom: '2px',
                  fontWeight: isOwn ? 600 : 400,
                }}
              >
                {isOwn ? 'You' : msg.senderName}
              </span>
              <div
                style={{
                  maxWidth: '80%',
                  padding: '7px 11px',
                  borderRadius: isOwn
                    ? 'var(--radius-md) var(--radius-md) var(--radius-sm) var(--radius-md)'
                    : 'var(--radius-md) var(--radius-md) var(--radius-md) var(--radius-sm)',
                  backgroundColor: isOwn
                    ? 'color-mix(in srgb, var(--accent-primary) 15%, transparent)'
                    : 'var(--bg-page)',
                  border: isOwn
                    ? '1px solid color-mix(in srgb, var(--accent-primary) 30%, transparent)'
                    : '1px solid var(--border-subtle)',
                  wordBreak: 'break-word',
                }}
              >
                <span
                  style={{
                    fontSize: '0.875rem',
                    color: 'var(--text-primary)',
                    lineHeight: 1.4,
                  }}
                >
                  {msg.text}
                </span>
              </div>
              <span
                style={{
                  fontSize: '0.6875rem',
                  color: 'var(--text-secondary)',
                  marginTop: '2px',
                  opacity: 0.75,
                }}
              >
                {formatTimestamp(msg.timestamp)}
              </span>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Messages */}
      <div
        style={{
          borderTop: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        {/* Category Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '2px',
            overflowX: 'auto',
            padding: '8px 12px 0',
            scrollbarWidth: 'none',
          }}
        >
          {QUICK_MESSAGE_CATEGORIES.map((cat) => {
            const isActive = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                style={{
                  flexShrink: 0,
                  padding: '4px 10px',
                  fontSize: '0.6875rem',
                  fontWeight: isActive ? 600 : 400,
                  border: 'none',
                  borderRadius: 'var(--radius-sm) var(--radius-sm) 0 0',
                  cursor: 'pointer',
                  color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  backgroundColor: isActive
                    ? 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                    : 'transparent',
                  borderBottom: isActive
                    ? '2px solid var(--accent-primary)'
                    : '2px solid transparent',
                  transition: 'all 0.15s',
                  whiteSpace: 'nowrap',
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Quick Message Buttons */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px',
            padding: '8px 12px',
            maxHeight: '80px',
            overflowY: 'auto',
          }}
        >
          {activeMessages.map((msg) => (
            <button
              key={msg}
              onClick={() => onSendMessage(msg)}
              style={{
                padding: '3px 8px',
                fontSize: '0.75rem',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                backgroundColor: 'var(--bg-page)',
                color: 'var(--text-primary)',
                transition: 'all 0.12s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--accent-primary)';
                e.currentTarget.style.color = 'var(--accent-primary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }}
            >
              {msg}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <div
        style={{
          borderTop: '1px solid var(--border-subtle)',
          padding: '10px 12px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => {
                if (e.target.value.length <= MAX_CHARS) {
                  setInputText(e.target.value);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              style={{
                width: '100%',
                resize: 'none',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '7px 10px',
                fontSize: '0.875rem',
                fontFamily: 'var(--font-sans)',
                backgroundColor: 'var(--bg-page)',
                color: 'var(--text-primary)',
                outline: 'none',
                lineHeight: 1.4,
                boxSizing: 'border-box',
                transition: 'border-color 0.15s',
              }}
              onFocus={(e) =>
                (e.currentTarget.style.borderColor = 'var(--accent-primary)')
              }
              onBlur={(e) =>
                (e.currentTarget.style.borderColor = 'var(--border-subtle)')
              }
            />
            <span
              style={{
                fontSize: '0.6875rem',
                color: remaining < 20 ? 'var(--error-text)' : 'var(--text-secondary)',
                display: 'block',
                textAlign: 'right',
                marginTop: '2px',
              }}
            >
              {remaining}
            </span>
          </div>
          <button
            onClick={handleSend}
            disabled={!inputText.trim()}
            aria-label="Send message"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              backgroundColor: inputText.trim()
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
              color: 'white',
              cursor: inputText.trim() ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background-color 0.15s',
              marginBottom: '18px',
            }}
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatPanel;
