'use client';

import React, { useState } from 'react';
import {
  Search,
  Filter,
  Download,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Tag,
  Coffee,
  Car,
  Laptop,
  Briefcase,
  Box,
  Receipt,
  Globe,
  FileText,
  ShoppingBag,
  Repeat,
  ChevronDown,
  Pencil,
  Camera,
  PlusCircle,
} from 'lucide-react';
import { Transaction, Category, Wallet } from '@/types';
import { formatDateTimeDDMMYYYY, formatCash, isIncomeTx } from '@/lib/formatters';
import { formatForeignAmount } from '@/lib/currencies';
import { ReceiptLightboxModal } from '@/components/modals/ReceiptLightboxModal';

interface TransactionsLedgerProps {
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  currencySymbol: string;
  title?: string;
  hideTitle?: boolean;
  onEditTransaction?: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onExportCSV: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

export const TransactionsLedger: React.FC<TransactionsLedgerProps> = ({
  transactions,
  categories,
  wallets,
  currencySymbol,
  title = 'Recent Activity',
  hideTitle = false,
  onEditTransaction,
  onDeleteTransaction,
  onExportCSV,
  searchQuery,
  setSearchQuery,
}) => {
  const [selectedType, setSelectedType] = useState<'all' | 'expense' | 'income' | 'transfer' | 'deposit'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewingReceiptTx, setViewingReceiptTx] = useState<Transaction | null>(null);

  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Coffee': return Coffee;
      case 'Car': return Car;
      case 'Laptop': return Laptop;
      case 'Briefcase': return Briefcase;
      case 'Box': return Box;
      case 'Zap':
      case 'Receipt': return Receipt;
      case 'Globe': return Globe;
      case 'FileText': return FileText;
      case 'ShoppingBag': return ShoppingBag;
      case 'Repeat': return Repeat;
      default: return Tag;
    }
  };

  const formatDateTime = (dateStr: string, timeStr: string) => {
    return formatDateTimeDDMMYYYY(dateStr, timeStr);
  };

  const filteredTransactions = transactions.filter((t) => {
    if (selectedType === 'income') {
      if (!isIncomeTx(t)) return false;
    } else if (selectedType !== 'all' && t.type !== selectedType) {
      return false;
    }
    if (selectedCategory !== 'all' && t.categoryId !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchTitle = t.title.toLowerCase().includes(query);
      const matchClient = t.clientOrPayer?.toLowerCase().includes(query);
      const matchNotes = t.notes?.toLowerCase().includes(query);
      const catName = categories.find((c) => c.id === t.categoryId)?.name.toLowerCase() || '';
      if (!matchTitle && !matchClient && !matchNotes && !catName.includes(query)) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="bg-[#12141a] border border-[#22252f] rounded-none overflow-hidden">
      {/* Table Header Controls */}
      <div className="p-4 sm:p-5 border-b border-[#22252f] flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className={`text-sm font-semibold text-white tracking-wide ${hideTitle ? 'sr-only' : ''}`}>{title}</h3>
            <span className="text-xs text-zinc-500 font-mono">
              ({filteredTransactions.length})
            </span>
          </div>

          {/* Export CSV button */}
          <button
            onClick={onExportCSV}
            className="flex items-center gap-1.5 bg-[#181b23] hover:bg-[#20242f] text-zinc-300 border border-[#2c303d] px-2.5 py-1.5 rounded-none text-xs font-medium transition-colors"
            title="Download CSV report"
          >
            <Download className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-[11px]">CSV</span>
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-full">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by title, client, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#181b23] text-xs text-zinc-200 placeholder-zinc-500 pl-8 pr-3 py-2 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 max-w-full">
            {/* Type Filter Buttons */}
            <div className="flex items-center bg-[#181b23] p-0.5 rounded-none border border-[#2c303d] text-xs overflow-x-auto max-w-full scrollbar-none shrink-0">
              <button
                onClick={() => setSelectedType('all')}
                className={`px-2.5 py-1.5 rounded-none transition-colors text-center shrink-0 whitespace-nowrap ${
                  selectedType === 'all' ? 'bg-[#232733] text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setSelectedType('expense')}
                className={`px-2.5 py-1.5 rounded-none transition-colors text-center shrink-0 whitespace-nowrap ${
                  selectedType === 'expense' ? 'bg-[#20232e] text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Spent
              </button>
              <button
                onClick={() => setSelectedType('income')}
                className={`px-2.5 py-1.5 rounded-none transition-colors text-center shrink-0 whitespace-nowrap ${
                  selectedType === 'income' ? 'bg-[#20232e] text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Received
              </button>
              <button
                onClick={() => setSelectedType('deposit')}
                className={`px-2.5 py-1.5 rounded-none transition-colors text-center shrink-0 whitespace-nowrap ${
                  selectedType === 'deposit' ? 'bg-[#241638] text-purple-300 font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Added
              </button>
              <button
                onClick={() => setSelectedType('transfer')}
                className={`px-2.5 py-1.5 rounded-none transition-colors text-center shrink-0 whitespace-nowrap ${
                  selectedType === 'transfer' ? 'bg-[#162d42] text-sky-300 font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Transfers
              </button>
            </div>

            {/* Category Dropdown */}
            <div className="relative shrink-0">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-[#181b23] text-xs text-zinc-300 border border-[#2c303d] px-3 py-2 rounded-none focus:outline-none focus:border-[#52596e] cursor-pointer appearance-none pr-7 max-w-[130px] sm:max-w-none truncate"
              >
                <option value="all">Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE VIEW (< md): Card List */}
      <div className="block md:hidden divide-y divide-white/[0.04]">
        {filteredTransactions.length === 0 ? (
          <div className="py-12 text-center text-zinc-500 text-xs">
            No transactions found.
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const cat = categories.find((c) => c.id === tx.categoryId);
            const wallet = wallets.find((w) => w.id === tx.walletId);
            const IconComponent = cat ? getCategoryIcon(cat.icon) : Tag;
            const isExpense = tx.type === 'expense';
            const isTransfer = tx.type === 'transfer';
            const isDeposit = tx.type === 'deposit';
            const destWallet = tx.toWalletId ? wallets.find((w) => w.id === tx.toWalletId) : null;

            return (
              <div
                key={tx.id}
                onClick={() => onEditTransaction && onEditTransaction(tx)}
                className="p-3.5 hover:bg-[#171922] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* Category / Icon Badge */}
                  <div
                    className="w-9 h-9 rounded-none flex items-center justify-center shrink-0 border bg-[#16181f]"
                    style={{
                      borderColor: cat?.color || '#52525b',
                      color: cat?.color || '#a1a1aa',
                    }}
                  >
                    <IconComponent className="w-4 h-4" />
                  </div>

                  {/* Title & Metadata */}
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-200 text-xs truncate group-hover:text-white transition-colors">{tx.title}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 mt-0.5">
                      {isTransfer && destWallet ? (
                        <span className="text-sky-300 font-medium">
                          {wallet?.name || 'Account'} → {destWallet.name}
                        </span>
                      ) : isDeposit ? (
                        tx.countInIncome ? (
                          <span className="text-emerald-400 font-medium">Added · In Income</span>
                        ) : (
                          <span className="text-purple-300 font-medium">Personal / Added Money</span>
                        )
                      ) : (
                        <span className="text-zinc-400 font-medium">{cat?.name || 'Uncategorized'}</span>
                      )}
                      <span>•</span>
                      <span>{formatDateTime(tx.date, tx.time)}</span>
                      {tx.frequency === 'monthly' && (
                        <>
                          <span>•</span>
                          <span className="text-zinc-400 font-mono">Monthly</span>
                        </>
                      )}
                      {tx.attachmentUrl && (
                        <>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingReceiptTx(tx);
                            }}
                            className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium hover:underline cursor-pointer"
                          >
                            <Camera className="w-3 h-3" />
                            <span>Receipt</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Amount and delete action */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className={`font-mono font-bold text-xs ${
                      isTransfer ? 'text-sky-300' : isDeposit ? 'text-purple-300' : isExpense ? 'text-zinc-200' : 'text-emerald-400'
                    }`}>
                      {isTransfer ? '' : isExpense ? '-' : '+'}{currencySymbol}{formatCash(tx.amount)}
                    </div>
                    {tx.originalCurrency && tx.originalCurrency !== 'PKR' && tx.originalAmount ? (
                      <div className="text-[10px] font-mono text-zinc-400">
                        {formatForeignAmount(tx.originalAmount, tx.originalCurrency)}
                      </div>
                    ) : (
                      <span className="text-[9px] font-mono text-zinc-500 uppercase">
                        {tx.token || wallet?.currency || 'PKR'}
                      </span>
                    )}
                  </div>

                  {onEditTransaction && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditTransaction(tx);
                      }}
                      className="p-1.5 text-zinc-500 hover:text-white rounded-none transition-colors cursor-pointer"
                      title="Edit transaction"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteTransaction(tx.id);
                    }}
                    className="p-1.5 text-zinc-600 hover:text-rose-400 rounded-none transition-colors cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DESKTOP VIEW (>= md): Full Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#22252f] text-[11px] font-medium text-zinc-400 bg-[#12141a]">
              <th className="py-3 px-5">Amount ({currencySymbol.trim()})</th>
              <th className="py-3 px-4">Token / Wallet</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Description</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Date & Time</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.03]">
            {filteredTransactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-zinc-500">
                  No transactions match your search or filters.
                </td>
              </tr>
            ) : (
              filteredTransactions.map((tx) => {
                const cat = categories.find((c) => c.id === tx.categoryId);
                const wallet = wallets.find((w) => w.id === tx.walletId);
                const IconComponent = cat ? getCategoryIcon(cat.icon) : Tag;
                const isExpense = tx.type === 'expense';
                const isTransfer = tx.type === 'transfer';
                const isDeposit = tx.type === 'deposit';
                const destWallet = tx.toWalletId ? wallets.find((w) => w.id === tx.toWalletId) : null;

                return (
                  <tr
                    key={tx.id}
                    onClick={() => onEditTransaction && onEditTransaction(tx)}
                    className="hover:bg-[#171922] transition-colors group cursor-pointer"
                  >
                    <td className="py-3.5 px-5 font-mono font-bold text-sm">
                      <div className="flex flex-col">
                        <span className={isTransfer ? 'text-sky-300' : isDeposit && !tx.countInIncome ? 'text-purple-300' : isExpense ? 'text-zinc-200' : 'text-emerald-400'}>
                          {isTransfer ? '' : isExpense ? '-' : '+'}{currencySymbol}{formatCash(tx.amount)}
                        </span>
                        {tx.originalCurrency && tx.originalCurrency !== 'PKR' && tx.originalAmount && (
                          <span className="text-[10px] text-zinc-400 font-normal">
                            {formatForeignAmount(tx.originalAmount, tx.originalCurrency)} (@ {tx.exchangeRate})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono">
                      {isTransfer && destWallet ? (
                        <span className="inline-flex items-center gap-1 text-sky-400 font-medium text-xs">
                          {wallet?.name || 'Account'} → {destWallet.name}
                        </span>
                      ) : isDeposit ? (
                        tx.countInIncome ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium text-xs">
                            <span className="w-1.5 h-1.5 rounded-none bg-emerald-400 shrink-0" />
                            Income (Added)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-purple-300 font-medium text-xs">
                            <span className="w-1.5 h-1.5 rounded-none bg-purple-400 shrink-0" />
                            Personal Inflow
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-zinc-400 text-xs">
                          <span className="w-1.5 h-1.5 rounded-none bg-zinc-500 shrink-0" />
                          {tx.token || wallet?.currency || 'PKR'}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        {isTransfer ? (
                          <span className="inline-flex items-center gap-1.5 text-sky-400 font-medium">
                            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
                            <span>Transfer</span>
                          </span>
                        ) : isDeposit ? (
                          tx.countInIncome ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                              <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Added (Income)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-purple-400 font-medium">
                              <PlusCircle className="w-3.5 h-3.5 text-purple-400" />
                              <span>Added Money</span>
                            </span>
                          )
                        ) : isExpense ? (
                          <span className="inline-flex items-center gap-1.5 text-rose-400 font-medium">
                            <ArrowDownLeft className="w-3.5 h-3.5 text-rose-400" />
                            <span>Spent</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Received</span>
                          </span>
                        )}
                        {tx.frequency === 'monthly' && (
                          <span className="text-[10px] text-zinc-500 font-mono">
                            (Monthly)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-200 group-hover:text-white transition-colors">{tx.title}</span>
                        {tx.attachmentUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingReceiptTx(tx);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-medium transition-colors cursor-pointer"
                            title="View attached receipt / bill photo"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Receipt</span>
                          </button>
                        )}
                      </div>
                      {tx.clientOrPayer && (
                        <div className="text-[10px] text-zinc-500">Client: {tx.clientOrPayer}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                        <span className="w-1.5 h-1.5 rounded-none shrink-0" style={{ backgroundColor: cat?.color || '#71717a' }} />
                        <IconComponent className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate max-w-[140px]">{cat?.name || 'Uncategorized'}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-400 font-mono text-[11px]">
                      {formatDateTime(tx.date, tx.time)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        {onEditTransaction && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditTransaction(tx);
                            }}
                            className="p-1.5 text-zinc-400 hover:text-white hover:bg-[#20232e] border border-transparent hover:border-[#2c303d] rounded-none transition-colors cursor-pointer"
                            title="Edit transaction"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTransaction(tx.id);
                          }}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-[#261116] border border-transparent hover:border-rose-800 rounded-none transition-colors cursor-pointer"
                          title="Delete transaction"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Receipt Photo Lightbox Modal */}
      <ReceiptLightboxModal
        isOpen={!!viewingReceiptTx}
        transaction={viewingReceiptTx}
        currencySymbol={currencySymbol}
        onClose={() => setViewingReceiptTx(null)}
      />
    </div>
  );
};
