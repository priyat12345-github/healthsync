import React, { useState, useEffect } from 'react';
import { PanelLeftOpen, ShieldCheck, HeartPulse, RefreshCw } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import ChatSidebar from '../components/ChatSidebar';
import ChatWindow from '../components/ChatWindow';
import ChatInput from '../components/ChatInput';
import Alert from '../components/Alert';
import { chatAPI } from '../services/api';

export const Chat = () => {
  const [sessions, setSessions] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const starterPrompts = [
    "What is a fever and when is it considered high?",
    "What are common symptoms of dehydration?",
    "How can I manage mild muscle soreness safely at home?",
    "What general habits support a healthy cardiovascular system?"
  ];

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const data = await chatAPI.getHistory();
      setSessions(data || []);
      // If we don't have an active session, we don't force select so the user sees the fresh consultation screen
    } catch (err) {
      console.error("Failed to load chat history:", err);
    }
  };

  const handleSelectSession = async (sessionId) => {
    setError('');
    setCurrentSessionId(sessionId);
    setLoading(true);
    try {
      const msgs = await chatAPI.getSessionMessages(sessionId);
      setMessages(msgs || []);
    } catch (err) {
      console.error("Failed to load session messages:", err);
      const detail = err.response?.data?.detail || "Could not retrieve conversation messages.";
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  const handleNewChat = () => {
    setError('');
    setCurrentSessionId(null);
    setMessages([]);
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await chatAPI.deleteSession(sessionId);
      if (currentSessionId === sessionId) {
        handleNewChat();
      }
      await fetchSessions();
    } catch (err) {
      console.error("Failed to delete chat:", err);
      const detail = err.response?.data?.detail || "Failed to delete conversation.";
      setError(detail);
    }
  };

  const handleSendMessage = async (messageText) => {
    if (!messageText || loading) return;
    setError('');

    // Optimistic user message bubble
    const tempId = `temp-${Date.now()}`;
    const optimisticMessage = {
      id: tempId,
      session_id: currentSessionId || 'pending',
      user_id: 'me',
      role: 'user',
      message: messageText,
      created_at: new Date().toISOString()
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setLoading(true);

    try {
      const response = await chatAPI.sendMessage(messageText, currentSessionId);
      
      // Update session if it was newly created
      if (!currentSessionId && response.session_id) {
        setCurrentSessionId(response.session_id);
      }

      // Replace optimistic message and append real AI response
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        response.user_message || optimisticMessage,
        response.ai_message || {
          id: `ai-${Date.now()}`,
          session_id: response.session_id,
          role: 'assistant',
          message: response.response,
          is_emergency: response.is_emergency,
          created_at: new Date().toISOString()
        }
      ]);

      // Refresh sidebar list to display new session or updated title
      await fetchSessions();
    } catch (err) {
      console.error("Error sending message to HealthSync AI:", err);
      // Remove optimistic message on error so state stays clean
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      
      const detail = err.response?.data?.detail || "HealthSync AI is currently unavailable. Please try again in a few moments.";
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout
      title="AI Health Assistant"
      subtitle="Ask HealthSync about general health and wellness."
    >
      <div className="flex flex-col h-[calc(100vh-14rem)] min-h-[580px] max-h-[820px]">
        {/* Error Alert Display */}
        {error && (
          <div className="mb-3">
            <Alert
              type="error"
              title="HealthSync Notice"
              message={error}
              onClose={() => setError('')}
            />
          </div>
        )}

        {/* Chat Container Card */}
        <div className="flex-1 flex bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden relative">
          {/* Mobile Sidebar Toggle Button */}
          <div className="absolute top-2.5 right-3 z-10 lg:hidden">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-50 flex items-center gap-1.5 text-xs font-medium"
            >
              <PanelLeftOpen className="w-4 h-4 text-emerald-600" />
              <span>History</span>
            </button>
          </div>

          {/* Conversations Sidebar */}
          <ChatSidebar
            sessions={sessions}
            currentSessionId={currentSessionId}
            onSelectSession={handleSelectSession}
            onNewChat={handleNewChat}
            onDeleteSession={handleDeleteSession}
            isOpen={mobileSidebarOpen}
            onClose={() => setMobileSidebarOpen(false)}
          />

          {/* Chat Window & Input Area */}
          <div className="flex-1 flex flex-col min-w-0 border-l border-slate-100">
            <ChatWindow
              messages={messages}
              loading={loading}
              onSelectPrompt={handleSendMessage}
              starterPrompts={starterPrompts}
            />

            <ChatInput
              onSendMessage={handleSendMessage}
              disabled={loading}
              placeholder="Ask about general symptoms, body temperature, or wellness..."
            />
          </div>
        </div>

        {/* Permanent Educational Disclaimer */}
        <div className="mt-2.5 px-3 py-1.5 text-center text-[11px] text-slate-400 bg-slate-100/60 rounded-xl flex items-center justify-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
          <span>
            <strong>Academic Prototype Notice:</strong> HealthSync AI provides educational health information and does not replace professional medical advice. For emergencies, contact local emergency services immediately.
          </span>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Chat;
