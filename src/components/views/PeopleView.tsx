'use client';

import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Users,
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Pencil,
  Trash2,
  MessageSquare,
  Phone,
  Mail,
  X,
  Repeat,
  Scale,
  PlusCircle,
  CheckCircle2,
  GitMerge,
  Link2,
  Unlink,
} from 'lucide-react';
import {
  Category,
  LoanDirection,
  LoanRecord,
  PaymentReminder,
  Person,
  PersonRole,
  ReminderType,
  Transaction,
  TransactionType,
  Wallet,
} from '@/types';
import { formatCash, formatDateDDMMYYYY } from '@/lib/formatters';
import { normalizeWhatsAppPhone } from '@/lib/whatsapp';
import { PageSectionHeader } from '@/components/ui/PageSectionHeader';
import {
  computePersonAccountSummary,
  PERSON_ROLE_LABELS,
  PERSON_ROLE_STYLES,
} from '@/lib/people-utils';

interface PeopleViewProps {
  people: Person[];
  reminders: PaymentReminder[];
  transactions: Transaction[];
  loans: LoanRecord[];
  categories: Category[];
  wallets: Wallet[];
  currencySymbol: string;
  onAddPerson: (data: Omit<Person, 'id' | 'createdAt'>) => Person;
  onUpdatePerson: (id: string, updates: Partial<Person>) => void;
  onDeletePerson: (id: string) => void;
  onMergePeople: (sourceId: string, targetId: string, preferredName?: string) => void;
  onLinkTransactions: (txIds: string[], personId: string) => void;
  onUnlinkTransaction: (txId: string, personId: string) => void;
  onOpenAddReminder: (type: ReminderType, person: Person) => void;
  onEditReminder: (rem: PaymentReminder) => void;
  onOpenCollectReminder: (rem: PaymentReminder) => void;
  onOpenAddTransaction: (type: TransactionType, person: Person) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenAddLoan: (direction: LoanDirection, person: Person) => void;
  onEditLoan: (loan: LoanRecord) => void;
  onOpenLoanPayment: (loan: LoanRecord) => void;
}

export const PeopleView: React.FC<PeopleViewProps> = ({
  people,
  reminders,
  transactions,
  loans,
  categories,
  wallets,
  currencySymbol,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onMergePeople,
  onLinkTransactions,
  onUnlinkTransaction,
  onOpenAddReminder,
  onEditReminder,
  onOpenCollectReminder,
  onOpenAddTransaction,
  onEditTransaction,
  onOpenAddLoan,
  onEditLoan,
  onOpenLoanPayment,
}) => {
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'owed_to_you' | 'you_owe' | 'monthly'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | PersonRole>('all');
  const [detailTab, setDetailTab] = useState<'all' | 'reminders' | 'transactions' | 'loans'>('all');

  // Add / Edit Person modal state
  const [showPersonModal, setShowPersonModal] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [formName, setFormName] = useState('');
  const [formAliases, setFormAliases] = useState('');
  const [formRole, setFormRole] = useState<PersonRole>('client');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Merge modal state
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeOtherId, setMergeOtherId] = useState('');
  const [mergePreferredName, setMergePreferredName] = useState('');

  // Link Existing Transactions modal state
  const [showLinkTxModal, setShowLinkTxModal] = useState(false);
  const [linkTxSearch, setLinkTxSearch] = useState('');
  const [selectedLinkTxIds, setSelectedLinkTxIds] = useState<string[]>([]);

  const summaries = useMemo(() => {
    return people
      .map((p) => computePersonAccountSummary(p, reminders, transactions, loans))
      .sort((a, b) => {
        const aOpen = Math.abs(a.netStanding) > 0 || a.monthlyPlansCount > 0 ? 1 : 0;
        const bOpen = Math.abs(b.netStanding) > 0 || b.monthlyPlansCount > 0 ? 1 : 0;
        if (aOpen !== bOpen) return bOpen - aOpen;
        if (b.lastActivityDate !== a.lastActivityDate) {
          return b.lastActivityDate.localeCompare(a.lastActivityDate);
        }
        return a.person.name.localeCompare(b.person.name);
      });
  }, [people, reminders, transactions, loans]);

  const totalOwedToYouAll = summaries.reduce((sum, s) => sum + s.totalOwedToYou, 0);
  const totalYouOweAll = summaries.reduce((sum, s) => sum + s.totalYouOwe, 0);
  const netStandingAll = totalOwedToYouAll - totalYouOweAll;
  const monthlyContactsCount = summaries.filter((s) => s.monthlyPlansCount > 0).length;

  const filteredSummaries = summaries.filter((s) => {
    if (roleFilter !== 'all' && (s.person.role || 'other') !== roleFilter) return false;
    if (filterMode === 'owed_to_you' && s.netStanding <= 0) return false;
    if (filterMode === 'you_owe' && s.netStanding >= 0) return false;
    if (filterMode === 'monthly' && s.monthlyPlansCount === 0) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hit =
        s.person.name.toLowerCase().includes(q) ||
        (s.person.aliases || []).some((a) => a.toLowerCase().includes(q)) ||
        (s.person.phone || '').toLowerCase().includes(q) ||
        (s.person.email || '').toLowerCase().includes(q) ||
        (s.person.notes || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const selectedSummary = selectedPersonId
    ? summaries.find((s) => s.person.id === selectedPersonId) || null
    : null;

  const openAddModal = () => {
    setEditingPerson(null);
    setFormName('');
    setFormAliases('');
    setFormRole('client');
    setFormPhone('');
    setFormEmail('');
    setFormNotes('');
    setFormError(null);
    setShowPersonModal(true);
  };

  const openEditModal = (person: Person) => {
    setEditingPerson(person);
    setFormName(person.name);
    setFormAliases((person.aliases || []).join(', '));
    setFormRole(person.role || 'other');
    setFormPhone(person.phone || '');
    setFormEmail(person.email || '');
    setFormNotes(person.notes || '');
    setFormError(null);
    setShowPersonModal(true);
  };

  const handleSavePerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError('Enter a name.');
      return;
    }
    const parsedAliases = formAliases
      .split(',')
      .map((a) => a.trim())
      .filter((a) => a && a.toLowerCase() !== formName.trim().toLowerCase());

    if (editingPerson) {
      onUpdatePerson(editingPerson.id, {
        name: formName.trim(),
        aliases: parsedAliases,
        role: formRole,
        phone: formPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
    } else {
      const created = onAddPerson({
        name: formName.trim(),
        aliases: parsedAliases.length > 0 ? parsedAliases : undefined,
        role: formRole,
        phone: formPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
      setSelectedPersonId(created.id);
    }
    setShowPersonModal(false);
  };

  const openWhatsApp = (phone?: string) => {
    if (!phone) return;
    const normalized = normalizeWhatsAppPhone(phone);
    if (!normalized) return;
    window.open(`https://wa.me/${normalized}`, '_blank', 'noopener,noreferrer');
  };

  const renderPersonModal = () => {
    if (!showPersonModal) return null;
    return (
      <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-3 sm:p-4">
        <div className="bg-[#12141a] border border-[#2c303d] rounded-none w-full max-w-md overflow-hidden">
          <div className="p-5 border-b border-[#22252f] flex items-center justify-between bg-[#14161c]">
            <h3 className="text-sm sm:text-base font-bold text-white">
              {editingPerson ? 'Edit Person' : 'Add Person'}
            </h3>
            <button
              type="button"
              onClick={() => setShowPersonModal(false)}
              className="p-1.5 text-zinc-400 hover:text-white bg-[#16181f] border border-[#2c303d] rounded-none cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSavePerson} className="p-5 space-y-4">
            {formError && (
              <div className="p-2.5 bg-[#261116] border border-rose-800 text-rose-300 text-xs">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Full name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Type</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as PersonRole)}
                  className="w-full h-9 bg-[#171922] text-white text-xs px-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                >
                  {Object.entries(PERSON_ROLE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Phone / WhatsApp
                </label>
                <input
                  type="text"
                  placeholder="03001234567"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="Email address"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Also Known As / Aliases (comma separated)
              </label>
              <input
                type="text"
                placeholder="Alt names used in past entries"
                value={formAliases}
                onChange={(e) => setFormAliases(e.target.value)}
                className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Notes</label>
              <input
                type="text"
                placeholder="Notes"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#22252f]">
              <button
                type="button"
                onClick={() => setShowPersonModal(false)}
                className="px-4 py-2 rounded-none text-xs font-medium text-zinc-400 hover:text-white bg-[#16181f] hover:bg-[#20232e] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-none text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white cursor-pointer"
              >
                {editingPerson ? 'Save Changes' : 'Add Person'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const renderMergeModal = (currentPerson: Person) => {
    if (!showMergeModal) return null;
    const otherPeople = people
      .filter((p) => p.id !== currentPerson.id)
      .sort((a, b) => a.name.localeCompare(b.name));
    const selectedOther = otherPeople.find((p) => p.id === mergeOtherId);

    const handleConfirmMerge = (e: React.FormEvent) => {
      e.preventDefault();
      if (!mergeOtherId) return;
      onMergePeople(mergeOtherId, currentPerson.id, mergePreferredName.trim() || currentPerson.name);
      setShowMergeModal(false);
    };

    return (
      <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-3 sm:p-4">
        <div className="bg-[#12141a] border border-[#2c303d] rounded-none w-full max-w-md overflow-hidden">
          <div className="p-5 border-b border-[#22252f] flex items-center justify-between bg-[#14161c]">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-sky-400" />
              <span>Merge {currentPerson.name}</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowMergeModal(false)}
              className="p-1.5 text-zinc-400 hover:text-white bg-[#16181f] border border-[#2c303d] rounded-none cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleConfirmMerge} className="p-5 space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Select duplicate / same person to combine into {currentPerson.name}
              </label>
              <select
                value={mergeOtherId}
                onChange={(e) => setMergeOtherId(e.target.value)}
                required
                className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              >
                <option value="">-- Select person --</option>
                {otherPeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.aliases && p.aliases.length > 0 ? ` (${p.aliases.join(', ')})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {selectedOther && (
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Display Name After Merge
                </label>
                <input
                  type="text"
                  required
                  value={mergePreferredName}
                  onChange={(e) => setMergePreferredName(e.target.value)}
                  className="w-full h-9 bg-[#171922] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    currentPerson.name,
                    selectedOther.name,
                    `${currentPerson.name} (${selectedOther.name})`,
                  ].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setMergePreferredName(opt)}
                      className="text-[11px] px-2 py-1 bg-[#16181f] hover:bg-[#20232e] text-zinc-300 border border-[#2c303d] cursor-pointer"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#22252f]">
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                className="px-4 py-2 rounded-none text-xs font-medium text-zinc-400 hover:text-white bg-[#16181f] hover:bg-[#20232e] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!mergeOtherId}
                className="px-5 py-2 rounded-none text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white disabled:opacity-40 cursor-pointer"
              >
                Merge People
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const renderLinkTxModal = (currentSummary: typeof selectedSummary) => {
    if (!showLinkTxModal || !currentSummary) return null;
    const alreadyLinkedIds = new Set(currentSummary.transactions.map((t) => t.id));
    const candidates = transactions
      .filter((t) => t.type !== 'transfer' && !alreadyLinkedIds.has(t.id))
      .filter((t) => {
        if (!linkTxSearch.trim()) return true;
        const q = linkTxSearch.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          (t.clientOrPayer || '').toLowerCase().includes(q) ||
          (t.notes || '').toLowerCase().includes(q) ||
          String(t.amount).includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const toggleId = (id: string) => {
      setSelectedLinkTxIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    };

    const handleApplyLink = () => {
      if (selectedLinkTxIds.length > 0) {
        onLinkTransactions(selectedLinkTxIds, currentSummary.person.id);
      }
      setShowLinkTxModal(false);
    };

    return (
      <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-3 sm:p-4">
        <div className="bg-[#12141a] border border-[#2c303d] rounded-none w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#22252f] flex items-center justify-between bg-[#14161c]">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-400" />
              <span>Link Existing Transactions to {currentSummary.person.name}</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowLinkTxModal(false)}
              className="p-1.5 text-zinc-400 hover:text-white bg-[#16181f] border border-[#2c303d] rounded-none cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 border-b border-[#22252f]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                placeholder="Search title, payer, amount..."
                value={linkTxSearch}
                onChange={(e) => setLinkTxSearch(e.target.value)}
                className="w-full h-9 bg-[#171922] text-white text-xs pl-9 pr-3 border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#1d2029]">
            {candidates.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No matching unlinked transactions.
              </div>
            ) : (
              candidates.map((t) => {
                const checked = selectedLinkTxIds.includes(t.id);
                const isIn = t.type === 'income' || t.type === 'deposit';
                return (
                  <label
                    key={t.id}
                    className={`p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#16181f] ${
                      checked ? 'bg-[#141923]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(t.id)}
                        className="w-4 h-4 accent-sky-500 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{t.title}</div>
                        <div className="text-[11px] font-mono text-zinc-400 truncate">
                          {formatDateDDMMYYYY(t.date)}
                          {t.clientOrPayer ? ` · ${t.clientOrPayer}` : ''}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono font-bold shrink-0 ${
                        isIn ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {currencySymbol}{formatCash(t.amount)}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="p-4 border-t border-[#22252f] bg-[#101218] flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-400 font-mono">
              {selectedLinkTxIds.length} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLinkTxModal(false)}
                className="px-4 py-2 rounded-none text-xs font-medium text-zinc-400 hover:text-white bg-[#16181f] hover:bg-[#20232e] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyLink}
                disabled={selectedLinkTxIds.length === 0}
                className="px-5 py-2 rounded-none text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white disabled:opacity-40 cursor-pointer"
              >
                Link Selected
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // DETAIL VIEW FOR A SELECTED PERSON
  if (selectedSummary) {
    const { person } = selectedSummary;
    const role: PersonRole = person.role || 'other';
    const loansNet = selectedSummary.loansGivenRemaining - selectedSummary.loansTakenRemaining;

    const showReminders = detailTab === 'all' || detailTab === 'reminders';
    const showTransactions = detailTab === 'all' || detailTab === 'transactions';
    const showLoans = detailTab === 'all' || detailTab === 'loans';

    return (
      <div className="space-y-5">
        {/* Top Back + Person Header */}
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setSelectedPersonId(null);
                setDetailTab('all');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All People</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg sm:text-xl font-bold text-white">{person.name}</h2>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 border ${PERSON_ROLE_STYLES[role]}`}
              >
                {PERSON_ROLE_LABELS[role]}
              </span>
              {selectedSummary.monthlyPlansCount > 0 && (
                <span className="text-[10px] font-semibold px-2 py-0.5 bg-[#0d241b] text-emerald-300 border border-emerald-800 flex items-center gap-1">
                  <Repeat className="w-3 h-3" />
                  <span>{selectedSummary.monthlyPlansCount} Monthly</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
              {person.phone && (
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Phone className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{person.phone}</span>
                </span>
              )}
              {person.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{person.email}</span>
                </span>
              )}
              {person.aliases && person.aliases.length > 0 && (
                <span className="text-sky-400 font-mono">
                  Aliases: {person.aliases.join(', ')}
                </span>
              )}
              {person.notes && <span className="text-zinc-500">{person.notes}</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {person.phone && (
              <button
                type="button"
                onClick={() => openWhatsApp(person.phone)}
                className="h-9 px-3 bg-[#0d241b] hover:bg-[#133326] text-emerald-300 border border-emerald-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}
            {people.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setMergeOtherId('');
                  setMergePreferredName(person.name);
                  setShowMergeModal(true);
                }}
                className="h-9 px-3 bg-[#16181f] hover:bg-[#20232e] text-sky-300 border border-[#2c303d] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Merge</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditModal(person)}
              className="h-9 px-3 bg-[#16181f] hover:bg-[#20232e] text-zinc-200 border border-[#2c303d] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Delete "${person.name}" from People? Linked transactions, reminders, and loans will remain in your ledger.`)) {
                  onDeletePerson(person.id);
                  setSelectedPersonId(null);
                }
              }}
              className="h-9 px-3 bg-[#261116] hover:bg-[#38161e] text-rose-300 border border-rose-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Account Balance Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
            <div className="text-[11px] font-medium text-zinc-400">Due Receivable</div>
            <div className="text-lg font-bold font-mono text-emerald-400 mt-1">
              {currencySymbol}{formatCash(selectedSummary.openReceivablesAmount)}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {selectedSummary.openReceivablesCount} due
              {selectedSummary.scheduledReceivablesAmount > 0
                ? ` · ${currencySymbol}${formatCash(selectedSummary.scheduledReceivablesAmount)} next month`
                : ''}
            </div>
          </div>

          <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
            <div className="text-[11px] font-medium text-zinc-400">Due Payable</div>
            <div className="text-lg font-bold font-mono text-rose-400 mt-1">
              {currencySymbol}{formatCash(selectedSummary.openPayablesAmount)}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {selectedSummary.openPayablesCount} due
              {selectedSummary.scheduledPayablesAmount > 0
                ? ` · ${currencySymbol}${formatCash(selectedSummary.scheduledPayablesAmount)} next month`
                : ''}
            </div>
          </div>

          <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
            <div className="text-[11px] font-medium text-zinc-400">Loans Net</div>
            <div
              className={`text-lg font-bold font-mono mt-1 ${
                loansNet > 0 ? 'text-emerald-400' : loansNet < 0 ? 'text-rose-400' : 'text-zinc-200'
              }`}
            >
              {loansNet < 0 ? '-' : ''}
              {currencySymbol}{formatCash(Math.abs(loansNet))}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {selectedSummary.openLoansCount} active loan(s)
            </div>
          </div>

          <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
            <div className="text-[11px] font-medium text-zinc-400">Net Standing</div>
            <div
              className={`text-lg font-bold font-mono mt-1 ${
                selectedSummary.netStanding > 0
                  ? 'text-emerald-400'
                  : selectedSummary.netStanding < 0
                  ? 'text-rose-400'
                  : 'text-zinc-200'
              }`}
            >
              {currencySymbol}{formatCash(Math.abs(selectedSummary.netStanding))}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {selectedSummary.netStanding > 0
                ? 'Owes you'
                : selectedSummary.netStanding < 0
                ? 'You owe'
                : 'Settled'}
            </div>
          </div>
        </div>

        {/* Lifetime Totals & Quick Actions */}
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-zinc-500">Total Received: </span>
              <span className="font-mono font-bold text-emerald-400">
                {currencySymbol}{formatCash(selectedSummary.totalReceived)}
              </span>
            </div>
            <span className="text-zinc-700">|</span>
            <div>
              <span className="text-zinc-500">Total Paid: </span>
              <span className="font-mono font-bold text-rose-400">
                {currencySymbol}{formatCash(selectedSummary.totalPaid)}
              </span>
            </div>
            <span className="text-zinc-700">|</span>
            <div>
              <span className="text-zinc-500">Extra Work / Non-Plan Txs: </span>
              <span className="font-mono font-bold text-white">
                {selectedSummary.extraTransactionsCount}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenAddReminder('receivable', person)}
              className="h-8 px-2.5 bg-[#0d241b] hover:bg-[#133326] text-emerald-300 border border-emerald-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Receivable</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddReminder('payable', person)}
              className="h-8 px-2.5 bg-[#261116] hover:bg-[#38161e] text-rose-300 border border-rose-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Payable</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction('income', person)}
              className="h-8 px-2.5 bg-[#16181f] hover:bg-[#20232e] text-emerald-300 border border-[#2c303d] text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Income / Work</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction('expense', person)}
              className="h-8 px-2.5 bg-[#16181f] hover:bg-[#20232e] text-rose-300 border border-[#2c303d] text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction('deposit', person)}
              className="h-8 px-2.5 bg-[#16181f] hover:bg-[#20232e] text-purple-300 border border-[#2c303d] text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Money</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddLoan('given', person)}
              className="h-8 px-2.5 bg-[#16181f] hover:bg-[#20232e] text-zinc-200 border border-[#2c303d] text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Loan</span>
            </button>
          </div>
        </div>

        {/* Detail Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-[#12141a] p-1 border border-[#22252f]">
          {[
            { id: 'all' as const, label: 'All Activity' },
            { id: 'reminders' as const, label: `Monthly & Dues (${selectedSummary.reminders.length})` },
            { id: 'transactions' as const, label: `Transactions (${selectedSummary.transactions.length})` },
            { id: 'loans' as const, label: `Loans (${selectedSummary.loans.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDetailTab(tab.id)}
              className={`h-8 px-3 text-xs font-medium cursor-pointer border ${
                detailTab === tab.id
                  ? 'bg-[#20232e] text-white border-[#2c303d]'
                  : 'text-zinc-400 hover:text-zinc-200 border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Receivables & Payables Section */}
        {showReminders && (
          <div className="bg-[#12141a] border border-[#22252f] rounded-none">
            <div className="px-4 py-3 border-b border-[#22252f] flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-white">
                Receivables & Payables ({selectedSummary.reminders.length})
              </h3>
            </div>
            {selectedSummary.reminders.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No receivables or payables for {person.name}.
              </div>
            ) : (
              <div className="divide-y divide-[#1d2029]">
                {selectedSummary.reminders.map((r) => {
                  const isPayable = r.type === 'payable';
                  const isSettled = r.status === 'collected';
                  const isEnded = r.status === 'ended';
                  return (
                    <div
                      key={r.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${
                              isPayable
                                ? 'bg-[#261116] text-rose-300 border-rose-800'
                                : 'bg-[#0d241b] text-emerald-300 border-emerald-800'
                            }`}
                          >
                            {isPayable ? 'Payable' : 'Receivable'}
                          </span>
                          <span className="text-sm font-semibold text-white truncate">
                            {r.projectTitle}
                          </span>
                          {r.frequency === 'monthly' && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-[#16181f] text-sky-300 border border-[#2c303d]">
                              Monthly
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-mono uppercase px-1.5 py-0.5 border ${
                              isSettled
                                ? 'bg-[#0d241b] text-emerald-300 border-emerald-800'
                                : r.status === 'overdue'
                                ? 'bg-[#261116] text-rose-300 border-rose-800'
                                : isEnded
                                ? 'bg-[#16181f] text-zinc-500 border-[#2c303d]'
                                : 'bg-[#241c0d] text-amber-300 border-amber-800'
                            }`}
                          >
                            {isSettled ? (isPayable ? 'Paid' : 'Collected') : r.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400">
                          Due: {formatDateDDMMYYYY(r.dueDate)}
                          {r.collectedAt ? ` · Settled: ${formatDateDDMMYYYY(r.collectedAt)}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-mono font-bold ${
                            isPayable ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {isPayable ? '-' : '+'}
                          {currencySymbol}{formatCash(r.amount)}
                          {r.amountType === 'hybrid' && !isSettled ? ' + Var' : ''}
                          {r.amountType === 'variable' && r.amount === 0 && !isSettled ? 'Variable' : ''}
                        </span>
                        {!isSettled && !isEnded && (
                          <button
                            type="button"
                            onClick={() => onOpenCollectReminder(r)}
                            className="h-8 px-2.5 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isPayable ? 'Pay' : 'Collect'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditReminder(r)}
                          className="h-8 w-8 flex items-center justify-center bg-[#16181f] hover:bg-[#20232e] text-zinc-400 hover:text-white border border-[#2c303d] cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Transactions Section */}
        {showTransactions && (
          <div className="bg-[#12141a] border border-[#22252f] rounded-none">
            <div className="px-4 py-3 border-b border-[#22252f] flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-white">
                Transactions & Extra Work ({selectedSummary.transactions.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setLinkTxSearch('');
                  setSelectedLinkTxIds([]);
                  setShowLinkTxModal(true);
                }}
                className="h-7 px-2.5 bg-[#16181f] hover:bg-[#20232e] text-sky-400 border border-[#2c303d] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Link2 className="w-3 h-3" />
                <span>Link Existing</span>
              </button>
            </div>
            {selectedSummary.transactions.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No transactions linked to {person.name}.
              </div>
            ) : (
              <div className="divide-y divide-[#1d2029]">
                {selectedSummary.transactions.map((t) => {
                  const cat = categories.find((c) => c.id === t.categoryId);
                  const wal = wallets.find((w) => w.id === t.walletId);
                  const isIn = t.type === 'income' || t.type === 'deposit';
                  return (
                    <div
                      key={t.id}
                      onClick={() => onEditTransaction(t)}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-[#16181f] cursor-pointer transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${
                              t.type === 'expense'
                                ? 'bg-[#261116] text-rose-300 border-rose-800'
                                : t.type === 'deposit'
                                ? 'bg-[#1c1629] text-purple-300 border-purple-800'
                                : 'bg-[#0d241b] text-emerald-300 border-emerald-800'
                            }`}
                          >
                            {t.type}
                          </span>
                          <span className="text-sm font-semibold text-white truncate">{t.title}</span>
                          {!t.reminderId && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-[#16181f] text-zinc-300 border border-[#2c303d]">
                              Direct / Extra
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono">
                          {formatDateDDMMYYYY(t.date)}
                          {cat ? ` · ${cat.name}` : ''}
                          {wal ? ` · ${wal.name}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-mono font-bold ${
                            isIn ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isIn ? '+' : '-'}
                          {currencySymbol}{formatCash(t.amount)}
                        </span>
                        <Pencil className="w-3.5 h-3.5 text-zinc-500" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnlinkTransaction(t.id, person.id);
                          }}
                          title="Unlink from this person"
                          className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Loans Section */}
        {showLoans && (
          <div className="bg-[#12141a] border border-[#22252f] rounded-none">
            <div className="px-4 py-3 border-b border-[#22252f] flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-white">
                Loans ({selectedSummary.loans.length})
              </h3>
            </div>
            {selectedSummary.loans.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No loans for {person.name}.
              </div>
            ) : (
              <div className="divide-y divide-[#1d2029]">
                {selectedSummary.loans.map((l) => {
                  const remaining = Math.max(0, l.principalAmount - l.paidAmount);
                  const isSettled = l.status === 'settled' || remaining <= 0;
                  return (
                    <div
                      key={l.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${
                              l.direction === 'taken'
                                ? 'bg-[#261116] text-rose-300 border-rose-800'
                                : 'bg-[#0d241b] text-emerald-300 border-emerald-800'
                            }`}
                          >
                            {l.direction === 'taken' ? 'Taken (You Owe)' : 'Given (Owed to You)'}
                          </span>
                          <span className="text-sm font-semibold text-white truncate">{l.title}</span>
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400">
                          Date: {formatDateDDMMYYYY(l.takenOrGivenDate)}
                          {l.dueDate ? ` · Due: ${formatDateDDMMYYYY(l.dueDate)}` : ''}
                          {` · Paid ${currencySymbol}${formatCash(l.paidAmount)} / ${currencySymbol}${formatCash(l.principalAmount)}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-mono font-bold ${
                            isSettled
                              ? 'text-zinc-400'
                              : l.direction === 'taken'
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {isSettled ? 'Settled' : `${currencySymbol}${formatCash(remaining)} left`}
                        </span>
                        {!isSettled && (
                          <button
                            type="button"
                            onClick={() => onOpenLoanPayment(l)}
                            className="h-8 px-2.5 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
                          >
                            {l.direction === 'taken' ? 'Pay' : 'Recover'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditLoan(l)}
                          className="h-8 w-8 flex items-center justify-center bg-[#16181f] hover:bg-[#20232e] text-zinc-400 hover:text-white border border-[#2c303d] cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {renderPersonModal()}
        {renderMergeModal(person)}
        {renderLinkTxModal(selectedSummary)}
      </div>
    );
  }

  // MAIN PEOPLE DIRECTORY VIEW
  return (
    <div className="space-y-6">
      <PageSectionHeader
        title="People"
        actions={
          <button
            onClick={openAddModal}
            className="h-9 px-3.5 bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 font-semibold text-xs rounded-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Person</span>
          </button>
        }
      />

      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
          <div className="text-[11px] font-medium text-zinc-400">Saved People</div>
          <div className="text-lg font-bold font-mono text-white mt-1">{people.length}</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {monthlyContactsCount} monthly contact(s)
          </div>
        </div>

        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
          <div className="text-[11px] font-medium text-zinc-400">Total Owed to You</div>
          <div className="text-lg font-bold font-mono text-emerald-400 mt-1">
            {currencySymbol}{formatCash(totalOwedToYouAll)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            Receivables + loans given
          </div>
        </div>

        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
          <div className="text-[11px] font-medium text-zinc-400">Total You Owe</div>
          <div className="text-lg font-bold font-mono text-rose-400 mt-1">
            {currencySymbol}{formatCash(totalYouOweAll)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            Payables + loans taken
          </div>
        </div>

        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4">
          <div className="text-[11px] font-medium text-zinc-400">Net Position</div>
          <div
            className={`text-lg font-bold font-mono mt-1 ${
              netStandingAll >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {netStandingAll < 0 ? '-' : '+'}
            {currencySymbol}{formatCash(Math.abs(netStandingAll))}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {netStandingAll >= 0 ? 'Net receivable' : 'Net payable'}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#16181f] border border-[#2c303d] p-0.5">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'owed_to_you' as const, label: 'Owed to You' },
              { id: 'you_owe' as const, label: 'You Owe' },
              { id: 'monthly' as const, label: 'Monthly' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`h-8 px-2.5 text-xs font-medium cursor-pointer ${
                  filterMode === tab.id ? 'bg-[#20232e] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | PersonRole)}
            className="h-9 bg-[#16181f] text-zinc-200 text-xs px-2.5 border border-[#2c303d] focus:outline-none cursor-pointer"
          >
            <option value="all">All Types</option>
            {Object.entries(PERSON_ROLE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search person, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-9 bg-[#16181f] text-white text-xs pl-9 pr-3 border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
          />
        </div>
      </div>

      {/* People Cards Grid */}
      {filteredSummaries.length === 0 ? (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-10 text-center space-y-2">
          <Users className="w-7 h-7 text-zinc-500 mx-auto" />
          <div className="text-sm font-semibold text-white">No people</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSummaries.map((s) => {
            const { person } = s;
            const role: PersonRole = person.role || 'other';
            const loansNet = s.loansGivenRemaining - s.loansTakenRemaining;
            return (
              <div
                key={person.id}
                onClick={() => setSelectedPersonId(person.id)}
                className="bg-[#12141a] border border-[#22252f] hover:border-[#3f4557] rounded-none p-4 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white truncate">{person.name}</h3>
                        <span
                          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 border shrink-0 ${PERSON_ROLE_STYLES[role]}`}
                        >
                          {PERSON_ROLE_LABELS[role]}
                        </span>
                      </div>
                      {person.phone && (
                        <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                          {person.phone}
                        </div>
                      )}
                      {person.aliases && person.aliases.length > 0 && (
                        <div className="text-[10px] font-mono text-sky-400 mt-0.5 truncate">
                          aka {person.aliases.join(', ')}
                        </div>
                      )}
                    </div>

                    {person.phone && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openWhatsApp(person.phone);
                        }}
                        title="Open WhatsApp"
                        className="p-1.5 bg-[#0d241b] text-emerald-300 border border-emerald-800 hover:bg-[#133326] cursor-pointer shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Activity badges */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    {s.monthlyPlansCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#0d241b] text-emerald-300 border border-emerald-800">
                        {s.monthlyPlansCount} monthly
                      </span>
                    )}
                    {s.openReceivablesCount + s.openPayablesCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#241c0d] text-amber-300 border border-amber-800">
                        {s.openReceivablesCount + s.openPayablesCount} due
                      </span>
                    )}
                    {s.scheduledReceivablesCount + s.scheduledPayablesCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#16181f] text-zinc-400 border border-[#2c303d]">
                        {s.scheduledReceivablesCount + s.scheduledPayablesCount} next mo
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 bg-[#16181f] text-zinc-300 border border-[#2c303d]">
                      {s.transactions.length} txs
                    </span>
                    {s.loans.length > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#16181f] text-zinc-300 border border-[#2c303d]">
                        {s.loans.length} loans
                      </span>
                    )}
                  </div>

                  {/* Open balances detail */}
                  <div className="space-y-1 text-xs pt-1">
                    {s.openReceivablesAmount > 0 && (
                      <div className="flex items-center justify-between text-zinc-400">
                        <span>Due Receivable</span>
                        <span className="font-mono text-emerald-400 font-semibold">
                          +{currencySymbol}{formatCash(s.openReceivablesAmount)}
                        </span>
                      </div>
                    )}
                    {s.openPayablesAmount > 0 && (
                      <div className="flex items-center justify-between text-zinc-400">
                        <span>Due Payable</span>
                        <span className="font-mono text-rose-400 font-semibold">
                          -{currencySymbol}{formatCash(s.openPayablesAmount)}
                        </span>
                      </div>
                    )}
                    {s.scheduledReceivablesAmount > 0 && (
                      <div className="flex items-center justify-between text-zinc-500">
                        <span>Next Month</span>
                        <span className="font-mono text-zinc-400">
                          +{currencySymbol}{formatCash(s.scheduledReceivablesAmount)}
                        </span>
                      </div>
                    )}
                    {s.scheduledPayablesAmount > 0 && (
                      <div className="flex items-center justify-between text-zinc-500">
                        <span>Next Month</span>
                        <span className="font-mono text-zinc-400">
                          -{currencySymbol}{formatCash(s.scheduledPayablesAmount)}
                        </span>
                      </div>
                    )}
                    {loansNet !== 0 && (
                      <div className="flex items-center justify-between text-zinc-400">
                        <span>Loans Net</span>
                        <span
                          className={`font-mono font-semibold ${
                            loansNet > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {loansNet > 0 ? '+' : '-'}
                          {currencySymbol}{formatCash(Math.abs(loansNet))}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Net Standing Footer */}
                <div className="pt-2.5 border-t border-[#1d2029] flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Net Standing</span>
                  <span
                    className={`font-mono font-bold ${
                      s.netStanding > 0
                        ? 'text-emerald-400'
                        : s.netStanding < 0
                        ? 'text-rose-400'
                        : 'text-zinc-400'
                    }`}
                  >
                    {s.netStanding > 0
                      ? `Owes you ${currencySymbol}${formatCash(s.netStanding)}`
                      : s.netStanding < 0
                      ? `You owe ${currencySymbol}${formatCash(Math.abs(s.netStanding))}`
                      : 'Settled'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderPersonModal()}
    </div>
  );
};
