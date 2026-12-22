import React, { useState, useRef, useEffect } from 'react';
import { Send, CornerDownLeft } from 'lucide-react';

export const ChatInput = ({ onSendMessage, disabled, placeholder = "Type your health question..." }) => {
  const [text, setText] = useState('');
  const [validationError, setValidationError] = useState('');
  const textareaRef = useRef(null);
  const MAX_CHARS = 2000;

  // Auto-resize textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [text]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setValidationError('Please enter a message before sending.');
      return;
    }
    if (trimmed.length > MAX_CHARS) {
      setValidationError(`Message exceeds ${MAX_CHARS} characters limit.`);
      return;
    }
    setValidationError('');
    onSendMessage(trimmed);
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    // Enter without Shift sends message
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleChange = (e) => {
    setText(e.target.value);
    if (validationError) {
      setValidationError('');
    }
  };

  const remaining = MAX_CHARS - text.length;

  return (
    <div className="border-t border-slate-200 bg-white p-3 sm:p-4">
      {validationError && (
        <p className="text-xs text-rose-600 mb-2 font-medium flex items-center gap-1">
          <span>⚠️</span> {validationError}
        </p>
      )}

      <form onSubmit={handleSubmit} className="relative flex items-end gap-2">
        <div className="relative flex-1">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={placeholder}
            maxLength={MAX_CHARS}
            className="w-full resize-none rounded-xl border border-slate-300 py-3 pl-4 pr-16 text-xs sm:text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50 disabled:text-slate-400 placeholder:text-slate-400 transition-all leading-relaxed"
          />
          {text.length > 1500 && (
            <span className={`absolute right-3 bottom-3 text-[10px] ${remaining < 100 ? 'text-rose-500 font-bold' : 'text-slate-400'}`}>
              {remaining}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 sm:px-5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all flex-shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>

      <div className="flex items-center justify-between mt-2 px-1 text-[11px] text-slate-400">
        <span>Press <strong>Enter</strong> to send, <strong>Shift + Enter</strong> for a new line</span>
        <span>{text.length}/{MAX_CHARS}</span>
      </div>
    </div>
  );
};

export default ChatInput;
