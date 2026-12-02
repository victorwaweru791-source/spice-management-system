import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  Pencil,
  Trash2,
  Send,
  Check,
  X,
  ShieldCheck,
  User,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';

interface ConversationSummary {
  id: number;
  user_id: number;
  title: string;
  status: 'Open' | 'Needs Human' | 'Resolved';
  handoff_reason?: string;
  customer_name: string;
  customer_email: string;
  customer_role: string;
  message_count: number;
  last_message: string;
  updated_at: string;
}

function statusBadgeClass(status: ConversationSummary['status']) {
  if (status === 'Needs Human') {
    return 'bg-amber-100 text-amber-800 border-amber-300';
  }
  if (status === 'Resolved') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  return 'bg-stone-100 text-stone-600 border-stone-200';
}

interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_type: 'customer' | 'bot' | 'admin';
  sender_name: string;
  content: string;
  admin_comment: string;
  edited_by_admin: number;
  created_at: string;
}

export function ChatModerationPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeConvo, setActiveConvo] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit message state
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editComment, setEditComment] = useState('');

  // Admin direct reply state
  const [replyText, setReplyText] = useState('');

  async function loadConversations(keepSelected = true) {
    setLoading(true);
    try {
      const res = await api<{ conversations: ConversationSummary[] }>('/assistant/conversations');
      setConversations(res.conversations);
      const targetId =
        keepSelected && selectedId && res.conversations.some((c) => c.id === selectedId)
          ? selectedId
          : res.conversations[0]?.id || null;
      setSelectedId(targetId);
      if (targetId) {
        await loadThread(targetId);
      } else {
        setActiveConvo(null);
        setMessages([]);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadThread(convoId: number) {
    const res = await api<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
      `/assistant/conversations/${convoId}`
    );
    setActiveConvo(res.conversation);
    setMessages(res.messages);
  }

  useEffect(() => {
    loadConversations(false);
  }, []);

  function startEdit(m: ChatMessage) {
    setEditingMsgId(m.id);
    setEditContent(m.content);
    setEditComment(m.admin_comment || '');
  }

  async function saveEdit(msgId: number) {
    await api(`/assistant/messages/${msgId}`, {
      method: 'PATCH',
      body: { content: editContent, admin_comment: editComment },
    });
    setEditingMsgId(null);
    if (selectedId) await loadThread(selectedId);
    await loadConversations(true);
  }

  async function deleteMessage(msgId: number) {
    await api(`/assistant/messages/${msgId}`, { method: 'DELETE' });
    if (selectedId) await loadThread(selectedId);
    await loadConversations(true);
  }

  async function deleteConversation(convoId: number) {
    await api(`/assistant/conversations/${convoId}`, { method: 'DELETE' });
    setSelectedId(null);
    await loadConversations(false);
  }

  async function updateStatus(convoId: number, status: 'Open' | 'Needs Human' | 'Resolved') {
    await api(`/assistant/conversations/${convoId}/status`, {
      method: 'PATCH',
      body: { status },
    });
    await loadThread(convoId);
    await loadConversations(true);
  }

  async function sendAdminReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    await api(`/assistant/conversations/${selectedId}/reply`, {
      method: 'POST',
      body: { content: replyText },
    });
    setReplyText('');
    await loadThread(selectedId);
    await loadConversations(true);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Recorded Customer Conversations */}
      <div className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col max-h-[78vh]">
        <div className="p-4 border-b border-stone-200 bg-[#FAF7F2]">
          <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-saffron-600" />
            Recorded Customer Chats ({conversations.length})
          </h2>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Inspect, edit, comment on, or delete irrelevant messages
          </p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
          {loading && conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500">Loading conversations...</div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500">No recorded conversations yet.</div>
          ) : (
            conversations.map((c) => {
              const active = c.id === selectedId;
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setSelectedId(c.id);
                    loadThread(c.id);
                  }}
                  className={`p-3.5 cursor-pointer transition flex items-start justify-between gap-2 ${
                    active ? 'bg-saffron-50/70 border-l-4 border-l-saffron-500' : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-stone-900 truncate">{c.customer_name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-medium">
                        {c.customer_role}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(
                          c.status
                        )}`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">{c.customer_email}</div>
                    <div className="text-[11px] text-stone-600 truncate mt-1">
                      {c.last_message || 'Empty thread'}
                    </div>
                    <div className="text-[10px] text-stone-400 mt-1">
                      {c.message_count} messages · {c.updated_at}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteConversation(c.id);
                    }}
                    title="Delete entire irrelevant conversation"
                    className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Message Moderation Thread */}
      <div className="lg:col-span-8 bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col max-h-[78vh]">
        {activeConvo ? (
          <>
            <div className="p-4 border-b border-stone-200 bg-[#FAF7F2] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-stone-900">
                    {activeConvo.customer_name} — {activeConvo.title}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(
                      activeConvo.status
                    )}`}
                  >
                    {activeConvo.status}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  {activeConvo.customer_email} · Conversation #{activeConvo.id}
                  {activeConvo.handoff_reason ? ` · Reason: ${activeConvo.handoff_reason}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeConvo.status !== 'Resolved' ? (
                  <button
                    type="button"
                    onClick={() => updateStatus(activeConvo.id, 'Resolved')}
                    className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" /> Mark Resolved
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => updateStatus(activeConvo.id, 'Open')}
                    className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Reopen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteConversation(activeConvo.id)}
                  className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Conversation
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF7F2]/60">
              {messages.map((m) => {
                const isEditing = editingMsgId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                      m.sender_type === 'customer'
                        ? 'bg-white border-stone-200'
                        : m.sender_type === 'admin'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-stone-50 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-stone-800">
                        {m.sender_type === 'customer' ? (
                          <User className="w-3.5 h-3.5 text-saffron-600" />
                        ) : m.sender_type === 'admin' ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        )}
                        <span>{m.sender_name}</span>
                        <span className="text-[10px] font-normal text-stone-400">
                          · {m.created_at}
                        </span>
                        {m.edited_by_admin === 1 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                            Edited by Admin
                          </span>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(m)}
                            className="px-2 py-1 rounded-lg border border-stone-200 bg-white hover:border-saffron-500 text-stone-700 text-[11px] inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" /> Edit / Comment
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMessage(m.id)}
                            className="px-2 py-1 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-[11px] inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                            Edit Message Content
                          </label>
                          <textarea
                            rows={3}
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                            Admin Comment / Moderation Note (visible to customer)
                          </label>
                          <input
                            type="text"
                            value={editComment}
                            onChange={(e) => setEditComment(e.target.value)}
                            placeholder="Optional admin note or correction..."
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-700 inline-flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" /> Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEdit(m.id)}
                            className="px-3 py-1.5 rounded-lg bg-saffron-500 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-stone-800 leading-relaxed whitespace-pre-wrap">{m.content}</p>
                        {m.admin_comment && (
                          <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                            <strong>Admin Comment:</strong> {m.admin_comment}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Admin Direct Reply Box */}
            <form onSubmit={sendAdminReply} className="p-3.5 border-t border-stone-200 bg-white flex gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write an Admin reply or comment directly to this customer..."
                className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-saffron-500"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                className="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Send Reply
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-12 text-xs text-stone-400">
            Select a recorded conversation on the left to view, edit, comment, or delete messages.
          </div>
        )}
      </div>
    </div>
  );
}
