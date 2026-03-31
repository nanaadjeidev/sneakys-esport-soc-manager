import { useState, useEffect } from 'react';
import homeTheme from '../../../config/homeTheme';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDangerous?: boolean;
  /** If provided, the user must type this exact phrase before confirming */
  confirmPhrase?: string;
}

const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDangerous = false,
  confirmPhrase,
}: ConfirmDialogProps) => {
  const [phraseInput, setPhraseInput] = useState('');

  useEffect(() => {
    if (!isOpen) setPhraseInput('');
  }, [isOpen]);

  if (!isOpen) return null;

  const phraseMatches = !confirmPhrase || phraseInput === confirmPhrase;

  const handleConfirm = () => {
    if (!phraseMatches) return;
    onConfirm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Dialog */}
      <div
        className="relative max-w-md w-full rounded-xl border shadow-2xl p-6"
        style={{
          backgroundColor: homeTheme.background.secondary,
          borderColor: `${homeTheme.accents.primary}33`,
        }}
      >
        {/* Icon */}
        <div className="flex items-center justify-center mb-4">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center"
            style={{
              backgroundColor: isDangerous
                ? 'rgba(239, 68, 68, 0.2)'
                : `${homeTheme.accents.primary}22`,
            }}
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              style={{ color: isDangerous ? '#ef4444' : homeTheme.accents.primary }}
            >
              {isDangerous ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              )}
            </svg>
          </div>
        </div>

        {/* Title */}
        <h3 className="text-xl font-bold text-center mb-2" style={{ color: homeTheme.text.primary }}>
          {title}
        </h3>

        {/* Message */}
        <p className="text-center mb-4" style={{ color: homeTheme.text.secondary }}>
          {message}
        </p>

        {/* Confirmation phrase input */}
        {confirmPhrase && (
          <div className="mb-6">
            <p className="text-sm text-center mb-2" style={{ color: homeTheme.text.secondary }}>
              Type <span className="font-semibold" style={{ color: homeTheme.text.primary }}>{confirmPhrase}</span> to confirm
            </p>
            <input
              type="text"
              value={phraseInput}
              onChange={(e) => setPhraseInput(e.target.value)}
              onPaste={(e) => e.preventDefault()}
              className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: phraseInput.length > 0 && !phraseMatches
                  ? '#ef4444'
                  : `${homeTheme.accents.primary}44`,
                color: homeTheme.text.primary,
                fontSize: '16px',
              }}
              placeholder={confirmPhrase}
              autoComplete="off"
            />
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors border"
            style={{
              backgroundColor: 'transparent',
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.secondary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
              e.currentTarget.style.color = homeTheme.text.primary;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = homeTheme.text.secondary;
            }}
          >
            {cancelText}
          </button>
          <button
            onClick={handleConfirm}
            disabled={!phraseMatches}
            className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: isDangerous ? '#ef4444' : homeTheme.accents.primary,
              color: '#ffffff',
            }}
            onMouseEnter={(e) => {
              if (!phraseMatches) return;
              e.currentTarget.style.opacity = '0.9';
            }}
            onMouseLeave={(e) => {
              if (!phraseMatches) return;
              e.currentTarget.style.opacity = '1';
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
