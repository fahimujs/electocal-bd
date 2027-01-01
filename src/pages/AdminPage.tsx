import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Save,
  Search,
  Ticket,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { isSafeExternalUrl, TICKET_LIMITS, TicketStatus } from '../utils/supportTicket';

interface AdminTicketRecord {
  id: string;
  ticketCode: string;
  category: string;
  title: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  socialLink: string;
  status: TicketStatus;
  adminNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

interface AdminPageProps {
  onBackToSite: () => void;
}

type AuthMode = 'loading' | 'claim' | 'login';

function formatTimestamp(ts: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

export function AdminPage({ onBackToSite }: AdminPageProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  const [authSource, setAuthSource] = useState<'env' | 'claimed' | 'unclaimed'>('unclaimed');
  // Session Bearer token held strictly in React memory (never localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  // Password form state
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Tickets state
  const [tickets, setTickets] = useState<AdminTicketRecord[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Per-ticket UI state
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: { mode?: 'claim' | 'login'; source?: 'env' | 'claimed' | 'unclaimed' }) => {
        if (!active) return;
        setAuthMode(data.mode === 'claim' ? 'claim' : 'login');
        if (data.source) setAuthSource(data.source);
      })
      .catch(() => {
        if (!active) return;
        setAuthMode('login');
        setAuthError('Could not reach the admin authentication server. Please reload.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to Firestore support_tickets ONLY after server-verified Bearer token is issued
  useEffect(() => {
    if (!sessionToken) {
      setTickets([]);
      return;
    }

    setTicketsLoading(true);
    setTicketsError(null);

    const ticketsQuery = query(
      collection(db, 'support_tickets'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      ticketsQuery,
      (snapshot) => {
        const list: AdminTicketRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            ticketCode: typeof data.ticketCode === 'string' ? data.ticketCode : docSnap.id,
            category: typeof data.category === 'string' ? data.category : 'General',
            title: typeof data.title === 'string' ? data.title : 'Untitled issue',
            description: typeof data.description === 'string' ? data.description : '',
            contactEmail: typeof data.contactEmail === 'string' ? data.contactEmail : '',
            contactPhone: typeof data.contactPhone === 'string' ? data.contactPhone : '',
            socialLink: typeof data.socialLink === 'string' ? data.socialLink : '',
            status:
              data.status === 'in_progress' || data.status === 'resolved'
                ? data.status
                : 'open',
            adminNote: typeof data.adminNote === 'string' ? data.adminNote : '',
            createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
            updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
          };
        });
        setTickets(list);
        setNoteDrafts((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (next[item.id] === undefined) {
              next[item.id] = item.adminNote;
            }
          }
          return next;
        });
        setTicketsLoading(false);
      },
      (error) => {
        setTicketsLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, 'support_tickets');
        } catch {
          setTicketsError('Unable to load support tickets from Firebase Firestore right now.');
        }
      }
    );

    return () => unsubscribe();
  }, [sessionToken]);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (password.trim().length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        if (res.status === 409) {
          setAuthMode('login');
        }
        setAuthError(data.error || 'Could not set admin password.');
        return;
      }
      setSessionToken(data.token);
      setAuthMode('login');
      setAuthSource('claimed');
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('Network error while saving admin password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!password.trim()) {
      setAuthError('Please enter the admin password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        if (res.status === 409) {
          setAuthMode('claim');
        }
        setAuthError(data.error || 'Incorrect password.');
        return;
      }
      setSessionToken(data.token);
      setPassword('');
    } catch {
      setAuthError('Network error while verifying password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    const tokenToRevoke = sessionToken;
    setSessionToken(null);
    setTickets([]);
    setPassword('');
    setConfirmPassword('');
    setAuthError(null);
    if (tokenToRevoke) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      }).catch(() => {});
    }
  };

  const handleUpdateTicket = async (
    ticket: AdminTicketRecord,
    nextStatus: TicketStatus,
    nextNote?: string
  ) => {
    setBusyTicketId(ticket.id);
    setFeedbackBanner(null);
    const sanitizedNote = (nextNote ?? noteDrafts[ticket.id] ?? ticket.adminNote)
      .trim()
      .slice(0, TICKET_LIMITS.adminNoteMax);

    try {
      await updateDoc(doc(db, 'support_tickets', ticket.id), {
        status: nextStatus,
        adminNote: sanitizedNote,
        updatedAt: serverTimestamp(),
      });
      setFeedbackBanner(`Ticket ${ticket.ticketCode} updated to ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticket.id}`);
      } catch {
        setTicketsError('Failed to update ticket. Please try again.');
      }
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleDeleteTicket = async (ticket: AdminTicketRecord) => {
    setBusyTicketId(ticket.id);
    setFeedbackBanner(null);
    try {
      await deleteDoc(doc(db, 'support_tickets', ticket.id));
      setConfirmDeleteId(null);
      setFeedbackBanner(`Ticket ${ticket.ticketCode} deleted.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `support_tickets/${ticket.id}`);
      } catch {
        setTicketsError('Failed to delete ticket. Please try again.');
      }
    } finally {
      setBusyTicketId(null);
    }
  };

  const stats = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'open').length;
    const inProgress = tickets.filter((t) => t.status === 'in_progress').length;
    const resolved = tickets.filter((t) => t.status === 'resolved').length;
    return { total: tickets.length, open, inProgress, resolved };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ticketCode.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.contactEmail.toLowerCase().includes(q) ||
        t.contactPhone.toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  if (authMode === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <RefreshCw className="w-4 h-4 animate-spin text-amber-500" />
          <span>Loading admin portal...</span>
        </div>
      </div>
    );
  }

  // Password-Only Gate (First-Run Claim or Standard Password Unlock)
  if (!sessionToken) {
    const isClaim = authMode === 'claim';
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
        <header className="h-14 bg-[#0B1F3A] text-white border-b border-white/10 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-base">
            <Zap className="w-5 h-5 text-amber-400" />
            <span>ElectroCalc BD</span>
            <span className="text-xs font-semibold text-amber-300 px-2 py-0.5 rounded-md bg-white/10">
              Admin
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToSite}
            className="text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Site</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="bg-[#0B1F3A] px-6 py-5 text-white">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  {isClaim ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </span>
                <div>
                  <h1 className="text-base font-extrabold leading-tight">
                    {isClaim ? 'Set Admin Password' : 'Admin Access'}
                  </h1>
                  <p className="text-xs text-slate-300">
                    {isClaim
                      ? 'Choose a password to lock /admin'
                      : 'Enter password to view support tickets'}
                  </p>
                </div>
              </div>
            </div>

            <form
              onSubmit={isClaim ? handleClaimSubmit : handleLoginSubmit}
              className="p-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isClaim ? 'New Admin Password' : 'Admin Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isClaim ? 'new-password' : 'current-password'}
                    placeholder="Enter password"
                    autoFocus
                    required
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isClaim && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    required
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                  />
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full min-h-[44px] rounded-xl bg-[#0B1F3A] hover:bg-[#14315a] text-white text-sm font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : isClaim
                  ? 'Save Password & Open Admin'
                  : 'Unlock Admin'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // Unlocked Admin Ticket Management Console (Live Firebase Firestore)
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 h-15 bg-[#0B1F3A] text-white border-b border-white/10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Zap className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold leading-tight truncate">
                ElectroCalc BD Admin
              </h1>
              <p className="text-[11px] text-amber-300 truncate">
                Firebase Support Tickets Dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToSite}
              className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Site</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[36px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {authSource === 'claimed' && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
            Tip: To keep this admin password permanently across server restarts and deployments, set{' '}
            <strong>ADMIN_PASSCODE</strong> in Settings -&gt; Secrets.
          </div>
        )}

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Tickets</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
              {stats.total}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 p-4">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Open</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-amber-600 dark:text-amber-300">
              {stats.open}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-900/60 p-4">
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">In Progress</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-sky-600 dark:text-sky-300">
              {stats.inProgress}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 p-4">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Fixed / Resolved
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-300">
              {stats.resolved}
            </p>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'open', label: `Open (${stats.open})` },
                { id: 'in_progress', label: `In Progress (${stats.inProgress})` },
                { id: 'resolved', label: `Resolved (${stats.resolved})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search token, issue, email, phone..."
              aria-label="Search tickets"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
            />
          </div>
        </div>

        {feedbackBanner && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span>{feedbackBanner}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {ticketsError && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {ticketsError}
          </div>
        )}

        {/* Ticket List */}
        {ticketsLoading ? (
          <div className="py-12 text-center text-xs font-semibold text-slate-500">
            Loading support tickets from Firebase...
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <Ticket className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              No support tickets yet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              When users report an issue or mistake through the Support Chat widget, it will appear
              here in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredTickets.map((ticket) => {
              const isBusy = busyTicketId === ticket.id;
              const isConfirmingDelete = confirmDeleteId === ticket.id;
              const safeSocial =
                ticket.socialLink && isSafeExternalUrl(ticket.socialLink)
                  ? ticket.socialLink
                  : null;

              const statusStyles: Record<TicketStatus, string> = {
                open: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
                in_progress: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
                resolved:
                  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
              };

              return (
                <article
                  key={ticket.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3.5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#0B1F3A] text-amber-300 font-mono-num text-xs font-bold">
                          {ticket.ticketCode}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold uppercase tracking-wide ${statusStyles[ticket.status]}`}
                        >
                          {ticket.status === 'in_progress'
                            ? 'In Progress'
                            : ticket.status === 'resolved'
                            ? 'Resolved'
                            : 'Open'}
                        </span>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {ticket.category}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] dark:text-white">
                        {ticket.title}
                      </h3>
                    </div>

                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatTimestamp(ticket.createdAt)}</span>
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800">
                    {ticket.description}
                  </p>

                  {(ticket.contactEmail || ticket.contactPhone || safeSocial) && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                      {ticket.contactEmail && (
                        <a
                          href={`mailto:${ticket.contactEmail}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          <Mail className="w-3.5 h-3.5 text-slate-500" />
                          <span>{ticket.contactEmail}</span>
                        </a>
                      )}
                      {ticket.contactPhone && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                          <Phone className="w-3.5 h-3.5 text-slate-500" />
                          <span>{ticket.contactPhone}</span>
                        </span>
                      )}
                      {safeSocial && (
                        <a
                          href={safeSocial}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 hover:underline max-w-full truncate"
                        >
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{safeSocial}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteDrafts[ticket.id] ?? ticket.adminNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                        }
                        maxLength={TICKET_LIMITS.adminNoteMax}
                        placeholder="Add fix / resolution note..."
                        aria-label={`Admin note for ${ticket.ticketCode}`}
                        className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] dark:focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateTicket(ticket, ticket.status)}
                        className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Note</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ticket.status !== 'resolved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateTicket(ticket, 'resolved')}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Fixed</span>
                          </button>
                        )}
                        {ticket.status !== 'in_progress' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateTicket(ticket, 'in_progress')}
                            className="min-h-[36px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            In Progress
                          </button>
                        )}
                        {ticket.status !== 'open' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateTicket(ticket, 'open')}
                            className="min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Reopen
                          </button>
                        )}
                      </div>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteTicket(ticket)}
                            className="min-h-[36px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(ticket.id)}
                          className="min-h-[36px] px-3 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Ticket</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
