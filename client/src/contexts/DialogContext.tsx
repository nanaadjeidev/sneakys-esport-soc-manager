import React, { createContext, useContext, useState, useCallback, useEffect, useRef, ReactNode } from 'react';
import { createPortal } from 'react-dom';

type DialogVariant = 'info' | 'warning' | 'danger';

interface DialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: DialogVariant;
}

interface DialogState {
  type: 'alert' | 'confirm';
  title?: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  variant: DialogVariant;
  resolve: (value: boolean) => void;
}

interface DialogContextType {
  alert: (options: DialogOptions | string) => Promise<void>;
  confirm: (options: DialogOptions | string) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

const variantButtonStyles: Record<DialogVariant, string> = {
  info: 'bg-purple-600 hover:bg-purple-500 focus:ring-purple-500',
  warning: 'bg-amber-600 hover:bg-amber-500 focus:ring-amber-500',
  danger: 'bg-red-600 hover:bg-red-500 focus:ring-red-500',
};

function DialogModal({ dialog, onClose }: { dialog: DialogState; onClose: (result: boolean) => void }) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
      onClose(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-[10000] flex items-center justify-center p-4"
      onClick={handleBackdropClick}
    >
      <div
        ref={panelRef}
        data-demo="demo-dialog"
        className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl border border-purple-500/20 shadow-2xl max-w-md w-full p-6"
      >
        {dialog.title && (
          <h3 className="text-lg font-semibold text-white mb-2">{dialog.title}</h3>
        )}
        <p className="text-slate-300 mb-6 whitespace-pre-wrap">{dialog.message}</p>
        <div className="flex justify-end gap-3">
          {dialog.type === 'confirm' && (
            <button
              onClick={() => onClose(false)}
              className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-500"
            >
              {dialog.cancelLabel}
            </button>
          )}
          <button
            ref={confirmRef}
            onClick={() => onClose(true)}
            className={`px-4 py-2 rounded-lg text-white transition-colors focus:outline-none focus:ring-2 ${variantButtonStyles[dialog.variant]}`}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const showDialog = useCallback((type: 'alert' | 'confirm', options: DialogOptions | string): Promise<boolean> => {
    const opts = typeof options === 'string' ? { message: options } : options;
    return new Promise<boolean>((resolve) => {
      setDialog({
        type,
        title: opts.title,
        message: opts.message,
        confirmLabel: opts.confirmLabel || 'OK',
        cancelLabel: opts.cancelLabel || 'Cancel',
        variant: opts.variant || 'info',
        resolve,
      });
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    if (dialog) {
      dialog.resolve(result);
      setDialog(null);
    }
  }, [dialog]);

  const contextValue = React.useMemo<DialogContextType>(() => ({
    alert: (options) => showDialog('alert', options).then(() => {}),
    confirm: (options) => showDialog('confirm', options),
  }), [showDialog]);

  return (
    <DialogContext.Provider value={contextValue}>
      {children}
      {dialog && <DialogModal dialog={dialog} onClose={handleClose} />}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (context === undefined) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return context;
}
