import { Transaction, PaymentReminder, Category, Wallet, AppSettings, PaymentReminderStatus, SavingsGoal, SimpleSaving, LoanRecord, LoanStatus, LoanPayment, Person, PersonRole } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS, DEFAULT_SETTINGS, INITIAL_REMINDERS, INITIAL_TRANSACTIONS, INITIAL_SAVINGS_GOALS } from './constants';
import { formatDateDDMMYYYY } from './formatters';
import {
  getPersonAllNames,
  loanMatchesPerson,
  reminderMatchesPerson,
  textMatchesPersonName,
  transactionMatchesPerson,
} from './people-utils';

const KEYS = {
  TRANSACTIONS: 'expense_manager_txs_v5',
  REMINDERS: 'expense_manager_reminders_v5',
  CATEGORIES: 'expense_manager_cats_v5',
  WALLETS: 'expense_manager_wallets_v5',
  SAVINGS: 'expense_manager_savings_v5',
  SIMPLE_SAVINGS: 'expense_manager_simple_savings_v5',
  LOANS: 'expense_manager_loans_v5',
  PEOPLE: 'expense_manager_people_v5',
  SETTINGS: 'expense_manager_settings_v5',
  IS_LOCKED: 'expense_manager_session_locked',
  UNLOCKED_HASH: 'expense_manager_unlocked_hash',
  LAST_ACTIVE_TIME: 'expense_manager_last_active_time',
  SYNC_PASSKEY: 'expense_manager_sync_passkey',
  LAST_SYNC: 'expense_manager_last_sync_time',
  LAST_UPDATE: 'expense_manager_last_update_time',
  TOMBSTONES: 'expense_manager_tombstones_v1',
};

// Automatic one-time wipe of old legacy sample data (v1..v4)
if (typeof window !== 'undefined') {
  try {
    const purgeDone = localStorage.getItem('expense_manager_v5_purged');
    if (!purgeDone) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.includes('_txs_v') ||
            k.includes('_reminders_v') ||
            k.includes('_savings_v') ||
            k.includes('_wallets_v') ||
            k.includes('_cats_v')) &&
          !k.includes('_v5')
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      localStorage.setItem('expense_manager_v5_purged', 'true');
    }
  } catch {
    // Ignore storage errors
  }
}

// Reliable pure JS SHA-256 implementation as fallback when Web Crypto API is unavailable (e.g. non-HTTPS IP on mobile Chrome)
function sha256Pure(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }
  
  const maxWord = Math.pow(2, 32);
  let i = 0;
  let j = 0;
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;
  
  let hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  ascii += '\x80';
  while (ascii.length % 64 - 56) ascii += '\x00';
  for (i = 0; i < ascii.length; i++) {
    j = ascii.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << ((3 - i) % 4) * 8;
  }
  words[words.length] = ((asciiBitLength / maxWord) | 0);
  words[words.length] = asciiBitLength;
  
  for (j = 0; j < words.length;) {
    const w = words.slice(j, j += 16);
    const oldHash = hash;
    hash = hash.slice(0, 8);
    
    for (i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0
        );
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      
      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }
    
    for (i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }
  
  for (i = 0; i < 8; i++) {
    for (let b = 3; b >= 0; b--) {
      const byte = (hash[i] >> (8 * b)) & 255;
      result += (byte < 16 ? '0' : '') + byte.toString(16);
    }
  }
  return result;
}

export async function hashPasscode(passcode: string): Promise<string> {
  const salted = passcode + '_expense_salt_2026';
  try {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(salted);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  return sha256Pure(salted);
}

function newSeriesId(): string {
  return 'ser-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
}

function tombstoneKey(collection: string, id: string): string {
  return `${collection}:${id}`;
}

// Per-record change detection so two devices can merge instead of overwriting.
// updatedAt is excluded from the comparison, otherwise every save looks dirty.
function sameRecord(a: Record<string, any>, b: Record<string, any>): boolean {
  const strip = (value: Record<string, any>) => {
    const { updatedAt: _ignored, ...rest } = value;
    return JSON.stringify(rest);
  };
  return strip(a) === strip(b);
}

export function computeReminderStatus(dueDateStr: string, currentStatus: PaymentReminderStatus): PaymentReminderStatus {
  if (currentStatus === 'collected') return 'collected';
  if (currentStatus === 'ended') return 'ended';

  const todayStr = new Date().toISOString().split('T')[0];
  const due = new Date(dueDateStr + 'T00:00:00');
  const today = new Date(todayStr + 'T00:00:00');

  const diffTime = due.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) return 'due_today';
  return 'pending';
}

export const StorageService = {
  markLocalUpdate(): string {
    if (typeof window === 'undefined') return new Date().toISOString();
    const now = new Date().toISOString();
    localStorage.setItem(KEYS.LAST_UPDATE, now);
    return now;
  },

  getLastUpdateTime(): string {
    if (typeof window === 'undefined') return '1970-01-01T00:00:00.000Z';
    return localStorage.getItem(KEYS.LAST_UPDATE) || '1970-01-01T00:00:00.000Z';
  },

  setLastUpdateTime(timeStr: string): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.LAST_UPDATE, timeStr);
  },

  // --- Deletion tracking (so a second device can't resurrect deleted records) ---
  getTombstones(): Record<string, string> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem(KEYS.TOMBSTONES);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  saveTombstones(map: Record<string, string>): void {
    if (typeof window === 'undefined') return;
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const pruned: Record<string, string> = {};
    for (const [key, at] of Object.entries(map)) {
      const parsed = new Date(at).getTime();
      if (Number.isFinite(parsed) && parsed >= cutoff) pruned[key] = at;
    }
    localStorage.setItem(KEYS.TOMBSTONES, JSON.stringify(pruned));
  },

  // Stamps every new or changed record with updatedAt and records the ids that
  // disappeared. Runs on the normal save path, so every mutation is covered.
  stampCollection<T extends { id: string; updatedAt?: string }>(
    collection: string,
    incoming: T[],
    previous: T[]
  ): T[] {
    const now = new Date().toISOString();
    const previousById = new Map(previous.map((item) => [item.id, item]));
    const tombstones = this.getTombstones();
    let tombstonesDirty = false;

    const stamped = incoming.map((item) => {
      const old = previousById.get(item.id);
      if (!old) return { ...item, updatedAt: item.updatedAt || now };
      if (sameRecord(old, item)) return item;
      return { ...item, updatedAt: now };
    });

    const incomingIds = new Set(incoming.map((item) => item.id));
    for (const old of previous) {
      if (incomingIds.has(old.id)) continue;
      tombstones[tombstoneKey(collection, old.id)] = now;
      tombstonesDirty = true;
    }

    if (tombstonesDirty) this.saveTombstones(tombstones);
    return stamped;
  },

  applyTombstones<T extends { id: string; updatedAt?: string; createdAt?: string }>(
    collection: string,
    items: T[]
  ): T[] {
    const tombstones = this.getTombstones();
    if (Object.keys(tombstones).length === 0) return items;
    return items.filter((item) => {
      const deletedAt = tombstones[tombstoneKey(collection, item.id)];
      if (!deletedAt) return true;
      const version = new Date(item.updatedAt || item.createdAt || 0).getTime();
      return new Date(deletedAt).getTime() < version;
    });
  },

  recordTombstonesForRemoved(collection: string, previous: Array<{ id: string }>): void {
    if (typeof window === 'undefined' || previous.length === 0) return;
    const now = new Date().toISOString();
    const tombstones = this.getTombstones();
    for (const item of previous) tombstones[tombstoneKey(collection, item.id)] = now;
    this.saveTombstones(tombstones);
  },

  // --- Transactions ---
  getTransactions(): Transaction[] {
    if (typeof window === 'undefined') return INITIAL_TRANSACTIONS;
    const raw = localStorage.getItem(KEYS.TRANSACTIONS);
    if (!raw) {
      localStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
      return INITIAL_TRANSACTIONS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_TRANSACTIONS;
    }
  },

  saveTransactions(txs: Transaction[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('transactions', txs, this.getTransactions());
    localStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addTransaction(tx: Omit<Transaction, 'id' | 'createdAt'>): Transaction {
    const txs = this.getTransactions();
    const newTx: Transaction = {
      ...tx,
      id: 'tx-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      createdAt: new Date().toISOString(),
    };
    const updated = [newTx, ...txs];
    this.saveTransactions(updated);
    if (tx.type === 'transfer' && tx.toWalletId) {
      this.updateWalletBalance(tx.walletId, -tx.amount);
      this.updateWalletBalance(tx.toWalletId, tx.amount);
    } else {
      this.updateWalletBalance(tx.walletId, (tx.type === 'income' || tx.type === 'deposit') ? tx.amount : -tx.amount);
    }
    return newTx;
  },

  addTransfer(data: {
    fromWalletId: string;
    toWalletId: string;
    amount: number;
    date: string;
    time?: string;
    notes?: string;
  }): Transaction {
    const fromWallet = this.getWallets().find(w => w.id === data.fromWalletId);
    const toWallet = this.getWallets().find(w => w.id === data.toWalletId);
    const fromName = fromWallet?.name || 'Account';
    const toName = toWallet?.name || 'Account';

    return this.addTransaction({
      amount: data.amount,
      type: 'transfer',
      title: `Transfer: ${fromName} → ${toName}`,
      categoryId: 'cat-transfer',
      walletId: data.fromWalletId,
      toWalletId: data.toWalletId,
      date: data.date,
      time: data.time || new Date().toTimeString().slice(0, 5),
      notes: data.notes || `Transferred from ${fromName} to ${toName}`,
      token: fromWallet?.currency || 'PKR',
    });
  },

  deleteTransaction(id: string): void {
    const txs = this.getTransactions();
    const target = txs.find(t => t.id === id);
    if (target) {
      if (target.type === 'transfer' && target.toWalletId) {
        this.updateWalletBalance(target.walletId, target.amount);
        this.updateWalletBalance(target.toWalletId, -target.amount);
      } else {
        this.updateWalletBalance(target.walletId, (target.type === 'income' || target.type === 'deposit') ? -target.amount : target.amount);
      }
    }
    const filtered = txs.filter(t => t.id !== id);
    this.saveTransactions(filtered);
  },

  updateTransaction(id: string, updates: Partial<Transaction>): void {
    const txs = this.getTransactions();
    const existing = txs.find(t => t.id === id);
    if (!existing) return;

    // Revert existing balance impact
    if (existing.type === 'transfer' && existing.toWalletId) {
      this.updateWalletBalance(existing.walletId, existing.amount);
      this.updateWalletBalance(existing.toWalletId, -existing.amount);
    } else {
      this.updateWalletBalance(existing.walletId, (existing.type === 'income' || existing.type === 'deposit') ? -existing.amount : existing.amount);
    }

    // Prepare updated object
    const updatedTx: Transaction = { ...existing, ...updates };

    // Apply new balance impact
    if (updatedTx.type === 'transfer' && updatedTx.toWalletId) {
      this.updateWalletBalance(updatedTx.walletId, -updatedTx.amount);
      this.updateWalletBalance(updatedTx.toWalletId, updatedTx.amount);
    } else {
      this.updateWalletBalance(updatedTx.walletId, (updatedTx.type === 'income' || updatedTx.type === 'deposit') ? updatedTx.amount : -updatedTx.amount);
    }

    const updated = txs.map(t => (t.id === id ? updatedTx : t));
    this.saveTransactions(updated);
  },

  // --- Payment Reminders ---
  getReminders(): PaymentReminder[] {
    if (typeof window === 'undefined') return INITIAL_REMINDERS;
    const raw = localStorage.getItem(KEYS.REMINDERS);
    let list: PaymentReminder[] = [];
    if (!raw) {
      list = INITIAL_REMINDERS;
    } else {
      try {
        list = JSON.parse(raw);
      } catch {
        list = INITIAL_REMINDERS;
      }
    }

    return list.map(rem => ({
      ...rem,
      status: computeReminderStatus(rem.dueDate, rem.status),
    }));
  },

  saveReminders(reminders: PaymentReminder[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('reminders', reminders, this.getReminders());
    localStorage.setItem(KEYS.REMINDERS, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addReminder(rem: Omit<PaymentReminder, 'id' | 'status'>): PaymentReminder {
    const reminders = this.getReminders();
    const status = computeReminderStatus(rem.dueDate, 'pending');
    const newRem: PaymentReminder = {
      ...rem,
      id: 'rem-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      seriesId: rem.seriesId || (rem.frequency === 'monthly' ? newSeriesId() : undefined),
      status,
    };
    const updated = [newRem, ...reminders];
    this.saveReminders(updated);
    return newRem;
  },

  updateReminder(id: string, updates: Partial<PaymentReminder>): void {
    const reminders = this.getReminders();
    const existing = reminders.find(r => r.id === id);
    if (!existing) return;

    const isSettled = existing.status === 'collected';

    // A settled cycle is history. Money fields stay frozen so past totals and the
    // linked transaction are never silently rewritten by a rate change.
    const safeUpdates: Partial<PaymentReminder> = { ...updates };
    if (isSettled) {
      delete safeUpdates.amount;
      delete safeUpdates.fixedAmount;
      delete safeUpdates.variableAmount;
      delete safeUpdates.originalAmount;
      delete safeUpdates.originalFixedAmount;
      delete safeUpdates.originalVariableAmount;
      delete safeUpdates.originalCurrency;
      delete safeUpdates.exchangeRate;
    }

    const newDueDate = safeUpdates.dueDate || existing.dueDate;
    const newStatus = isSettled
      ? 'collected'
      : computeReminderStatus(newDueDate, safeUpdates.status || existing.status);

    const updatedReminder: PaymentReminder = {
      ...existing,
      ...safeUpdates,
      status: newStatus,
    };

    // Cosmetic details of an already collected entry can follow the edit, but its money cannot.
    if (isSettled && existing.collectedTransactionId) {
      const txUpdates: Partial<Transaction> = {};
      if (updates.projectTitle !== undefined || updates.clientName !== undefined) {
        const isPayable = (updates.type || existing.type) === 'payable';
        const client = updates.clientName || existing.clientName;
        const project = updates.projectTitle || existing.projectTitle;
        txUpdates.title = isPayable
          ? `Payment Paid: ${client} (${project})`
          : `Client Payment: ${client} - ${project}`;
        txUpdates.clientOrPayer = client;
      }
      if (updates.personId !== undefined) {
        txUpdates.personId = updates.personId;
      }
      if (updates.frequency !== undefined) {
        txUpdates.frequency = updates.frequency;
      }
      if (Object.keys(txUpdates).length > 0) {
        this.updateTransaction(existing.collectedTransactionId, txUpdates);
      }
    }

    const updated = reminders.map(r => (r.id === id ? updatedReminder : r));

    const amountChanged = updates.amount !== undefined && updates.amount !== existing.amount;
    if (isSettled && amountChanged) {
      this.applyRateToUpcomingCycle(updated, updatedReminder, updates);
    }

    this.saveReminders(updated);
  },

  // A new rate on a settled recurring cycle lands on the next open cycle of the same series,
  // so history keeps the old amount and upcoming payments use the new one.
  applyRateToUpcomingCycle(
    list: PaymentReminder[],
    settled: PaymentReminder,
    updates: Partial<PaymentReminder>
  ): void {
    if (settled.frequency !== 'monthly' || settled.amountType === 'variable') return;

    const inSameSeries = (r: PaymentReminder) =>
      r.id !== settled.id &&
      r.status !== 'collected' &&
      r.status !== 'ended' &&
      r.frequency === 'monthly' &&
      (settled.seriesId
        ? r.seriesId === settled.seriesId
        : r.type === settled.type &&
          r.clientName === settled.clientName &&
          r.projectTitle === settled.projectTitle);

    const upcoming = list
      .filter(inSameSeries)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    if (!upcoming) return;

    const idx = list.findIndex(r => r.id === upcoming.id);
    if (idx === -1) return;

    const next: PaymentReminder = { ...upcoming };
    if (updates.amount !== undefined) next.amount = updates.amount;
    if (updates.fixedAmount !== undefined) next.fixedAmount = updates.fixedAmount;
    if (updates.variableAmount !== undefined) next.variableAmount = updates.variableAmount;
    if (updates.originalAmount !== undefined) next.originalAmount = updates.originalAmount;
    if (updates.originalFixedAmount !== undefined) next.originalFixedAmount = updates.originalFixedAmount;
    if (updates.originalVariableAmount !== undefined) next.originalVariableAmount = updates.originalVariableAmount;
    if (updates.originalCurrency !== undefined) next.originalCurrency = updates.originalCurrency;
    if (updates.exchangeRate !== undefined) next.exchangeRate = updates.exchangeRate;
    if (!next.seriesId && settled.seriesId) next.seriesId = settled.seriesId;

    list[idx] = next;
  },

  collectPayment(
    reminderId: string,
    walletId: string,
    overrideAmounts?: {
      amountPKR: number;
      variableAmountPKR?: number;
      originalAmount?: number;
      originalVariableAmount?: number;
    }
  ): void {
    const reminders = this.getReminders();
    const rem = reminders.find(r => r.id === reminderId);
    if (!rem) return;

    const seriesId = rem.seriesId || (rem.frequency === 'monthly' ? newSeriesId() : undefined);

    const finalAmount = overrideAmounts ? Math.round(overrideAmounts.amountPKR) : rem.amount;
    if (isNaN(finalAmount) || finalAmount <= 0) return;

    const finalVariablePKR =
      overrideAmounts?.variableAmountPKR !== undefined
        ? Math.round(overrideAmounts.variableAmountPKR)
        : rem.variableAmount;
    const finalOriginalAmount =
      overrideAmounts?.originalAmount !== undefined
        ? overrideAmounts.originalAmount
        : rem.originalAmount;
    const finalOriginalVariable =
      overrideAmounts?.originalVariableAmount !== undefined
        ? overrideAmounts.originalVariableAmount
        : rem.originalVariableAmount;

    const todayStr = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toTimeString().slice(0, 5);

    // Cash transactions always record on the actual day collected/paid
    // so income, expenses, and cash surplus match your live wallet balance
    const isPayable = rem.type === 'payable';
    const resolvedCatId = isPayable
      ? (rem.categoryId || 'cat-utilities')
      : (rem.categoryId || 'inc-freelance');

    const breakdownTag =
      rem.amountType === 'hybrid'
        ? ` [Fixed: ${rem.fixedAmount || 0} + Variable: ${finalVariablePKR || 0}]`
        : rem.amountType === 'variable'
        ? ` [Variable Cycle]`
        : '';

    const tx = this.addTransaction({
      amount: finalAmount,
      type: isPayable ? 'expense' : 'income',
      title: isPayable
        ? `Payment Paid: ${rem.clientName} (${rem.projectTitle})`
        : `Client Payment: ${rem.clientName} - ${rem.projectTitle}`,
      clientOrPayer: rem.clientName,
      personId: rem.personId,
      categoryId: resolvedCatId,
      walletId: walletId,
      date: todayStr,
      time: nowTime,
      token: rem.token || 'PKR',
      notes: isPayable
        ? `Settled expense for ${rem.clientName}.${breakdownTag} ${rem.notes || ''}`.trim()
        : `Settled Invoice #${rem.invoiceNumber || 'N/A'}.${breakdownTag} ${rem.notes || ''}`.trim(),
      reminderId: rem.id,
      frequency: rem.frequency,
      originalAmount: finalOriginalAmount,
      originalCurrency: rem.originalCurrency,
      exchangeRate: rem.exchangeRate,
    });

    this.updateReminder(reminderId, {
      status: 'collected',
      collectedAt: todayStr,
      collectedWalletId: walletId,
      collectedTransactionId: tx.id,
      amount: finalAmount,
      variableAmount: finalVariablePKR,
      originalAmount: finalOriginalAmount,
      originalVariableAmount: finalOriginalVariable,
      seriesId,
    });

    // Auto-Renew Monthly Retainers & Subscriptions
    // Automatically schedules the next month's payment cycle so recurring income/expenses never get missed
    if (rem.frequency === 'monthly' && rem.autoRenew !== false) {
      const [year, month, day] = rem.dueDate.split('-').map(Number);
      let nextYear = year;
      let nextMonth = month + 1;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      const daysInNextMonth = new Date(nextYear, nextMonth, 0).getDate();
      const targetDay = Math.min(day, daysInNextMonth);
      const mm = nextMonth < 10 ? `0${nextMonth}` : `${nextMonth}`;
      const dd = targetDay < 10 ? `0${targetDay}` : `${targetDay}`;
      const nextDueDate = `${nextYear}-${mm}-${dd}`;

      const nextDueObj = new Date(nextDueDate + 'T00:00:00');
      nextDueObj.setDate(nextDueObj.getDate() - 2);
      const nextReminderDate = nextDueObj.toISOString().split('T')[0];

      const isForeign = Boolean(rem.originalCurrency && rem.originalCurrency !== 'PKR');
      let nextAmountPKR = rem.amount;
      let nextFixedPKR = rem.fixedAmount;
      let nextVarPKR = rem.variableAmount;
      let nextOrigAmount = rem.originalAmount;
      let nextOrigFixed = rem.originalFixedAmount;
      let nextOrigVar = rem.originalVariableAmount;

      if (rem.amountType === 'hybrid') {
        nextFixedPKR = rem.fixedAmount || 0;
        nextVarPKR = 0;
        nextAmountPKR = nextFixedPKR;
        nextOrigFixed = isForeign ? rem.originalFixedAmount : undefined;
        nextOrigVar = isForeign ? 0 : undefined;
        nextOrigAmount = isForeign ? nextOrigFixed : undefined;
      } else if (rem.amountType === 'variable') {
        nextFixedPKR = 0;
        nextVarPKR = 0;
        nextAmountPKR = 0;
        nextOrigFixed = undefined;
        nextOrigVar = isForeign ? 0 : undefined;
        nextOrigAmount = isForeign ? 0 : undefined;
      }

      this.addReminder({
        type: rem.type,
        clientName: rem.clientName,
        personId: rem.personId,
        clientEmail: rem.clientEmail,
        clientPhone: rem.clientPhone,
        projectTitle: rem.projectTitle,
        invoiceNumber: rem.invoiceNumber,
        amount: nextAmountPKR,
        amountType: rem.amountType || 'fixed',
        fixedAmount: nextFixedPKR,
        variableAmount: nextVarPKR,
        currency: rem.currency || 'PKR',
        token: rem.token || rem.currency || 'PKR',
        categoryId: rem.categoryId,
        invoiceDate: todayStr,
        dueDate: nextDueDate,
        reminderDate: nextReminderDate,
        frequency: 'monthly',
        autoRenew: true,
        seriesId,
        originalAmount: nextOrigAmount,
        originalFixedAmount: nextOrigFixed,
        originalVariableAmount: nextOrigVar,
        originalCurrency: rem.originalCurrency,
        exchangeRate: rem.exchangeRate,
        notes: rem.notes,
      });
    }
  },

  deleteReminder(id: string): void {
    const reminders = this.getReminders();
    this.saveReminders(reminders.filter(r => r.id !== id));
  },

  // Migrate existing collected reminders whose due date is in the future
  syncFutureCollectedDates(): void {
    if (typeof window === 'undefined') return;
    try {
      const reminders = this.getReminders();
      const txs = this.getTransactions();
      const todayStr = new Date().toISOString().split('T')[0];
      let modifiedReminders = false;
      let modifiedTxs = false;

      // Clean up any previously auto-spawned '-R' reminders that are not collected
      const initialCount = reminders.length;
      let updatedReminders = reminders.filter(
        r => !(r.status !== 'collected' && r.invoiceNumber && r.invoiceNumber.endsWith('-R'))
      );
      if (updatedReminders.length !== initialCount) {
        modifiedReminders = true;
      }

      // If any collected reminder had its collectedAt pushed into the future, bring it to today
      updatedReminders = updatedReminders.map(r => {
        if (r.status === 'collected' && r.collectedAt && r.collectedAt > todayStr) {
          modifiedReminders = true;
          return { ...r, collectedAt: todayStr };
        }
        return r;
      });

      // Migrate linked transactions that were pushed to future dates back to today
      // so early collected income / paid expenses appear in current month calculations
      const updatedTxs = txs.map(t => {
        if (t.reminderId && t.date > todayStr) {
          modifiedTxs = true;
          return { ...t, date: todayStr };
        }
        return t;
      });

      if (modifiedReminders) {
        this.saveReminders(updatedReminders);
      }
      if (modifiedTxs) {
        this.saveTransactions(updatedTxs);
      }
    } catch {
      // ignore
    }
  },

  // --- Categories & Income Sources ---
  getCategories(): Category[] {
    if (typeof window === 'undefined') return DEFAULT_CATEGORIES;
    const raw = localStorage.getItem(KEYS.CATEGORIES);
    if (!raw) {
      localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
      return DEFAULT_CATEGORIES;
    }
    try {
      const parsed: Category[] = JSON.parse(raw);
      let modified = false;
      const defaultMap = new Map(DEFAULT_CATEGORIES.map(d => [d.id, d.color]));
      let updated = parsed.map(c => {
        // If it was forced to monochrome gray in the previous step, restore its basic clean color
        if ((c.color === '#71717a' || c.color === '#a1a1aa') && defaultMap.has(c.id)) {
          modified = true;
          return { ...c, color: defaultMap.get(c.id)! };
        }
        return c;
      });
      if (!updated.some(c => c.id === 'cat-transfer')) {
        const transferDef = DEFAULT_CATEGORIES.find(d => d.id === 'cat-transfer');
        if (transferDef) {
          updated.push(transferDef);
          modified = true;
        }
      }
      if (!updated.some(c => c.id === 'cat-deposit')) {
        const depositDef = DEFAULT_CATEGORIES.find(d => d.id === 'cat-deposit');
        if (depositDef) {
          updated.push(depositDef);
          modified = true;
        }
      }

      // Clean up any legacy auto-synced payable categories so daily expense categories remain pure
      if (updated.some(c => c.id.startsWith('cat-payable-'))) {
        updated = updated.filter(c => !c.id.startsWith('cat-payable-'));
        modified = true;
      }

      if (modified) {
        localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(updated));
      }
      return updated;
    } catch {
      return DEFAULT_CATEGORIES;
    }
  },

  saveCategories(cats: Category[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('categories', cats, this.getCategories());
    localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addCategory(cat: Omit<Category, 'id'>): Category {
    const cats = this.getCategories();
    const newCat: Category = {
      ...cat,
      id: (cat.type === 'income' ? 'inc-' : 'cat-') + Date.now(),
    };
    this.saveCategories([...cats, newCat]);
    return newCat;
  },

  deleteCategory(id: string): void {
    const cats = this.getCategories();
    this.saveCategories(cats.filter((c) => c.id !== id));
  },

  updateCategory(id: string, updates: Partial<Category>): void {
    const cats = this.getCategories();
    const updated = cats.map((c) => (c.id === id ? { ...c, ...updates } : c));
    this.saveCategories(updated);
  },

  // --- Wallets ---
  getWallets(): Wallet[] {
    if (typeof window === 'undefined') return DEFAULT_WALLETS;
    const raw = localStorage.getItem(KEYS.WALLETS);
    if (!raw) {
      localStorage.setItem(KEYS.WALLETS, JSON.stringify(DEFAULT_WALLETS));
      return DEFAULT_WALLETS;
    }
    try {
      const parsed: Wallet[] = JSON.parse(raw);
      let modified = false;
      const updated = parsed.map((w) => {
        if (w.currency === 'INR' || w.symbol === '₹') {
          modified = true;
          return {
            ...w,
            currency: 'PKR',
            symbol: 'Rs. ',
            name: w.name.replace('UPI', 'Raast / Digital'),
          };
        }
        return w;
      });
      if (modified) {
        localStorage.setItem(KEYS.WALLETS, JSON.stringify(updated));
      }
      return updated;
    } catch {
      return DEFAULT_WALLETS;
    }
  },

  saveWallets(wallets: Wallet[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('wallets', wallets, this.getWallets());
    localStorage.setItem(KEYS.WALLETS, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  updateWalletBalance(walletId: string, delta: number): void {
    const wallets = this.getWallets();
    const updated = wallets.map(w => (w.id === walletId ? { ...w, balance: Math.round(w.balance + delta) } : w));
    this.saveWallets(updated);
  },

  updateWallet(walletId: string, updates: Partial<Wallet>): void {
    const wallets = this.getWallets();
    const updated = wallets.map(w => (w.id === walletId ? { ...w, ...updates } : w));
    this.saveWallets(updated);
  },

  deleteWallet(walletId: string): { success: boolean; error?: string } {
    const wallets = this.getWallets();
    const target = wallets.find(w => w.id === walletId);
    if (!target) {
      return { success: false, error: 'Account not found.' };
    }
    if (wallets.length <= 1) {
      return { success: false, error: 'You must maintain at least one active bank or wallet.' };
    }
    if (Math.round(target.balance) !== 0) {
      return {
        success: false,
        error: `Cannot delete "${target.name}". Account currently has a balance of Rs. ${Math.round(target.balance)}. Please transfer or withdraw all funds to empty the account (Rs. 0) before removing it.`,
      };
    }
    const updated = wallets.filter(w => w.id !== walletId);
    this.saveWallets(updated);
    return { success: true };
  },

  // --- Savings Goals ---
  getSavingsGoals(): SavingsGoal[] {
    if (typeof window === 'undefined') return INITIAL_SAVINGS_GOALS;
    const raw = localStorage.getItem(KEYS.SAVINGS);
    if (!raw) {
      localStorage.setItem(KEYS.SAVINGS, JSON.stringify(INITIAL_SAVINGS_GOALS));
      return INITIAL_SAVINGS_GOALS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_SAVINGS_GOALS;
    }
  },

  saveSavingsGoals(goals: SavingsGoal[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('savingsGoals', goals, this.getSavingsGoals());
    localStorage.setItem(KEYS.SAVINGS, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addSavingsGoal(goal: Omit<SavingsGoal, 'id'>): SavingsGoal {
    const goals = this.getSavingsGoals();
    const newGoal: SavingsGoal = {
      ...goal,
      id: 'save-' + Date.now(),
    };
    this.saveSavingsGoals([...goals, newGoal]);
    return newGoal;
  },

  updateSavingsGoal(id: string, updates: Partial<SavingsGoal>): void {
    const goals = this.getSavingsGoals();
    const updated = goals.map(g => (g.id === id ? { ...g, ...updates } : g));
    this.saveSavingsGoals(updated);
  },

  deleteSavingsGoal(id: string): void {
    const goals = this.getSavingsGoals();
    this.saveSavingsGoals(goals.filter(g => g.id !== id));
  },

  depositToGoal(goalId: string, amount: number, walletId: string): void {
    const goals = this.getSavingsGoals();
    const target = goals.find(g => g.id === goalId);
    if (!target) return;

    this.updateSavingsGoal(goalId, {
      currentAmount: target.currentAmount + amount,
    });

    // Optionally deduct from wallet if specified
    if (walletId) {
      this.updateWalletBalance(walletId, -amount);
    }
  },

  // --- Simple Savings (Unrelated to Goals) ---
  getSimpleSavings(): SimpleSaving[] {
    if (typeof window === 'undefined') return [];
    const raw = localStorage.getItem(KEYS.SIMPLE_SAVINGS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  saveSimpleSavings(savings: SimpleSaving[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('simpleSavings', savings, this.getSimpleSavings());
    localStorage.setItem(KEYS.SIMPLE_SAVINGS, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addSimpleSaving(saving: Omit<SimpleSaving, 'id' | 'createdAt'>): SimpleSaving {
    const savings = this.getSimpleSavings();
    const newSaving: SimpleSaving = {
      ...saving,
      id: 'simple-save-' + Date.now(),
      createdAt: new Date().toISOString(),
    };
    this.saveSimpleSavings([newSaving, ...savings]);

    if (saving.walletId) {
      this.updateWalletBalance(saving.walletId, -saving.amount);
    }

    return newSaving;
  },

  deleteSimpleSaving(id: string): void {
    const savings = this.getSimpleSavings();
    this.saveSimpleSavings(savings.filter(s => s.id !== id));
  },

  // --- Loans (Taken / Given) ---
  computeLoanStatus(loan: Pick<LoanRecord, 'principalAmount' | 'paidAmount' | 'dueDate' | 'status'>): LoanStatus {
    const remaining = Math.max(0, (loan.principalAmount || 0) - (loan.paidAmount || 0));
    if (remaining <= 0) return 'settled';
    if (loan.dueDate) {
      const todayStr = new Date().toISOString().split('T')[0];
      if (loan.dueDate < todayStr) return 'overdue';
    }
    return 'active';
  },

  getLoans(): LoanRecord[] {
    if (typeof window === 'undefined') return [];
    const raw = localStorage.getItem(KEYS.LOANS);
    if (!raw) return [];
    try {
      const parsed: LoanRecord[] = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map((l) => ({
            ...l,
            payments: Array.isArray(l.payments) ? l.payments : [],
            paidAmount: l.paidAmount || 0,
            status: this.computeLoanStatus(l),
          }))
        : [];
    } catch {
      return [];
    }
  },

  saveLoans(loans: LoanRecord[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('loans', loans, this.getLoans());
    localStorage.setItem(KEYS.LOANS, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addLoan(data: {
    direction: 'taken' | 'given';
    personId?: string;
    personName: string;
    personPhone?: string;
    title: string;
    principalAmount: number;
    takenOrGivenDate: string;
    dueDate?: string;
    walletId?: string;
    affectWalletOnCreate?: boolean;
    notes?: string;
  }): LoanRecord {
    const loans = this.getLoans();
    let initialTxId: string | undefined;

    if (data.affectWalletOnCreate && data.walletId && data.principalAmount > 0) {
      const nowTime = new Date().toTimeString().slice(0, 5);
      const tx = this.addTransaction({
        amount: data.principalAmount,
        type: data.direction === 'taken' ? 'deposit' : 'expense',
        title: `${data.direction === 'taken' ? 'Loan Taken' : 'Loan Given'}: ${data.title}`,
        categoryId: data.direction === 'taken' ? 'cat-deposit' : 'cat-misc',
        walletId: data.walletId,
        clientOrPayer: data.personName,
        personId: data.personId,
        date: data.takenOrGivenDate,
        time: nowTime,
        notes: data.notes,
        frequency: 'once',
      });
      initialTxId = tx.id;
    }

    const newLoan: LoanRecord = {
      id: 'loan-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      direction: data.direction,
      personId: data.personId,
      personName: data.personName.trim(),
      personPhone: data.personPhone?.trim() || undefined,
      title: data.title.trim(),
      principalAmount: Math.round(data.principalAmount),
      paidAmount: 0,
      takenOrGivenDate: data.takenOrGivenDate,
      dueDate: data.dueDate || undefined,
      walletId: data.walletId || undefined,
      affectWalletOnCreate: Boolean(data.affectWalletOnCreate),
      initialTransactionId: initialTxId,
      status: this.computeLoanStatus({
        principalAmount: Math.round(data.principalAmount),
        paidAmount: 0,
        dueDate: data.dueDate,
        status: 'active',
      }),
      notes: data.notes?.trim() || undefined,
      payments: [],
      createdAt: new Date().toISOString(),
    };

    this.saveLoans([newLoan, ...loans]);
    return newLoan;
  },

  updateLoan(id: string, updates: Partial<LoanRecord>): LoanRecord[] {
    const loans = this.getLoans();
    const updated = loans.map((l) => {
      if (l.id !== id) return l;
      const merged = { ...l, ...updates };
      return {
        ...merged,
        status: this.computeLoanStatus(merged),
      };
    });
    this.saveLoans(updated);
    return updated;
  },

  recordLoanPayment(
    loanId: string,
    payment: {
      amount: number;
      date: string;
      walletId?: string;
      adjustWallet?: boolean;
      note?: string;
    }
  ): { loans: LoanRecord[]; transaction?: Transaction } {
    const loans = this.getLoans();
    const target = loans.find((l) => l.id === loanId);
    if (!target || payment.amount <= 0) {
      return { loans };
    }

    const remaining = Math.max(0, target.principalAmount - target.paidAmount);
    const appliedAmount = Math.min(Math.round(payment.amount), remaining > 0 ? remaining : Math.round(payment.amount));

    let createdTx: Transaction | undefined;
    if (payment.adjustWallet && payment.walletId && appliedAmount > 0) {
      const nowTime = new Date().toTimeString().slice(0, 5);
      // Repaying a loan you took reduces wallet cash (expense).
      // Receiving repayment on a loan you gave increases wallet cash (deposit).
      createdTx = this.addTransaction({
        amount: appliedAmount,
        type: target.direction === 'taken' ? 'expense' : 'deposit',
        title: `${target.direction === 'taken' ? 'Loan Repaid' : 'Loan Recovered'}: ${target.personName} (${target.title})`,
        categoryId: target.direction === 'taken' ? 'cat-misc' : 'cat-deposit',
        walletId: payment.walletId,
        clientOrPayer: target.personName,
        personId: target.personId,
        date: payment.date,
        time: nowTime,
        notes: payment.note,
        frequency: 'once',
      });
    }

    const paymentEntry: LoanPayment = {
      id: 'lpay-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      amount: appliedAmount,
      date: payment.date,
      walletId: payment.walletId,
      transactionId: createdTx?.id,
      note: payment.note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const nextPaid = target.paidAmount + appliedAmount;
    const nextStatus = this.computeLoanStatus({
      principalAmount: target.principalAmount,
      paidAmount: nextPaid,
      dueDate: target.dueDate,
      status: target.status,
    });

    const updated = loans.map((l) =>
      l.id === loanId
        ? {
            ...l,
            paidAmount: nextPaid,
            status: nextStatus,
            settledAt: nextStatus === 'settled' ? new Date().toISOString() : l.settledAt,
            payments: [paymentEntry, ...(l.payments || [])],
          }
        : l
    );

    this.saveLoans(updated);
    return { loans: updated, transaction: createdTx };
  },

  deleteLoan(id: string): void {
    const loans = this.getLoans();
    this.saveLoans(loans.filter((l) => l.id !== id));
  },

  // --- People (Contacts & Shared Directory) ---
  getPeople(): Person[] {
    if (typeof window === 'undefined') return [];
    const raw = localStorage.getItem(KEYS.PEOPLE);
    if (!raw) return [];
    try {
      const parsed: Person[] = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  savePeople(people: Person[]): void {
    if (typeof window === 'undefined') return;
    const stamped = this.stampCollection('people', people, this.getPeople());
    localStorage.setItem(KEYS.PEOPLE, JSON.stringify(stamped));
    this.markLocalUpdate();
  },

  addPerson(data: Omit<Person, 'id' | 'createdAt'>): Person {
    const people = this.getPeople();
    const cleanName = data.name.trim();
    const normalized = cleanName.toLowerCase();
    const existing = people.find((p) => p.name.trim().toLowerCase() === normalized);
    if (existing) {
      const updatedExisting: Person = {
        ...existing,
        phone: existing.phone || data.phone?.trim() || undefined,
        email: existing.email || data.email?.trim() || undefined,
        role: existing.role || data.role,
        notes: existing.notes || data.notes?.trim() || undefined,
      };
      if (JSON.stringify(updatedExisting) !== JSON.stringify(existing)) {
        this.savePeople(people.map((p) => (p.id === existing.id ? updatedExisting : p)));
      }
      return updatedExisting;
    }

    const newPerson: Person = {
      id: 'per-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      name: cleanName,
      role: data.role || 'other',
      phone: data.phone?.trim() || undefined,
      email: data.email?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    this.savePeople([newPerson, ...people]);
    return newPerson;
  },

  updatePerson(id: string, updates: Partial<Person>): Person[] {
    const people = this.getPeople();
    const existing = people.find((p) => p.id === id);
    if (!existing) return people;

    const cleanName = updates.name !== undefined ? updates.name.trim() : existing.name;
    const finalName = cleanName || existing.name;
    const nextAliases =
      updates.aliases !== undefined
        ? Array.from(
            new Set(
              updates.aliases
                .map((a) => a.trim())
                .filter((a) => a && a.toLowerCase() !== finalName.toLowerCase())
            )
          )
        : existing.aliases;

    const nextPerson: Person = {
      ...existing,
      ...updates,
      name: finalName,
      aliases: nextAliases && nextAliases.length > 0 ? nextAliases : undefined,
      phone: updates.phone !== undefined ? updates.phone.trim() || undefined : existing.phone,
      email: updates.email !== undefined ? updates.email.trim() || undefined : existing.email,
      notes: updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes,
    };

    const updatedPeople = people.map((p) => (p.id === id ? nextPerson : p));
    this.savePeople(updatedPeople);

    if (nextPerson.name !== existing.name) {
      const rems = this.getReminders();
      if (rems.some((r) => r.personId === id)) {
        this.saveReminders(
          rems.map((r) => (r.personId === id ? { ...r, clientName: nextPerson.name } : r))
        );
      }
      const txs = this.getTransactions();
      if (txs.some((t) => t.personId === id)) {
        this.saveTransactions(
          txs.map((t) => (t.personId === id ? { ...t, clientOrPayer: nextPerson.name } : t))
        );
      }
      const loans = this.getLoans();
      if (loans.some((l) => l.personId === id)) {
        this.saveLoans(
          loans.map((l) => (l.personId === id ? { ...l, personName: nextPerson.name } : l))
        );
      }
    }

    return updatedPeople;
  },

  deletePerson(id: string): void {
    const people = this.getPeople();
    this.savePeople(people.filter((p) => p.id !== id));

    const rems = this.getReminders();
    if (rems.some((r) => r.personId === id)) {
      this.saveReminders(rems.map((r) => (r.personId === id ? { ...r, personId: undefined } : r)));
    }
    const txs = this.getTransactions();
    if (txs.some((t) => t.personId === id)) {
      this.saveTransactions(txs.map((t) => (t.personId === id ? { ...t, personId: undefined } : t)));
    }
    const loans = this.getLoans();
    if (loans.some((l) => l.personId === id)) {
      this.saveLoans(loans.map((l) => (l.personId === id ? { ...l, personId: undefined } : l)));
    }
  },

  mergePeople(sourceId: string, targetId: string, preferredName?: string): Person[] {
    if (sourceId === targetId) return this.getPeople();
    const people = this.getPeople();
    const source = people.find((p) => p.id === sourceId);
    const target = people.find((p) => p.id === targetId);
    if (!source || !target) return people;

    const finalName = (preferredName || target.name).trim() || target.name;
    const seen = new Set<string>([finalName.toLowerCase()]);
    const mergedAliases: string[] = [];

    for (const candidate of [
      target.name,
      ...(target.aliases || []),
      source.name,
      ...(source.aliases || []),
    ]) {
      const clean = (candidate || '').trim();
      const norm = clean.toLowerCase();
      if (clean && !seen.has(norm)) {
        seen.add(norm);
        mergedAliases.push(clean);
      }
    }

    const updatedTarget: Person = {
      ...target,
      name: finalName,
      aliases: mergedAliases.length > 0 ? mergedAliases : undefined,
      phone: target.phone || source.phone,
      email: target.email || source.email,
      notes: [target.notes, source.notes].filter(Boolean).join(' · ') || undefined,
    };

    const nextPeople = people
      .filter((p) => p.id !== sourceId)
      .map((p) => (p.id === targetId ? updatedTarget : p));
    this.savePeople(nextPeople);

    const rems = this.getReminders();
    let remDirty = false;
    const nextRems = rems.map((r) => {
      if (r.personId === sourceId || (!r.personId && reminderMatchesPerson(source, r))) {
        remDirty = true;
        return { ...r, personId: targetId };
      }
      return r;
    });
    if (remDirty) this.saveReminders(nextRems);

    const loans = this.getLoans();
    let loanDirty = false;
    const nextLoans = loans.map((l) => {
      if (l.personId === sourceId || (!l.personId && loanMatchesPerson(source, l))) {
        loanDirty = true;
        return { ...l, personId: targetId };
      }
      return l;
    });
    if (loanDirty) this.saveLoans(nextLoans);

    const txs = this.getTransactions();
    let txDirty = false;
    const nextTxs = txs.map((t) => {
      if (t.personId === sourceId || (!t.personId && transactionMatchesPerson(source, t))) {
        txDirty = true;
        const nextExcl = (t.excludedPersonIds || []).filter((eid) => eid !== sourceId && eid !== targetId);
        return {
          ...t,
          personId: targetId,
          excludedPersonIds: nextExcl.length > 0 ? nextExcl : undefined,
        };
      }
      return t;
    });
    if (txDirty) this.saveTransactions(nextTxs);

    return nextPeople;
  },

  linkTransactionsToPerson(txIds: string[], personId: string): Transaction[] {
    if (txIds.length === 0) return this.getTransactions();
    const idSet = new Set(txIds);
    const txs = this.getTransactions();
    const next = txs.map((t) => {
      if (!idSet.has(t.id)) return t;
      const nextExcl = (t.excludedPersonIds || []).filter((eid) => eid !== personId);
      return {
        ...t,
        personId,
        excludedPersonIds: nextExcl.length > 0 ? nextExcl : undefined,
      };
    });
    this.saveTransactions(next);
    return next;
  },

  unlinkTransactionFromPerson(txId: string, personId: string): Transaction[] {
    const txs = this.getTransactions();
    const next = txs.map((t) => {
      if (t.id !== txId) return t;
      const excl = Array.from(new Set([...(t.excludedPersonIds || []), personId]));
      return {
        ...t,
        personId: t.personId === personId ? undefined : t.personId,
        excludedPersonIds: excl,
      };
    });
    this.saveTransactions(next);
    return next;
  },

  syncPeopleFromRecords(): void {
    if (typeof window === 'undefined') return;
    try {
      const people = this.getPeople();
      const reminders = this.getReminders();
      const loans = this.getLoans();
      const txs = this.getTransactions();
      const tombstones = this.getTombstones();

      const byNormalizedName = new Map<string, Person>();
      const validIds = new Set<string>();
      for (const p of people) {
        validIds.add(p.id);
        for (const nm of getPersonAllNames(p)) {
          const norm = nm.toLowerCase();
          if (norm && !byNormalizedName.has(norm)) {
            byNormalizedName.set(norm, p);
          }
        }
      }

      const toSlug = (val: string) =>
        val
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'person';

      const newPeople: Person[] = [];
      const ensureAutoPerson = (
        rawName: string | undefined,
        role: PersonRole,
        phone?: string,
        email?: string
      ): Person | undefined => {
        const clean = rawName?.trim();
        if (!clean) return undefined;
        const norm = clean.toLowerCase();
        const existing = byNormalizedName.get(norm);
        if (existing) return existing;

        const autoId = `per-auto-${toSlug(clean)}`;
        if (tombstones[tombstoneKey('people', autoId)]) {
          return undefined;
        }
        const created: Person = {
          id: autoId,
          name: clean,
          role,
          phone: phone?.trim() || undefined,
          email: email?.trim() || undefined,
          createdAt: new Date().toISOString(),
        };
        byNormalizedName.set(norm, created);
        validIds.add(created.id);
        newPeople.push(created);
        return created;
      };

      let remChanged = false;
      const nextReminders = reminders.map((r) => {
        if (r.personId && validIds.has(r.personId)) return r;
        const role: PersonRole = r.type === 'payable' ? 'vendor' : 'client';
        const match = ensureAutoPerson(r.clientName, role, r.clientPhone, r.clientEmail);
        if (match && r.personId !== match.id) {
          remChanged = true;
          return { ...r, personId: match.id };
        }
        return r;
      });

      let loanChanged = false;
      const nextLoans = loans.map((l) => {
        if (l.personId && validIds.has(l.personId)) return l;
        const match = ensureAutoPerson(l.personName, 'friend', l.personPhone);
        if (match && l.personId !== match.id) {
          loanChanged = true;
          return { ...l, personId: match.id };
        }
        return l;
      });

      const allPeopleNow = [...newPeople, ...people];
      let txChanged = false;
      const nextTxs = txs.map((t) => {
        if (t.personId && validIds.has(t.personId)) return t;
        if (t.type === 'transfer') return t;

        const normPayer = t.clientOrPayer?.trim().toLowerCase();
        let match: Person | undefined = normPayer ? byNormalizedName.get(normPayer) : undefined;
        if (match && t.excludedPersonIds?.includes(match.id)) match = undefined;

        if (!match && t.clientOrPayer) {
          match = allPeopleNow.find(
            (p) =>
              !t.excludedPersonIds?.includes(p.id) &&
              textMatchesPersonName(t.clientOrPayer, getPersonAllNames(p))
          );
        }
        if (!match && t.title) {
          match = allPeopleNow.find(
            (p) =>
              !t.excludedPersonIds?.includes(p.id) &&
              textMatchesPersonName(t.title, getPersonAllNames(p))
          );
        }

        if (match && t.personId !== match.id) {
          txChanged = true;
          return { ...t, personId: match.id };
        }
        return t;
      });

      if (newPeople.length > 0) {
        this.savePeople([...newPeople, ...people]);
      }
      if (remChanged) {
        this.saveReminders(nextReminders);
      }
      if (loanChanged) {
        this.saveLoans(nextLoans);
      }
      if (txChanged) {
        this.saveTransactions(nextTxs);
      }
    } catch {
      // ignore migration errors
    }
  },

  // --- Settings & Passcode ---
  getSettings(): AppSettings {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) {
      localStorage.setItem(KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));
      return DEFAULT_SETTINGS;
    }
    try {
      const parsed: AppSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      if (parsed.currencyCode === 'INR' || parsed.currencySymbol === '₹') {
        parsed.currencyCode = 'PKR';
        parsed.currencySymbol = 'Rs. ';
        localStorage.setItem(KEYS.SETTINGS, JSON.stringify(parsed));
      }
      return parsed;
    } catch {
      return DEFAULT_SETTINGS;
    }
  },

  saveSettings(settings: AppSettings): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
    this.markLocalUpdate();
  },

  recordUserActivity(): void {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(KEYS.LAST_ACTIVE_TIME, Date.now().toString());
    } catch {}
  },

  isSessionLocked(): boolean {
    if (typeof window === 'undefined') return false;
    const settings = this.getSettings();
    if (!settings.isLockEnabled || !settings.passcodeHash) return false;

    // 1. If explicitly locked via flag, it is locked
    const isExplicitlyLocked = sessionStorage.getItem(KEYS.IS_LOCKED) === 'true';
    if (isExplicitlyLocked) return true;

    // 2. Must be explicitly unlocked with matching passcode hash
    const unlockedHash = sessionStorage.getItem(KEYS.UNLOCKED_HASH);
    const isExplicitlyUnlocked = sessionStorage.getItem(KEYS.IS_LOCKED) === 'false';
    if (!isExplicitlyUnlocked || unlockedHash !== settings.passcodeHash) {
      return true;
    }

    // 3. Auto-lock inactivity check
    const autoLockMinutes = typeof settings.autoLockMinutes === 'number' ? settings.autoLockMinutes : 15;
    const lastActiveStr = sessionStorage.getItem(KEYS.LAST_ACTIVE_TIME);

    // If auto-lock is 0 ("On Browser / Tab Close"):
    // sessionStorage already clears when the tab/browser closes, so keep the open tab unlocked until closed or manually locked.
    if (autoLockMinutes <= 0) {
      return false;
    }

    // If auto-lock has minutes threshold (e.g. 5, 15, 60 minutes)
    if (!lastActiveStr) {
      this.setSessionLocked(true);
      return true;
    }
    const lastActive = parseInt(lastActiveStr, 10);
    const idleMs = Date.now() - lastActive;
    if (isNaN(lastActive) || idleMs > autoLockMinutes * 60 * 1000) {
      this.setSessionLocked(true);
      return true;
    }

    return false;
  },

  setSessionLocked(locked: boolean, hash?: string): void {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(KEYS.IS_LOCKED, locked ? 'true' : 'false');
      if (locked) {
        sessionStorage.removeItem(KEYS.UNLOCKED_HASH);
        sessionStorage.removeItem(KEYS.LAST_ACTIVE_TIME);
      } else {
        const activeHash = hash || this.getSettings().passcodeHash || '';
        sessionStorage.setItem(KEYS.UNLOCKED_HASH, activeHash);
        sessionStorage.setItem(KEYS.LAST_ACTIVE_TIME, Date.now().toString());
      }
    } catch {}
  },

  exportBackup(): string {
    const data = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      transactions: this.getTransactions(),
      reminders: this.getReminders(),
      categories: this.getCategories(),
      wallets: this.getWallets(),
      savingsGoals: this.getSavingsGoals(),
      simpleSavings: this.getSimpleSavings(),
      loans: this.getLoans(),
      people: this.getPeople(),
      settings: this.getSettings(),
    };
    return JSON.stringify(data, null, 2);
  },

  exportTransactionsCSV(): string {
    const txs = this.getTransactions();
    const cats = this.getCategories();
    const wallets = this.getWallets();

    const headers = ['ID', 'Date (DD/MM/YYYY)', 'Time', 'Type', 'Title', 'Client/Payer', 'Category/Source', 'Wallet', 'Amount', 'Currency', 'Notes'];
    const rows = txs.map(t => {
      const cat = cats.find(c => c.id === t.categoryId)?.name || 'Unknown';
      const wal = wallets.find(w => w.id === t.walletId)?.name || 'Unknown';
      return [
        `"${t.id}"`,
        `"${formatDateDDMMYYYY(t.date)}"`,
        `"${t.time}"`,
        `"${t.type}"`,
        `"${t.title.replace(/"/g, '""')}"`,
        `"${(t.clientOrPayer || '').replace(/"/g, '""')}"`,
        `"${cat}"`,
        `"${wal}"`,
        Math.round(t.amount),
        `"${t.token || 'PKR'}"`,
        `"${(t.notes || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  },

  // --- Cross-Device Cloud Sync ---
  getSyncPasskey(): string {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(KEYS.SYNC_PASSKEY) || '';
  },

  setSyncPasskey(key: string): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.SYNC_PASSKEY, key.trim().toUpperCase());
  },

  getLastSyncTime(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(KEYS.LAST_SYNC);
  },

  getFullSnapshot() {
    return {
      transactions: this.getTransactions(),
      reminders: this.getReminders(),
      categories: this.getCategories(),
      wallets: this.getWallets(),
      savingsGoals: this.getSavingsGoals(),
      simpleSavings: this.getSimpleSavings(),
      loans: this.getLoans(),
      people: this.getPeople(),
      settings: this.getSettings(),
      tombstones: this.getTombstones(),
      updatedAt: this.getLastUpdateTime(),
    };
  },

  importFullSnapshot(cloud: any): void {
    if (!cloud || typeof cloud !== 'object') return;

    if (cloud.tombstones && typeof cloud.tombstones === 'object') {
      const merged = this.getTombstones();
      for (const [key, at] of Object.entries(cloud.tombstones as Record<string, string>)) {
        if (!merged[key] || new Date(at).getTime() > new Date(merged[key]).getTime()) {
          merged[key] = at;
        }
      }
      this.saveTombstones(merged);
    }

    if (Array.isArray(cloud.transactions)) {
      localStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(this.applyTombstones('transactions', cloud.transactions)));
    }
    if (Array.isArray(cloud.reminders)) {
      localStorage.setItem(KEYS.REMINDERS, JSON.stringify(this.applyTombstones('reminders', cloud.reminders)));
    }
    if (Array.isArray(cloud.categories)) {
      localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(this.applyTombstones('categories', cloud.categories)));
    }
    if (Array.isArray(cloud.wallets)) {
      localStorage.setItem(KEYS.WALLETS, JSON.stringify(this.applyTombstones('wallets', cloud.wallets)));
    }
    if (Array.isArray(cloud.savingsGoals)) {
      localStorage.setItem(KEYS.SAVINGS, JSON.stringify(this.applyTombstones('savingsGoals', cloud.savingsGoals)));
    }
    if (Array.isArray(cloud.simpleSavings)) {
      localStorage.setItem(KEYS.SIMPLE_SAVINGS, JSON.stringify(this.applyTombstones('simpleSavings', cloud.simpleSavings)));
    }
    if (Array.isArray(cloud.loans)) {
      localStorage.setItem(KEYS.LOANS, JSON.stringify(this.applyTombstones('loans', cloud.loans)));
    }
    if (Array.isArray(cloud.people)) {
      localStorage.setItem(KEYS.PEOPLE, JSON.stringify(this.applyTombstones('people', cloud.people)));
    }
    if (cloud.settings) localStorage.setItem(KEYS.SETTINGS, JSON.stringify(cloud.settings));
    if (cloud.updatedAt) {
      this.setLastUpdateTime(cloud.updatedAt);
    }
  },

  async pushToCloud(passkey?: string): Promise<{ success: boolean; message: string; lastSyncedAt?: string }> {
    const key = passkey || this.getSyncPasskey();
    if (!key || key.trim().length < 4) {
      return { success: false, message: 'Please enter a valid Sync Passkey (min 4 characters).' };
    }
    try {
      const payload = {
        passkey: key.trim().toUpperCase(),
        data: this.getFullSnapshot(),
      };
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        localStorage.setItem(KEYS.LAST_SYNC, data.lastSyncedAt || new Date().toISOString());
        this.setSyncPasskey(key);
        return { success: true, message: 'Backed up to cloud vault.', lastSyncedAt: data.lastSyncedAt };
      }
      return { success: false, message: data.error || 'Failed to upload to cloud.' };
    } catch {
      return { success: false, message: 'Network error connecting to sync server.' };
    }
  },

  async pullFromCloud(passkey?: string): Promise<{ success: boolean; message: string; lastSyncedAt?: string }> {
    const key = passkey || this.getSyncPasskey();
    if (!key || key.trim().length < 4) {
      return { success: false, message: 'Please enter a valid Sync Passkey (min 4 characters).' };
    }
    try {
      const res = await fetch(`/api/sync?passkey=${encodeURIComponent(key.trim().toUpperCase())}`);
      const data = await res.json();
      if (res.ok && data.success && data.data) {
        this.importFullSnapshot(data.data);
        localStorage.setItem(KEYS.LAST_SYNC, data.lastSyncedAt || new Date().toISOString());
        this.setSyncPasskey(key);
        return { success: true, message: 'Successfully synced from cloud!', lastSyncedAt: data.lastSyncedAt };
      }
      if (data.notFound) {
        return { success: false, message: 'No backup found on cloud for this passkey yet.' };
      }
      return { success: false, message: data.error || 'Failed to pull from cloud.' };
    } catch {
      return { success: false, message: 'Network error connecting to sync server.' };
    }
  },

  resetAllData(): void {
    if (typeof window === 'undefined') return;
    this.recordTombstonesForRemoved('transactions', this.getTransactions());
    this.recordTombstonesForRemoved('reminders', this.getReminders());
    this.recordTombstonesForRemoved('savingsGoals', this.getSavingsGoals());
    this.recordTombstonesForRemoved('simpleSavings', this.getSimpleSavings());
    this.recordTombstonesForRemoved('loans', this.getLoans());
    this.recordTombstonesForRemoved('people', this.getPeople());
    localStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
    localStorage.setItem(KEYS.REMINDERS, JSON.stringify(INITIAL_REMINDERS));
    localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
    localStorage.setItem(KEYS.WALLETS, JSON.stringify(DEFAULT_WALLETS));
    localStorage.setItem(KEYS.SAVINGS, JSON.stringify(INITIAL_SAVINGS_GOALS));
    localStorage.removeItem(KEYS.SIMPLE_SAVINGS);
    localStorage.removeItem(KEYS.LOANS);
    localStorage.removeItem(KEYS.PEOPLE);
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));
    sessionStorage.removeItem(KEYS.IS_LOCKED);
    sessionStorage.removeItem(KEYS.UNLOCKED_HASH);
    this.markLocalUpdate();
  },

  resetKeepReminders(): void {
    if (typeof window === 'undefined') return;
    this.recordTombstonesForRemoved('transactions', this.getTransactions());
    this.recordTombstonesForRemoved('savingsGoals', this.getSavingsGoals());
    this.recordTombstonesForRemoved('simpleSavings', this.getSimpleSavings());
    this.recordTombstonesForRemoved('loans', this.getLoans());
    const currentWallets = this.getWallets().map((w) => ({ ...w, balance: 0 }));
    const currentCats = this.getCategories().map((c) => ({ ...c, budgetLimit: 0 }));
    localStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
    localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(currentCats.length > 0 ? currentCats : DEFAULT_CATEGORIES));
    localStorage.setItem(KEYS.WALLETS, JSON.stringify(currentWallets.length > 0 ? currentWallets : DEFAULT_WALLETS));
    localStorage.setItem(KEYS.SAVINGS, JSON.stringify(INITIAL_SAVINGS_GOALS));
    localStorage.removeItem(KEYS.SIMPLE_SAVINGS);
    localStorage.removeItem(KEYS.LOANS);
    this.markLocalUpdate();
  },

  clearAllData(): void {
    if (typeof window === 'undefined') return;
    this.resetAllData();
    localStorage.removeItem(KEYS.SYNC_PASSKEY);
    localStorage.removeItem(KEYS.LAST_SYNC);
  },

  hasAnyLocalData(): boolean {
    if (typeof window === 'undefined') return false;
    const snap = this.getFullSnapshot();
    return (
      (snap.transactions?.length || 0) > 0 ||
      (snap.reminders?.length || 0) > 0 ||
      (snap.simpleSavings?.length || 0) > 0 ||
      (snap.loans?.length || 0) > 0 ||
      (snap.people?.length || 0) > 0 ||
      (snap.wallets || []).some((w: any) => (w.balance || 0) !== 0) ||
      Boolean(snap.settings?.passcodeHash)
    );
  },

  clearWorkspaceForAccountSwitch(): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
    localStorage.setItem(KEYS.REMINDERS, JSON.stringify(INITIAL_REMINDERS));
    localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
    localStorage.setItem(KEYS.WALLETS, JSON.stringify(DEFAULT_WALLETS));
    localStorage.setItem(KEYS.SAVINGS, JSON.stringify(INITIAL_SAVINGS_GOALS));
    localStorage.removeItem(KEYS.SIMPLE_SAVINGS);
    localStorage.removeItem(KEYS.LOANS);
    localStorage.removeItem(KEYS.PEOPLE);
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));
    localStorage.removeItem(KEYS.LAST_UPDATE);
    localStorage.removeItem(KEYS.LAST_SYNC);
    localStorage.removeItem(KEYS.SYNC_PASSKEY);
    localStorage.removeItem(KEYS.TOMBSTONES);
    sessionStorage.removeItem(KEYS.IS_LOCKED);
    sessionStorage.removeItem(KEYS.UNLOCKED_HASH);
  },

  getStorageStats(): { usedBytes: number; usedKB: string; quotaMB: number; percentUsed: string; approximateCapacity: string } {
    if (typeof window === 'undefined') {
      return { usedBytes: 0, usedKB: '0', quotaMB: 5, percentUsed: '0.00', approximateCapacity: '~30,000 to 50,000 records' };
    }
    let totalBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          const v = localStorage.getItem(k) || '';
          totalBytes += k.length + v.length;
        }
      }
    } catch {
      // ignore
    }
    const quotaBytes = 5 * 1024 * 1024; // 5 MB standard browser quota
    const usedKB = (totalBytes / 1024).toFixed(1);
    const percentUsed = Math.max(0.01, (totalBytes / quotaBytes) * 100).toFixed(2);
    return {
      usedBytes: totalBytes,
      usedKB,
      quotaMB: 5,
      percentUsed,
      approximateCapacity: '~30,000 to 50,000 transactions',
    };
  },
};
