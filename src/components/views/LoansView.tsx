'use client';

import React, { useState } from 'react';
import {
  Plus,
  Search,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Pencil,
  Trash2,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  X,
  DollarSign,
} from 'lucide-react';
import { LoanDirection, LoanRecord, Wallet, AppSettings } from '@/types';
import { formatCash, formatDateDDMMYYYY } from '@/lib/formatters';
import { PageSectionHeader } from '@/components/ui/PageSectionHeader';
import { DateInputDDMMYYYY } from '@/components/ui/DateInputDDMMYYYY';
import { normalizeWhatsAppPhone } from '@/lib/whatsapp';

interface LoansViewProps {
  loans: LoanRecord[];
  wallets: Wallet[];
  currencySymbol: string;
  settings: AppSettings;
  onOpenAddLoan: (direction: LoanDirection) => void;
  onEditLoan: (loan: LoanRecord) => void;
  onDeleteLoan: (id: string) => void;
  onRecordPayment: (
    loanId: string,
    payment: {
      amount: number;
      date: string;
      walletId?: string;
      adjustWallet?: boolean;
      note?: string;
    }
  ) => void;
}

export const LoansView: React.FC<LoansViewProps> = ({
  loans,
  wallets,
  currencySymbol,
  settings,
  onOpenAddLoan,
  onEditLoan,
  onDeleteLoan,
  onRecordPayment,
}) => {
  const [directionFilter, setDirectionFilter] = useState<'all' | 'taken' | 'given'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'settled' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  // Payment modal state
  const [payingLoan, setPayingLoan] = useState<LoanRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payWalletId, setPayWalletId] = useState(wallets[0]?.id || '');
  const [payAdjustWallet, setPayAdjustWallet] = useState(true);
  const [payNote, setPayNote] = useState('');

  const todayStr = new Date().toISOString().split('T')[0];

  const takenLoans = loans.filter((l) => l.direction === 'taken');
  const givenLoans = loans.filter((l) => l.direction === 'given');

  const activeTakenRemaining = takenLoans
    .filter((l) => l.status !== 'settled')
    .reduce((sum, l) => sum + Math.max(0, l.principalAmount - l.paidAmount), 0);

  const activeGivenRemaining = givenLoans
    .filter((l) => l.status !== 'settled')
    .reduce((sum, l) => sum + Math.max(0, l.principalAmount - l.paidAmount), 0);

  const totalTakenPrincipal = takenLoans.reduce((sum, l) => sum + l.principalAmount, 0);
  const totalTakenPaid = takenLoans.reduce((sum, l) => sum + Math.min(l.paidAmount, l.principalAmount), 0);

  const totalGivenPrincipal = givenLoans.reduce((sum, l) => sum + l.principalAmount, 0);
  const totalGivenRecovered = givenLoans.reduce((sum, l) => sum + Math.min(l.paidAmount, l.principalAmount), 0);

  const netPosition = activeGivenRemaining - activeTakenRemaining;

  const overdueLoans = loans.filter(
    (l) => l.status !== 'settled' && Boolean(l.dueDate) && (l.dueDate as string) <= todayStr
  );
  const overdueAmount = overdueLoans.reduce(
    (sum, l) => sum + Math.max(0, l.principalAmount - l.paidAmount),
    0
  );

  // Progress bar totals for selected direction (or combined if 'all')
  const scopedLoans =
    directionFilter === 'all'
      ? loans
      : loans.filter((l) => l.direction === directionFilter);
  const scopedTotal = scopedLoans.reduce((sum, l) => sum + l.principalAmount, 0);
  const scopedPaid = scopedLoans.reduce((sum, l) => sum + Math.min(l.paidAmount, l.principalAmount), 0);
  const scopedRemaining = Math.max(0, scopedTotal - scopedPaid);
  const scopedPaidPct = scopedTotal > 0 ? Math.min(100, Math.round((scopedPaid / scopedTotal) * 100)) : 0;
  const scopedRemainingPct = scopedTotal > 0 ? Math.max(0, 100 - scopedPaidPct) : 0;

  const filteredLoans = loans.filter((l) => {
    if (directionFilter !== 'all' && l.direction !== directionFilter) return false;
    if (statusFilter === 'active' && l.status === 'settled') return false;
    if (statusFilter === 'settled' && l.status !== 'settled') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        l.personName.toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        (l.personPhone && l.personPhone.toLowerCase().includes(q)) ||
        (l.notes && l.notes.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  const openPaymentModal = (loan: LoanRecord) => {
    const remaining = Math.max(0, loan.principalAmount - loan.paidAmount);
    setPayingLoan(loan);
    setPayAmount(String(remaining));
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayWalletId(loan.walletId || wallets[0]?.id || '');
    setPayAdjustWallet(true);
    setPayNote('');
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingLoan) return;
    const amt = Math.round(parseFloat(payAmount));
    if (isNaN(amt) || amt <= 0) return;

    onRecordPayment(payingLoan.id, {
      amount: amt,
      date: payDate,
      walletId: payWalletId || undefined,
      adjustWallet: payAdjustWallet,
      note: payNote.trim() || undefined,
    });
    setPayingLoan(null);
  };

  const getLoanWhatsAppUrl = (loan: LoanRecord) => {
    const remaining = Math.max(0, loan.principalAmount - loan.paidAmount);
    const dueText = loan.dueDate ? formatDateDDMMYYYY(loan.dueDate) : 'at your earliest convenience';
    const sender = settings.userName && settings.userName !== 'User' ? settings.userName : 'Zeeshan';
    const msg =
      `Assalam o Alaikum ${loan.personName},\n\n` +
      `Friendly reminder regarding the loan for "${loan.title}":\n` +
      `- Total Amount: ${currencySymbol}${formatCash(loan.principalAmount)}\n` +
      `- Paid So Far: ${currencySymbol}${formatCash(loan.paidAmount)}\n` +
      `- Remaining Balance: ${currencySymbol}${formatCash(remaining)}\n` +
      `- Due Date: ${dueText}\n\n` +
      `Please let me know once settled. Thank you.\n- ${sender}`;
    const phone = normalizeWhatsAppPhone(loan.personPhone);
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const toggleHistory = (id: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Top Section Header */}
      <PageSectionHeader
        title="Loans (Taken & Given)"
        subtitle="Track borrowed money, lent money, due dates, partial repayments, and remaining balances"
        actions={
          <>
            <button
              onClick={() => onOpenAddLoan('taken')}
              className="h-9 px-3.5 bg-[#261116] hover:bg-[#38161e] text-rose-300 border border-rose-800 font-semibold text-xs rounded-none flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Loan Taken</span>
            </button>
            <button
              onClick={() => onOpenAddLoan('given')}
              className="h-9 px-3.5 bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 font-semibold text-xs rounded-none flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Loan Given</span>
            </button>
          </>
        }
      />

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 max-w-full">
        {/* Card 1: Loan Taken Remaining */}
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 min-w-0">
          <div className="text-xs text-zinc-400 font-medium flex items-center justify-between">
            <span>Loan Taken (You Owe)</span>
            <ArrowDownLeft className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-rose-400 font-mono mt-1 truncate">
            {currencySymbol}{formatCash(activeTakenRemaining)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1 truncate">
            {currencySymbol}{formatCash(totalTakenPaid)} repaid of {currencySymbol}{formatCash(totalTakenPrincipal)}
          </div>
        </div>

        {/* Card 2: Loan Given Remaining */}
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 min-w-0">
          <div className="text-xs text-zinc-400 font-medium flex items-center justify-between">
            <span>Loan Given (Owed to You)</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono mt-1 truncate">
            {currencySymbol}{formatCash(activeGivenRemaining)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1 truncate">
            {currencySymbol}{formatCash(totalGivenRecovered)} recovered of {currencySymbol}{formatCash(totalGivenPrincipal)}
          </div>
        </div>

        {/* Card 3: Net Loan Position */}
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 min-w-0">
          <div className="text-xs text-zinc-400 font-medium">Net Loan Position</div>
          <div
            className={`text-xl sm:text-2xl font-bold font-mono mt-1 truncate ${
              netPosition >= 0 ? 'text-white' : 'text-rose-400'
            }`}
          >
            {netPosition >= 0 ? '+' : '-'}{currencySymbol}{formatCash(Math.abs(netPosition))}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1 truncate">
            {netPosition > 0
              ? 'Net receivable in your favor'
              : netPosition < 0
              ? 'Net payable owed'
              : 'All loans balanced'}
          </div>
        </div>

        {/* Card 4: Overdue / Due Today */}
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 min-w-0">
          <div className="text-xs text-zinc-400 font-medium">Due / Overdue</div>
          <div className="text-xl sm:text-2xl font-bold text-white font-mono mt-1 flex items-center gap-2 truncate">
            <span>{overdueLoans.length}</span>
            {overdueLoans.length > 0 && (
              <span className="text-xs font-medium text-amber-400">
                ({currencySymbol}{formatCash(overdueAmount)})
              </span>
            )}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1 truncate">
            {loans.filter((l) => l.status !== 'settled').length} active loans total
          </div>
        </div>
      </div>

      {/* Settlement Breakdown Progress Bar */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white">
              {directionFilter === 'taken'
                ? 'Loan Taken Progress (Repaid vs Left)'
                : directionFilter === 'given'
                ? 'Loan Given Progress (Recovered vs Left)'
                : 'Overall Loan Progress (Settled vs Remaining)'}
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Total Principal:{' '}
              <span className="font-mono font-semibold text-white">
                {currencySymbol}{formatCash(scopedTotal)}
              </span>{' '}
              <span className="text-zinc-500">({scopedLoans.length} records)</span>
            </p>
          </div>
          <div className="text-xs font-mono text-zinc-300">
            {scopedPaidPct}% Settled / {scopedRemainingPct}% Left
          </div>
        </div>

        <div className="w-full h-3 bg-[#181b23] border border-[#2c303d] rounded-none overflow-hidden flex">
          {scopedPaidPct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${scopedPaidPct}%` }}
            />
          )}
          {scopedRemainingPct > 0 && (
            <div
              className="h-full bg-amber-600 transition-all duration-300"
              style={{ width: `${scopedRemainingPct}%` }}
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 bg-[#16181f] border border-[#22252f] flex items-center justify-between">
            <span className="text-zinc-400">Total Principal</span>
            <span className="font-mono font-bold text-white">
              {currencySymbol}{formatCash(scopedTotal)} (100%)
            </span>
          </div>
          <div className="p-3 bg-[#0d241b] border border-emerald-800 flex items-center justify-between">
            <span className="text-emerald-300">
              {directionFilter === 'taken' ? 'Repaid' : directionFilter === 'given' ? 'Recovered' : 'Paid / Recovered'}
            </span>
            <span className="font-mono font-bold text-emerald-300">
              {currencySymbol}{formatCash(scopedPaid)} ({scopedPaidPct}%)
            </span>
          </div>
          <div className="p-3 bg-[#241c0d] border border-amber-800 flex items-center justify-between">
            <span className="text-amber-300">Remaining Left</span>
            <span className="font-mono font-bold text-amber-300">
              {currencySymbol}{formatCash(scopedRemaining)} ({scopedRemainingPct}%)
            </span>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-9 flex items-center bg-[#181b23] p-1 border border-[#2c303d] text-xs">
            {[
              { id: 'all', label: 'All Loans' },
              { id: 'taken', label: 'Loan Taken' },
              { id: 'given', label: 'Loan Given' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setDirectionFilter(tab.id as any)}
                className={`h-7 px-3 rounded-none font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  directionFilter === tab.id ? 'bg-[#262a37] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="h-9 flex items-center bg-[#181b23] p-1 border border-[#2c303d] text-xs">
            {[
              { id: 'active', label: 'Active / Pending' },
              { id: 'settled', label: 'Settled' },
              { id: 'all', label: 'All Status' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setStatusFilter(st.id as any)}
                className={`h-7 px-3 rounded-none font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st.id ? 'bg-[#262a37] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search person, purpose, notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-9 bg-[#181b23] text-xs text-white placeholder-zinc-500 pl-8 pr-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
          />
        </div>
      </div>

      {/* Loan Records List */}
      {filteredLoans.length === 0 ? (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-10 text-center space-y-3">
          <div className="text-sm font-semibold text-white">No Loan Records Found</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Record money you borrowed (**Loan Taken**) or money you lent (**Loan Given**) to track partial repayments, due dates, and remaining balances.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLoans.map((loan) => {
            const isTaken = loan.direction === 'taken';
            const remaining = Math.max(0, loan.principalAmount - loan.paidAmount);
            const pctPaid =
              loan.principalAmount > 0
                ? Math.min(100, Math.round((loan.paidAmount / loan.principalAmount) * 100))
                : 0;
            const pctLeft = Math.max(0, 100 - pctPaid);
            const isDueToday = loan.status !== 'settled' && loan.dueDate === todayStr;
            const isOverdue = loan.status === 'overdue';
            const isExpanded = Boolean(expandedHistoryIds[loan.id]);

            return (
              <div
                key={loan.id}
                className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  {/* Left Details */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 border ${
                          isTaken
                            ? 'bg-[#261116] border-rose-800 text-rose-300'
                            : 'bg-[#0d241b] border-emerald-800 text-emerald-300'
                        }`}
                      >
                        {isTaken ? 'LOAN TAKEN' : 'LOAN GIVEN'}
                      </span>

                      {loan.status === 'settled' ? (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-[#0d241b] border border-emerald-800 text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          SETTLED
                        </span>
                      ) : isOverdue ? (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-[#261116] border border-rose-800 text-rose-300 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          OVERDUE
                        </span>
                      ) : isDueToday ? (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-[#241c0d] border border-amber-800 text-amber-300 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          DUE TODAY
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-[#16181f] border border-[#2c303d] text-zinc-300">
                          ACTIVE
                        </span>
                      )}

                      <span className="text-sm font-bold text-white truncate">{loan.personName}</span>
                      {loan.personPhone && (
                        <span className="text-[11px] font-mono text-zinc-400">{loan.personPhone}</span>
                      )}
                    </div>

                    <div className="text-xs text-zinc-300 font-medium">{loan.title}</div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 font-mono">
                      <span>
                        {isTaken ? 'Taken:' : 'Given:'} {formatDateDDMMYYYY(loan.takenOrGivenDate)}
                      </span>
                      {loan.dueDate && (
                        <span className={isOverdue ? 'text-rose-400 font-semibold' : ''}>
                          Due: {formatDateDDMMYYYY(loan.dueDate)}
                        </span>
                      )}
                      {loan.payments.length > 0 && (
                        <span>{loan.payments.length} payment{loan.payments.length === 1 ? '' : 's'} logged</span>
                      )}
                    </div>

                    {loan.notes && (
                      <p className="text-[11px] text-zinc-500 pt-0.5">{loan.notes}</p>
                    )}
                  </div>

                  {/* Right Amounts & Action Buttons */}
                  <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
                    <div className="sm:text-right">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                        {loan.status === 'settled' ? 'Total Settled' : 'Remaining Balance'}
                      </div>
                      <div
                        className={`text-lg sm:text-xl font-bold font-mono ${
                          loan.status === 'settled'
                            ? 'text-emerald-400'
                            : isTaken
                            ? 'text-rose-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {currencySymbol}{formatCash(loan.status === 'settled' ? loan.principalAmount : remaining)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {loan.status !== 'settled' && (
                        <button
                          onClick={() => openPaymentModal(loan)}
                          className="h-8 px-3 bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs rounded-none flex items-center gap-1.5 cursor-pointer"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>{isTaken ? 'Record Repayment' : 'Receive Payment'}</span>
                        </button>
                      )}

                      {!isTaken && loan.status !== 'settled' && (
                        <a
                          href={getLoanWhatsAppUrl(loan)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-2.5 bg-[#0d241b] hover:bg-[#123326] text-emerald-300 border border-emerald-800 text-xs font-medium rounded-none flex items-center gap-1"
                          title="Send WhatsApp Reminder"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </a>
                      )}

                      {loan.payments.length > 0 && (
                        <button
                          onClick={() => toggleHistory(loan.id)}
                          className="h-8 px-2.5 bg-[#16181f] hover:bg-[#20232e] text-zinc-300 border border-[#2c303d] text-xs font-medium rounded-none flex items-center gap-1 cursor-pointer"
                        >
                          <span>History ({loan.payments.length})</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      )}

                      <button
                        onClick={() => onEditLoan(loan)}
                        className="h-8 w-8 bg-[#16181f] hover:bg-[#20232e] text-zinc-300 border border-[#2c303d] rounded-none flex items-center justify-center cursor-pointer"
                        title="Edit Loan"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          if (confirm(`Delete loan "${loan.title}" (${loan.personName})?`)) {
                            onDeleteLoan(loan.id);
                          }
                        }}
                        className="h-8 w-8 bg-[#16181f] hover:bg-[#261116] text-zinc-400 hover:text-rose-400 border border-[#2c303d] hover:border-rose-800 rounded-none flex items-center justify-center cursor-pointer"
                        title="Delete Loan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Per-loan Repayment Bar (Total / Paid / Remaining) */}
                <div className="pt-2 border-t border-[#22252f] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-zinc-400">
                      Total: <strong className="text-white">{currencySymbol}{formatCash(loan.principalAmount)}</strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-emerald-400">
                        {isTaken ? 'Repaid' : 'Recovered'}: {currencySymbol}{formatCash(loan.paidAmount)} ({pctPaid}%)
                      </span>
                      <span className="text-amber-400">
                        Left: {currencySymbol}{formatCash(remaining)} ({pctLeft}%)
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-[#181b23] border border-[#2c303d] rounded-none overflow-hidden flex">
                    {pctPaid > 0 && (
                      <div className="h-full bg-emerald-500" style={{ width: `${pctPaid}%` }} />
                    )}
                    {pctLeft > 0 && (
                      <div className="h-full bg-amber-600" style={{ width: `${pctLeft}%` }} />
                    )}
                  </div>
                </div>

                {/* Expanded Payment History */}
                {isExpanded && loan.payments.length > 0 && (
                  <div className="pt-3 border-t border-[#22252f] space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
                      Payment History
                    </div>
                    <div className="divide-y divide-[#22252f] border border-[#22252f] bg-[#16181f]">
                      {loan.payments.map((p) => {
                        const w = wallets.find((wal) => wal.id === p.walletId);
                        return (
                          <div
                            key={p.id}
                            className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                          >
                            <div className="flex items-center gap-2 font-mono text-zinc-300">
                              <span className="text-emerald-400 font-bold">
                                {currencySymbol}{formatCash(p.amount)}
                              </span>
                              <span className="text-zinc-500">on</span>
                              <span>{formatDateDDMMYYYY(p.date)}</span>
                              {w && <span className="text-zinc-400">({w.name})</span>}
                            </div>
                            {p.note && <span className="text-[11px] text-zinc-400">{p.note}</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Record Payment / Repayment Modal */}
      {payingLoan && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4">
          <div className="bg-[#12141a] border border-[#2c303d] rounded-none w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-[#22252f] flex items-center justify-between bg-[#14161c]">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {payingLoan.direction === 'taken' ? 'Record Loan Repayment' : 'Receive Loan Payment'}
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {payingLoan.personName} — {payingLoan.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                className="p-1.5 text-zinc-400 hover:text-white bg-[#16181f] border border-[#2c303d]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="p-5 space-y-4">
              <div className="p-3 bg-[#16181f] border border-[#22252f] flex items-center justify-between text-xs">
                <span className="text-zinc-400">Remaining Balance:</span>
                <span className="font-mono font-bold text-white">
                  {currencySymbol}{formatCash(Math.max(0, payingLoan.principalAmount - payingLoan.paidAmount))}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-zinc-400">
                    Payment Amount ({currencySymbol.trim()})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPayAmount(
                          String(Math.max(1, Math.round((payingLoan.principalAmount - payingLoan.paidAmount) / 2)))
                        )
                      }
                      className="text-[10px] px-2 py-0.5 bg-[#181b23] border border-[#2c303d] text-zinc-300 hover:text-white cursor-pointer"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPayAmount(String(Math.max(0, payingLoan.principalAmount - payingLoan.paidAmount)))
                      }
                      className="text-[10px] px-2 py-0.5 bg-[#181b23] border border-[#2c303d] text-zinc-300 hover:text-white cursor-pointer"
                    >
                      Full
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, payingLoan.principalAmount - payingLoan.paidAmount)}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-9 bg-[#161821] text-white font-mono text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Payment Date (DD/MM/YYYY)
                </label>
                <DateInputDDMMYYYY
                  value={payDate}
                  onChange={setPayDate}
                  required
                  className="w-full h-9 bg-[#161821] text-white font-mono text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              </div>

              {wallets.length > 0 && (
                <div className="p-3 bg-[#16181f] border border-[#22252f] space-y-2.5">
                  <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={payAdjustWallet}
                      onChange={(e) => setPayAdjustWallet(e.target.checked)}
                      className="w-4 h-4 rounded-none border-[#2c303d] bg-[#12141a] accent-white cursor-pointer"
                    />
                    <span>
                      {payingLoan.direction === 'taken'
                        ? 'Deduct repayment from wallet & log transaction'
                        : 'Add recovered cash to wallet & log transaction'}
                    </span>
                  </label>

                  {payAdjustWallet && (
                    <select
                      value={payWalletId}
                      onChange={(e) => setPayWalletId(e.target.value)}
                      className="w-full h-9 bg-[#12141a] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.symbol}{formatCash(w.balance)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">Note (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Installment 1 / Bank transfer"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              </div>

              <div className="pt-2 border-t border-[#22252f] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingLoan(null)}
                  className="h-9 px-4 bg-[#181b23] hover:bg-[#20232e] text-zinc-300 border border-[#2c303d] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 text-xs font-semibold cursor-pointer"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
