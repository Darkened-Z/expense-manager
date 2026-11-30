'use client';

import React, { useState, useEffect } from 'react';
import { X, ArrowDownLeft, ArrowUpRight, Wallet as WalletIcon } from 'lucide-react';
import { LoanDirection, LoanRecord, Wallet } from '@/types';
import { DateInputDDMMYYYY } from '@/components/ui/DateInputDDMMYYYY';

interface AddLoanModalProps {
  isOpen: boolean;
  initialDirection?: LoanDirection;
  loanToEdit?: LoanRecord | null;
  wallets: Wallet[];
  currencySymbol: string;
  onClose: () => void;
  onSubmit: (data: {
    direction: LoanDirection;
    personName: string;
    personPhone?: string;
    title: string;
    principalAmount: number;
    takenOrGivenDate: string;
    dueDate?: string;
    walletId?: string;
    affectWalletOnCreate?: boolean;
    notes?: string;
  }) => void;
  onUpdate?: (id: string, updates: Partial<LoanRecord>) => void;
}

export const AddLoanModal: React.FC<AddLoanModalProps> = ({
  isOpen,
  initialDirection = 'taken',
  loanToEdit,
  wallets,
  currencySymbol,
  onClose,
  onSubmit,
  onUpdate,
}) => {
  const [direction, setDirection] = useState<LoanDirection>(initialDirection);
  const [personName, setPersonName] = useState('');
  const [personPhone, setPersonPhone] = useState('');
  const [title, setTitle] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [takenOrGivenDate, setTakenOrGivenDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [walletId, setWalletId] = useState(wallets[0]?.id || '');
  const [affectWalletOnCreate, setAffectWalletOnCreate] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (loanToEdit) {
      setDirection(loanToEdit.direction);
      setPersonName(loanToEdit.personName);
      setPersonPhone(loanToEdit.personPhone || '');
      setTitle(loanToEdit.title);
      setPrincipalAmount(String(loanToEdit.principalAmount));
      setTakenOrGivenDate(loanToEdit.takenOrGivenDate);
      setDueDate(loanToEdit.dueDate || '');
      setWalletId(loanToEdit.walletId || wallets[0]?.id || '');
      setAffectWalletOnCreate(Boolean(loanToEdit.affectWalletOnCreate));
      setNotes(loanToEdit.notes || '');
    } else {
      setDirection(initialDirection);
      setPersonName('');
      setPersonPhone('');
      setTitle('');
      setPrincipalAmount('');
      setTakenOrGivenDate(new Date().toISOString().split('T')[0]);
      setDueDate('');
      setWalletId(wallets[0]?.id || '');
      setAffectWalletOnCreate(true);
      setNotes('');
    }
  }, [isOpen, initialDirection, loanToEdit, wallets]);

  if (!isOpen) return null;

  const isTaken = direction === 'taken';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Math.round(parseFloat(principalAmount));
    if (!personName.trim()) {
      setError(isTaken ? 'Enter the lender name.' : 'Enter the borrower name.');
      return;
    }
    if (!title.trim()) {
      setError('Enter a loan title or purpose.');
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid loan amount greater than 0.');
      return;
    }

    if (loanToEdit && onUpdate) {
      onUpdate(loanToEdit.id, {
        direction,
        personName: personName.trim(),
        personPhone: personPhone.trim() || undefined,
        title: title.trim(),
        principalAmount: parsedAmount,
        takenOrGivenDate,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
      return;
    }

    onSubmit({
      direction,
      personName: personName.trim(),
      personPhone: personPhone.trim() || undefined,
      title: title.trim(),
      principalAmount: parsedAmount,
      takenOrGivenDate,
      dueDate: dueDate || undefined,
      walletId: walletId || undefined,
      affectWalletOnCreate,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#12141a] border border-[#2c303d] rounded-none w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-[#22252f] flex items-center justify-between bg-[#14161c]">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              {loanToEdit ? 'Edit Loan Record' : isTaken ? 'Add Loan Taken (Borrowed)' : 'Add Loan Given (Lent)'}
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {isTaken
                ? 'Money you borrowed and need to repay'
                : 'Money you lent to someone that will be paid back'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white bg-[#16181f] border border-[#2c303d] rounded-none cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {!loanToEdit && (
            <div className="grid grid-cols-2 bg-[#16181f] p-1 border border-[#2c303d] rounded-none">
              <button
                type="button"
                onClick={() => setDirection('taken')}
                className={`h-9 text-xs font-semibold rounded-none flex items-center justify-center gap-1.5 cursor-pointer border ${
                  direction === 'taken'
                    ? 'bg-[#261116] text-rose-300 border-rose-800'
                    : 'text-zinc-400 hover:text-zinc-200 border-transparent'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Loan Taken (You Owe)</span>
              </button>
              <button
                type="button"
                onClick={() => setDirection('given')}
                className={`h-9 text-xs font-semibold rounded-none flex items-center justify-center gap-1.5 cursor-pointer border ${
                  direction === 'given'
                    ? 'bg-[#0d241b] text-emerald-300 border-emerald-800'
                    : 'text-zinc-400 hover:text-zinc-200 border-transparent'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Loan Given (Owed to You)</span>
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 bg-[#261116] border border-rose-800 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isTaken ? 'Lender Name *' : 'Borrower Name *'}
              </label>
              <input
                type="text"
                required
                placeholder={isTaken ? 'e.g. Bilal / Bank' : 'e.g. Ahmed / Friend'}
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                WhatsApp / Phone (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. 03001234567"
                value={personPhone}
                onChange={(e) => setPersonPhone(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Loan Purpose / Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Emergency medical / Business capital"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Principal Amount ({currencySymbol.trim()}) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                placeholder="e.g. 50000"
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white font-mono text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isTaken ? 'Date Taken (DD/MM/YYYY)' : 'Date Given (DD/MM/YYYY)'}
              </label>
              <DateInputDDMMYYYY
                value={takenOrGivenDate}
                onChange={setTakenOrGivenDate}
                required
                className="w-full h-9 bg-[#161821] text-white font-mono text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Due / Return Date (Optional, DD/MM/YYYY)
              </label>
              <DateInputDDMMYYYY
                value={dueDate}
                onChange={setDueDate}
                className="w-full h-9 bg-[#161821] text-white font-mono text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          {!loanToEdit && wallets.length > 0 && (
            <div className="p-3 bg-[#16181f] border border-[#22252f] space-y-2.5">
              <label className="flex items-start gap-2.5 text-xs text-zinc-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={affectWalletOnCreate}
                  onChange={(e) => setAffectWalletOnCreate(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded-none border-[#2c303d] bg-[#12141a] accent-white cursor-pointer shrink-0"
                />
                <span>
                  <strong className="text-white block">
                    {isTaken ? 'Add this loan amount to wallet balance' : 'Deduct this loan amount from wallet balance'}
                  </strong>
                  <span className="text-[11px] text-zinc-400">
                    Uncheck if logging an older pre-existing loan whose cash already moved earlier.
                  </span>
                </span>
              </label>

              {affectWalletOnCreate && (
                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-1 flex items-center gap-1.5">
                    <WalletIcon className="w-3 h-3" />
                    <span>{isTaken ? 'Deposit Into Wallet' : 'Disburse From Wallet'}</span>
                  </label>
                  <select
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="w-full h-9 bg-[#12141a] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.symbol}{Math.round(w.balance).toLocaleString('en-US')})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">Notes / Terms</label>
            <textarea
              rows={2}
              placeholder="Optional agreement terms or notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-[#161821] text-white text-xs p-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
          </div>

          <div className="pt-2 border-t border-[#22252f] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 bg-[#181b23] hover:bg-[#20232e] text-zinc-300 border border-[#2c303d] text-xs font-medium rounded-none cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 text-xs font-semibold rounded-none cursor-pointer"
            >
              {loanToEdit ? 'Save Changes' : isTaken ? 'Save Loan Taken' : 'Save Loan Given'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
