import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Headphones,
  MessageCircle,
  Send,
  Ticket,
  X,
} from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getSupportBotReply,
  SUPPORT_TELEGRAM_URL,
  SUPPORT_TELEGRAM_USERNAME,
  TICKET_CATEGORIES,
  TICKET_LIMITS,
  validateTicketInput,
} from '../utils/supportTicket';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  suggestTicket?: boolean;
  suggestTelegram?: boolean;
  ticketCode?: string;
}

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    sender: 'bot',
    text: 'Hello! I am the ElectroCalc BD Support Assistant. Say hi, ask a quick question, or report any calculation mistake or bug by submitting an Issue Ticket.',
    suggestTicket: true,
    suggestTelegram: true,
  },
];

export function SupportChatWidget() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'ticket'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Ticket Form State
  const [category, setCategory] = useState<string>(TICKET_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [socialLink, setSocialLink] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSubmittedCode, setLastSubmittedCode] = useState<string | null>(null);

  useEffect(() => {
    if (open && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleSendChat = (rawText?: string) => {
    const text = (rawText ?? chatInput).trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
    };
    const reply = getSupportBotReply(text);
    const botMsg: ChatMessage = {
      id: `b-${Date.now() + 1}`,
      sender: 'bot',
      text: reply.text,
      suggestTicket: reply.suggestTicket,
      suggestTelegram: reply.suggestTelegram,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    if (!rawText) setChatInput('');
  };

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateTicketInput({
      category,
      title,
      description,
      contactEmail,
      contactPhone,
      socialLink,
    });

    if (!validation.valid || !validation.payload) {
      setFormErrors(validation.errors as Record<string, string>);
      return;
    }

    setFormErrors({});
    setSubmitting(true);

    try {
      await addDoc(collection(db, 'support_tickets'), {
        ...validation.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const submittedCode = validation.payload.ticketCode;
      setLastSubmittedCode(submittedCode);

      setMessages((prev) => [
        ...prev,
        {
          id: `tkt-${Date.now()}`,
          sender: 'bot',
          text: `Your issue ticket (${submittedCode}) has been saved. Thank you for helping improve ElectroCalc BD! Mohammad Shoriful Islam will review and fix it soon.`,
          ticketCode: submittedCode,
          suggestTelegram: true,
        },
      ]);

      setTitle('');
      setDescription('');
      setContactEmail('');
      setContactPhone('');
      setSocialLink('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'support_tickets');
      } catch {
        // Surface a user-friendly message without crashing the calculator
        setSubmitError(
          'Could not save the ticket right now. Please check your internet connection and try again, or message @Shorif_331 on Telegram.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Floating Support Chat Trigger (positioned above mobile bottom nav bar) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open support chat and bug report"
          title="Support & Report Issue"
          className="no-print fixed right-3.5 bottom-[74px] md:right-6 md:bottom-6 z-40 h-12 sm:h-13 px-3.5 sm:px-4 rounded-full bg-[#0B1F3A] hover:bg-[#122e54] text-white border border-amber-400/60 shadow-xl flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
        >
          <span className="w-7 h-7 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </span>
          <span className="hidden sm:inline text-xs font-bold tracking-tight">Support</span>
        </button>
      )}

      {/* Support Chat & Ticket Drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Support Chat and Issue Ticket"
          className="no-print fixed inset-x-3 bottom-[72px] sm:inset-x-auto sm:right-6 sm:bottom-6 z-50 sm:w-[390px] max-h-[78vh] sm:max-h-[600px] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="bg-[#0B1F3A] px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                <Headphones className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-white leading-tight truncate">
                  Support &amp; Bug Report
                </h2>
                <p className="text-[11px] text-amber-300 truncate">
                  Report mistakes or submit a ticket
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={SUPPORT_TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                title={`Telegram @${SUPPORT_TELEGRAM_USERNAME}`}
                className="h-8 px-2.5 rounded-lg bg-[#229ED9] hover:bg-[#1b8cc2] text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <Send className="w-3 h-3" />
                <span>TG</span>
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close support chat"
                className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'border-[#0B1F3A] dark:border-amber-400 text-[#0B1F3A] dark:text-amber-400 bg-white dark:bg-slate-900'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Support Chat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('ticket');
                setLastSubmittedCode(null);
              }}
              className={`py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'ticket'
                  ? 'border-[#0B1F3A] dark:border-amber-400 text-[#0B1F3A] dark:text-amber-400 bg-white dark:bg-slate-900'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>Submit Ticket</span>
            </button>
          </div>

          {/* Tab 1: Interactive Bot Chat */}
          {activeTab === 'chat' ? (
            <>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950/40 min-h-[240px]">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-[#0B1F3A] text-white rounded-br-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm shadow-xs'
                      }`}
                    >
                      <p>{msg.text}</p>

                      {msg.ticketCode && (
                        <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-mono-num text-[11px] font-bold">
                          Ticket Token: {msg.ticketCode}
                        </div>
                      )}

                      {(msg.suggestTicket || msg.suggestTelegram) && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {msg.suggestTicket && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('ticket');
                                setLastSubmittedCode(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Ticket className="w-3 h-3" />
                              <span>Submit Issue Ticket</span>
                            </button>
                          )}
                          {msg.suggestTelegram && (
                            <a
                              href={SUPPORT_TELEGRAM_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-[#229ED9]/15 hover:bg-[#229ED9]/25 text-[#1479ab] dark:text-sky-300 text-[11px] font-bold flex items-center gap-1 transition-colors"
                            >
                              <span>@{SUPPORT_TELEGRAM_USERNAME}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Prompts */}
              <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {['Hi', 'Report a bug', 'Telegram contact', 'How to install'].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSendChat(prompt)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Chat Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type hi, hello, or describe an issue..."
                  aria-label="Support chat message"
                  maxLength={300}
                  className="flex-1 h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="w-9 h-9 rounded-xl bg-[#0B1F3A] hover:bg-[#15345f] dark:bg-amber-400 dark:text-slate-950 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            /* Tab 2: Issue Ticket Form */
            <div className="flex-1 overflow-y-auto p-4 bg-white dark:bg-slate-900">
              {lastSubmittedCode ? (
                <div className="py-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      Issue Ticket Submitted
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Your report has been saved for review by Mohammad Shoriful Islam.
                    </p>
                  </div>
                  <div className="inline-block px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-mono-num text-xs font-bold">
                    Ticket Token: {lastSubmittedCode}
                  </div>
                  <div className="pt-2 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setLastSubmittedCode(null)}
                      className="w-full min-h-[40px] rounded-xl bg-[#0B1F3A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      Submit Another Ticket
                    </button>
                    <a
                      href={SUPPORT_TELEGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[40px] rounded-xl bg-[#229ED9]/15 text-[#1479ab] dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Message @{SUPPORT_TELEGRAM_USERNAME} on Telegram</span>
                    </a>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleTicketSubmit} className="space-y-3" noValidate>
                  <div>
                    <label
                      htmlFor="ticket-category"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Calculator / Section *
                    </label>
                    <select
                      id="ticket-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                    >
                      {TICKET_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="ticket-title"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Issue Summary *
                    </label>
                    <input
                      id="ticket-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={TICKET_LIMITS.titleMax}
                      placeholder="e.g. Wrong 3-phase current in Cable Sizing"
                      required
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                    />
                    {formErrors.title && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                        {formErrors.title}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="ticket-desc"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      What is wrong &amp; why? *
                    </label>
                    <textarea
                      id="ticket-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={TICKET_LIMITS.descriptionMax}
                      placeholder="Describe the inputs you entered, the result shown, and what the expected value or behavior should be..."
                      required
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400 resize-y"
                    />
                    {formErrors.description && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                        {formErrors.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="ticket-email"
                        className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Email (optional)
                      </label>
                      <input
                        id="ticket-email"
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        maxLength={TICKET_LIMITS.contactEmailMax}
                        placeholder="you@example.com"
                        className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                      />
                      {formErrors.contactEmail && (
                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                          {formErrors.contactEmail}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="ticket-phone"
                        className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Phone / WhatsApp (optional)
                      </label>
                      <input
                        id="ticket-phone"
                        type="tel"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        maxLength={TICKET_LIMITS.contactPhoneMax}
                        placeholder="01XXXXXXXXX"
                        className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                      />
                      {formErrors.contactPhone && (
                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                          {formErrors.contactPhone}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="ticket-social"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Social / Reference Link (optional)
                    </label>
                    <input
                      id="ticket-social"
                      type="url"
                      value={socialLink}
                      onChange={(e) => setSocialLink(e.target.value)}
                      maxLength={TICKET_LIMITS.socialLinkMax}
                      placeholder="https://t.me/username or screenshot URL"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                    />
                    {formErrors.socialLink && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                        {formErrors.socialLink}
                      </p>
                    )}
                  </div>

                  {submitError && (
                    <p className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] text-red-700 dark:text-red-300">
                      {submitError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[42px] rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>{submitting ? 'Saving Ticket...' : 'Submit Issue Ticket'}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
