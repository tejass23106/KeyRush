import React from 'react';
import { MessageCircle } from 'lucide-react';

interface ChatButtonProps {
  hasUnread: boolean;
  onClick: () => void;
}

export const ChatButton: React.FC<ChatButtonProps> = ({ hasUnread, onClick }) => {
  return (
    <button
      onClick={onClick}
      aria-label="Open chat"
      style={{
        position: 'fixed',
        bottom: '24px',
        left: '24px',
        zIndex: 999,
        width: '56px',
        height: '56px',
        borderRadius: '50%',
        border: 'none',
        backgroundColor: 'var(--accent-primary)',
        color: 'white',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'transform 0.15s, background-color 0.15s',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'scale(1.05)';
        e.currentTarget.style.backgroundColor = 'var(--accent-secondary)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'scale(1)';
        e.currentTarget.style.backgroundColor = 'var(--accent-primary)';
      }}
    >
      <MessageCircle size={22} />
      {hasUnread && (
        <span
          style={{
            position: 'absolute',
            top: '-2px',
            right: '-2px',
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: '#E53E3E',
            border: '2px solid var(--bg-surface)',
          }}
        />
      )}
    </button>
  );
};

export default ChatButton;
