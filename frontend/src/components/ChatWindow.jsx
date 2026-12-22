import React, { useRef, useEffect } from 'react';
import { Bot, Sparkles, ShieldAlert, HeartPulse } from 'lucide-react';
import ChatMessage from './ChatMessage';

export const ChatWindow = ({
  messages = [],
  loading = false,
  onSelectPrompt,
  starterPrompts = []
}) => {
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const isEmpty = messages.length === 0;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-50/50">
      {/* Informational Safety Banner */}
      <div className="bg-amber-50/80 border-b border-amber-200/60 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>
            <strong>HealthSync Safety Guardrail:</strong> AI responses provide general health information and do not replace professional medical evaluation or diagnosis.
          </span>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {isEmpty ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12 px-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-4 shadow-sm border border-emerald-200">
              <HeartPulse className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              Welcome to HealthSync AI
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Ask about general symptoms, health maintenance, hydration, or medical concepts in simple language.
            </p>

            {starterPrompts.length > 0 && (
              <div className="mt-6 w-full space-y-2">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider text-left mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  Suggested Inquiries
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {starterPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectPrompt && onSelectPrompt(prompt)}
                      className="w-full text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50/60 hover:border-emerald-200 text-xs text-slate-700 transition-all shadow-xs"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {messages.map((msg, index) => (
              <ChatMessage key={msg.id || index} message={msg} />
            ))}

            {/* AI Loading Typing Indicator */}
            {loading && (
              <div className="flex gap-3 max-w-3xl mr-auto my-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center text-xs flex-shrink-0 font-bold shadow-sm">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm p-4 text-xs text-slate-600 shadow-sm flex items-center gap-2.5">
                  <span className="flex gap-1 items-center">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </span>
                  <span className="text-slate-500 font-medium">HealthSync AI is formulating educational guidance...</span>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>
    </div>
  );
};

export default ChatWindow;
