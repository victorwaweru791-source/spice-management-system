import React, { useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Globe,
  ExternalLink,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Headset,
  ShoppingCart,
  Store,
  Check,
} from 'lucide-react';
import { api } from '../api/client';
import { Spice, SpicePack, UnitType } from '../types';

interface ProductCard {
  id: number;
  sku: string;
  name: string;
  category: string;
  shortDesc: string;
  priceLabel: string;
  fromPriceKes: number;
  defaultPackId: number | null;
  defaultPackLabel: string;
  availableGrams: number;
  inStock: boolean;
}

interface StructuredReply {
  online?: boolean;
  language?: 'en' | 'sw';
  chatOnly?: boolean;
  intent?: string;
  title?: string;
  summary?: string;
  ingredients?: string[];
  steps?: string[];
  pairWith?: string[];
  products?: ProductCard[];
  quickActions?: string[];
  sources?: { name: string; url: string }[];
}

function renderInlineMarkdown(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-semibold text-stone-900">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx} className="px-1 py-0.5 rounded bg-stone-100 text-stone-800 text-[11px] font-mono">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx} className="italic text-stone-700">{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderChatText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-stone-700 leading-relaxed text-[12.5px]">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-0.5" />;
        return <p key={i}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

interface RecordedMessage {
  id: number;
  conversation_id: number;
  sender_type: 'customer' | 'bot' | 'admin';
  sender_name: string;
  content: string;
  structured: StructuredReply | null;
  admin_comment: string;
  edited_by_admin: number;
  created_at: string;
}

export function FloatingAssistantWidget({
  onSelectSpiceInShop,
  onAddToCart,
  onOpenCart,
}: {
  onSelectSpiceInShop?: (spiceName: string) => void;
  onAddToCart?: (spice: Spice, quantity: number, unit: UnitType, pack?: SpicePack) => void;
  onOpenCart?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [showPromptBubble, setShowPromptBubble] = useState(true);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<RecordedMessage[]>([]);
  const [spices, setSpices] = useState<Spice[]>([]);
  const [selectedSpice, setSelectedSpice] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [addedProductId, setAddedProductId] = useState<number | null>(null);
  const [langMode, setLangMode] = useState<'auto' | 'en' | 'sw'>('auto');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const lastBotLanguage = [...messages].reverse().find((m) => m.sender_type === 'bot')?.structured?.language;
  const activeSw = langMode === 'sw' || (langMode === 'auto' && lastBotLanguage === 'sw');

  function handleQuickAddToCart(card: ProductCard) {
    if (!onAddToCart) return;
    const match = spices.find((s) => s.id === card.id);
    if (!match) return;
    const pack =
      match.packs?.find((p) => p.id === card.defaultPackId) ||
      match.packs?.find((p) => p.is_default === 1) ||
      match.packs?.[0];
    onAddToCart(match, 1, pack ? 'g' : match.default_unit, pack);
    setAddedProductId(card.id);
    setTimeout(() => setAddedProductId(null), 1600);
  }

  async function loadHistory() {
    setInitialLoading(true);
    try {
      const [convRes, spRes] = await Promise.all([
        api<{ conversation: { id: number }; messages: RecordedMessage[] }>('/assistant/my-conversation'),
        api<{ spices: Spice[] }>('/inventory/spices'),
      ]);
      setConversationId(convRes.conversation.id);
      setMessages(convRes.messages);
      setSpices(spRes.spices);
    } catch {
      // ignore load error
    } finally {
      setInitialLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      loadHistory();
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  async function handleNewChat() {
    setLoading(true);
    try {
      const res = await api<{ conversation: { id: number }; messages: RecordedMessage[] }>(
        '/assistant/new-conversation',
        { method: 'POST', body: { language: langMode === 'auto' ? undefined : langMode } }
      );
      setConversationId(res.conversation.id);
      setMessages(res.messages);
    } finally {
      setLoading(false);
    }
  }

  async function handleHandoff() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await api<{
        conversation_id: number;
        customerMessage: RecordedMessage;
        botMessage: RecordedMessage;
      }>('/assistant/handoff', {
        method: 'POST',
        body: {
          conversation_id: conversationId,
          language: langMode === 'auto' ? undefined : langMode,
        },
      });
      setConversationId(res.conversation_id);
      setMessages((prev) => [...prev, res.customerMessage, res.botMessage]);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  async function sendQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const tempId = Date.now();
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        conversation_id: conversationId || 0,
        sender_type: 'customer',
        sender_name: 'You',
        content: trimmed,
        structured: null,
        admin_comment: '',
        edited_by_admin: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    setInput('');
    setLoading(true);

    try {
      const res = await api<{
        conversation_id: number;
        customerMessage: RecordedMessage;
        botMessage: RecordedMessage;
      }>('/assistant/ask', {
        method: 'POST',
        body: {
          conversation_id: conversationId,
          spice_name: selectedSpice || undefined,
          question: trimmed,
          language: langMode === 'auto' ? undefined : langMode,
        },
      });
      setConversationId(res.conversation_id);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.customerMessage,
        res.botMessage,
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          conversation_id: conversationId || 0,
          sender_type: 'bot',
          sender_name: 'Sun Organics Assistant',
          content: err.message || 'Sorry, could not process your request right now.',
          structured: null,
          admin_comment: '',
          edited_by_admin: 0,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendQuestion(input);
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5 no-print">
      {/* Open Chat Window on Right Side */}
      {open ? (
        <div className="w-[calc(100vw-2rem)] sm:w-[410px] h-[560px] max-h-[82vh] bg-white rounded-2xl shadow-2xl border border-stone-200 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-[#1F1916] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-saffron-500 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-xs font-bold leading-tight">Sun Organics AI</div>
                <div className="text-[10px] text-emerald-300 inline-flex items-center gap-1">
                  <Globe className="w-3 h-3" /> English &amp; Kiswahili Guide
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <select
                value={langMode}
                onChange={(e) => setLangMode(e.target.value as 'auto' | 'en' | 'sw')}
                aria-label="Assistant language"
                className="px-1.5 py-1 rounded-lg bg-stone-800 text-[10px] font-semibold text-stone-200 border border-stone-700 focus:outline-none"
              >
                <option value="auto">Auto</option>
                <option value="en">EN</option>
                <option value="sw">SW</option>
              </select>
              <button
                type="button"
                onClick={handleHandoff}
                disabled={loading}
                title="Request Human Support"
                className="px-2 py-1 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-[10px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Headset className="w-3 h-3" /> Human
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                title="Start New Conversation"
                className="px-2 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-[10px] font-semibold text-stone-200 inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> New
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Optional Spice Topic Selector */}
          <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex items-center gap-2 text-xs">
            <span className="text-[11px] font-semibold text-stone-500 shrink-0">Spice:</span>
            <select
              value={selectedSpice}
              onChange={(e) => setSelectedSpice(e.target.value)}
              className="flex-1 px-2 py-1 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none"
            >
              <option value="">Any Spice (Auto-detect from message)</option>
              {spices.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Recorded Conversation Feed */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAF7F2]">
            {initialLoading ? (
              <div className="py-10 text-center text-xs text-stone-500">
                Loading your conversation...
              </div>
            ) : (
              messages.map((m) => {
                if (m.sender_type === 'customer') {
                  return (
                    <div key={m.id} className="flex flex-col items-end gap-1">
                      <div className="max-w-[85%] px-3.5 py-2 rounded-2xl rounded-br-xs bg-saffron-500 text-white text-xs shadow-2xs">
                        {m.content}
                      </div>
                      {m.admin_comment && (
                        <div className="text-[10px] bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-lg max-w-[85%]">
                          <strong>Admin comment:</strong> {m.admin_comment}
                        </div>
                      )}
                    </div>
                  );
                }

                if (m.sender_type === 'admin') {
                  return (
                    <div key={m.id} className="flex flex-col items-start gap-1">
                      <div className="max-w-[90%] bg-emerald-50 border border-emerald-300 rounded-2xl rounded-bl-xs p-3 text-xs text-emerald-950 shadow-2xs">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 mb-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {m.sender_name}
                        </div>
                        <p className="leading-relaxed">{m.content}</p>
                      </div>
                    </div>
                  );
                }

                // Bot message (with optional structured recipe + admin edits/comments)
                return (
                  <div key={m.id} className="flex flex-col items-start gap-1">
                    {m.structured ? (
                      <div className="w-full bg-white border border-stone-200 rounded-2xl rounded-bl-xs p-3.5 space-y-2 text-xs shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-stone-900 text-sm">{m.structured.title}</div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {m.structured.intent || (m.structured.online ? 'Online' : 'Guide')}
                          </span>
                        </div>

                        {renderChatText(m.structured.summary || m.content)}

                        {!m.structured.chatOnly && m.structured.ingredients && m.structured.ingredients.length > 0 && (
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                              {activeSw ? 'Viungo Vinavyohitajika' : 'Ingredients to Mix'}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {m.structured.ingredients.map((ing, i) => (
                                <span key={i} className="px-2 py-0.5 rounded bg-stone-100 text-stone-800 text-[11px]">
                                  {ing}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {m.structured.steps && m.structured.steps.length > 0 && (
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                              {activeSw ? 'Hatua kwa Hatua' : 'Steps'}
                            </div>
                            <ol className="list-decimal list-inside space-y-1 text-stone-700 leading-relaxed">
                              {m.structured.steps.map((st, i) => (
                                <li key={i}>{st}</li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {m.structured.pairWith && m.structured.pairWith.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10px]">
                            <span className="text-stone-500">Mix with:</span>
                            {m.structured.pairWith.map((p) => (
                              <span key={p} className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                                {p}
                              </span>
                            ))}
                          </div>
                        )}

                        {m.structured.products && m.structured.products.length > 0 && (
                          <div className="pt-1.5 border-t border-stone-100 space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                              Sun Organics Catalogue Matches
                            </div>
                            <div className="space-y-1.5">
                              {m.structured.products.map((prod) => (
                                <div
                                  key={prod.id}
                                  className="p-2 rounded-xl border border-stone-200 bg-[#FAF7F2] flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-stone-900 text-xs">{prod.name}</span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${
                                          prod.inStock
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-red-100 text-red-700'
                                        }`}
                                      >
                                        {prod.inStock ? 'In Stock' : 'Out of Stock'}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-saffron-700 font-semibold mt-0.5">
                                      {prod.priceLabel}
                                    </div>
                                    <div className="text-[10px] text-stone-500 truncate">{prod.shortDesc}</div>
                                  </div>
                                  <div className="flex flex-col gap-1 shrink-0">
                                    {onAddToCart && (
                                      <button
                                        type="button"
                                        disabled={!prod.inStock}
                                        onClick={() => handleQuickAddToCart(prod)}
                                        className="px-2 py-1 rounded-lg bg-saffron-500 hover:bg-saffron-600 disabled:opacity-40 text-white text-[10px] font-bold inline-flex items-center gap-1"
                                      >
                                        {addedProductId === prod.id ? (
                                          <>
                                            <Check className="w-3 h-3" /> Added
                                          </>
                                        ) : (
                                          <>
                                            <ShoppingCart className="w-3 h-3" /> Add
                                          </>
                                        )}
                                      </button>
                                    )}
                                    {onSelectSpiceInShop && (
                                      <button
                                        type="button"
                                        onClick={() => onSelectSpiceInShop(prod.name)}
                                        className="px-2 py-0.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-[10px] font-semibold inline-flex items-center gap-1"
                                      >
                                        <Store className="w-2.5 h-2.5" /> View
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                            {onOpenCart && addedProductId !== null && (
                              <button
                                type="button"
                                onClick={onOpenCart}
                                className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                              >
                                Proceed to Cart &amp; Checkout →
                              </button>
                            )}
                          </div>
                        )}

                        {m.structured.quickActions && m.structured.quickActions.length > 0 && (
                          <div className="pt-1.5 border-t border-stone-100 flex flex-wrap gap-1.5">
                            {m.structured.quickActions.map((act) => (
                              <button
                                key={act}
                                type="button"
                                disabled={loading}
                                onClick={() => sendQuestion(act)}
                                className="px-2.5 py-1 rounded-full bg-saffron-50 hover:bg-saffron-100 border border-saffron-200 text-saffron-800 text-[10px] font-semibold transition"
                              >
                                {act}
                              </button>
                            ))}
                          </div>
                        )}

                        {m.structured.sources && m.structured.sources.length > 0 && (
                          <div className="pt-1 border-t border-stone-100 flex flex-wrap gap-2 text-[10px]">
                            {m.structured.sources.map((src, i) => (
                              <a
                                key={i}
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-saffron-700 hover:underline"
                              >
                                {src.name} <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="max-w-[90%] bg-white border border-stone-200 rounded-2xl rounded-bl-xs p-3 text-xs text-stone-700 shadow-2xs">
                        {m.content}
                      </div>
                    )}

                    {(m.edited_by_admin === 1 || m.admin_comment) && (
                      <div className="text-[10px] bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1 rounded-lg max-w-[90%]">
                        {m.edited_by_admin === 1 && <span className="font-semibold mr-1">[Edited by Admin]</span>}
                        {m.admin_comment && (
                          <span>
                            <strong>Admin Comment:</strong> {m.admin_comment}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-stone-500 px-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-saffron-600" />
                Searching online recipes &amp; recording reply...
              </div>
            )}
          </div>

          {/* Quick Prompt Bar */}
          <div className="px-3 py-1.5 bg-stone-50 border-t border-stone-200 flex gap-1.5 overflow-x-auto">
            {(activeSw
              ? [
                  'Mnauza viungo gani?',
                  'Nataka kupika kuku, nipendekezee viungo',
                  'Manjano ina faida gani mwilini?',
                  'Nataka kupika pilau, nahitaji nini?',
                  'Mnapeleka Nairobi?',
                  'Ongea na mhudumu',
                  'Speak English',
                ]
              : [
                  'What spices do you sell?',
                  'I want to cook chicken. Which spices do you recommend?',
                  'What is turmeric used for?',
                  'I want to make pilau. What do I need?',
                  'Difference between paprika and cayenne pepper?',
                  'Do you deliver to Nairobi?',
                  'Ongea Kiswahili',
                ]
            ).map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => sendQuestion(q)}
                className="px-2 py-1 rounded-full bg-white border border-stone-200 hover:border-saffron-500 text-[10px] font-medium text-stone-700 whitespace-nowrap"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-2.5 bg-white border-t border-stone-200 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                activeSw
                  ? 'Uliza chochote kwa Kiswahili au English...'
                  : 'Ask anything in English or Kiswahili...'
              }
              className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-saffron-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3.5 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        /* Floating Message of Assistance on Right Side */
        <div className="flex items-end gap-2.5">
          {showPromptBubble && (
            <div className="bg-white border border-stone-200 shadow-lg rounded-2xl rounded-br-xs px-3.5 py-2.5 max-w-[240px] text-xs text-stone-800 flex items-start gap-2">
              <div
                onClick={() => {
                  setOpen(true);
                  setShowPromptBubble(false);
                }}
                className="cursor-pointer"
              >
                <div className="font-bold text-saffron-700">Sun Organics Spice Guide</div>
                <div className="text-[11px] text-stone-600 mt-0.5">
                  Need recipe ideas, spice picks, or order help? Chat with me!
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPromptBubble(false)}
                className="text-stone-400 hover:text-stone-700 shrink-0"
                aria-label="Dismiss help message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setShowPromptBubble(false);
            }}
            className="px-4 py-3.5 rounded-full bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-xs shadow-xl inline-flex items-center gap-2 transition hover:scale-105"
          >
            <MessageCircle className="w-5 h-5" />
            <span>Assistant</span>
          </button>
        </div>
      )}
    </div>
  );
}
