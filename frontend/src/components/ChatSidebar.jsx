import React from 'react';
import { PlusCircle, MessageSquare, Trash2, X, ChevronRight } from 'lucide-react';

export const ChatSidebar = ({
  sessions = [],
  currentSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  isOpen,
  onClose
}) => {
  const handleDelete = (e, sessionId) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to delete this conversation?")) {
      onDeleteSession(sessionId);
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-slate-200 p-4 flex flex-col justify-between transform transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 lg:z-auto lg:w-72 lg:rounded-2xl lg:shadow-sm ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full overflow-hidden">
          {/* Header & Close for Mobile */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Conversations
            </h3>
            {onClose && (
              <button
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* New Chat Button */}
          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (onClose) onClose();
            }}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/20 transition-all mb-4"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Chat</span>
          </button>

          {/* Conversation History List */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {sessions.length === 0 ? (
              <div className="text-center py-8 text-slate-400">
                <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-medium">No previous chats</p>
                <p className="text-[11px] text-slate-400 mt-1">Start a conversation above</p>
              </div>
            ) : (
              sessions.map((sess) => {
                const isSelected = currentSessionId === sess.id;
                const formattedDate = sess.created_at
                  ? new Date(sess.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })
                  : '';

                return (
                  <div
                    key={sess.id}
                    onClick={() => {
                      onSelectSession(sess.id);
                      if (onClose) onClose();
                    }}
                    className={`group relative flex items-center justify-between p-2.5 rounded-xl text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/80 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <MessageSquare
                        className={`w-4 h-4 flex-shrink-0 ${
                          isSelected ? 'text-emerald-600' : 'text-slate-400 group-hover:text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{sess.title || 'Health Chat'}</p>
                        {formattedDate && (
                          <span className="text-[10px] text-slate-400">{formattedDate}</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      title="Delete Conversation"
                      onClick={(e) => handleDelete(e, sess.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

export default ChatSidebar;
