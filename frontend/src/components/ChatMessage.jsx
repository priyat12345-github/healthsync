import React from 'react';
import { Bot, User, AlertTriangle } from 'lucide-react';

export const ChatMessage = ({ message }) => {
  const isUser = (message.role === 'user') || (message.sender === 'user');
  const text = message.message || message.text || '';
  const isEmergency = message.is_emergency;

  const formattedTime = message.created_at
    ? new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className={`flex gap-3 max-w-3xl my-2 ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}>
      {/* Avatar */}
      <div
        className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs flex-shrink-0 font-bold shadow-sm ${
          isUser
            ? 'bg-slate-800 text-white'
            : isEmergency
            ? 'bg-rose-100 text-rose-700 border border-rose-200'
            : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
        }`}
      >
        {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
      </div>

      {/* Bubble Content */}
      <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
        <div className="flex items-center gap-2 mb-1 px-1">
          <span className="text-[11px] font-bold text-slate-500">
            {isUser ? 'You' : 'HealthSync AI'}
          </span>
          {formattedTime && (
            <span className="text-[10px] text-slate-400">{formattedTime}</span>
          )}
        </div>

        <div
          className={`rounded-2xl p-4 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
            isUser
              ? 'bg-emerald-600 text-white rounded-tr-sm font-medium'
              : isEmergency
              ? 'bg-rose-50 border border-rose-200 text-rose-950 rounded-tl-sm'
              : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
          }`}
        >
          {isEmergency && (
            <div className="flex items-center gap-1.5 text-rose-700 font-bold text-xs mb-2 pb-1 border-b border-rose-200">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>Urgent Medical Attention Notice</span>
            </div>
          )}
          {text}
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;
