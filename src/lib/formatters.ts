import { Transaction } from '@/types';

/**
 * Date formatting utilities for standard DD/MM/YYYY representation
 */

/**
 * Converts ISO/Standard date strings (e.g. "YYYY-MM-DD" or ISO timestamp) to "DD/MM/YYYY".
 * Returns an empty string if dateStr is falsy.
 */
export function formatDateDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr) return '';

  // Handle YYYY-MM-DD or strings starting with YYYY-MM-DD
  const cleanStr = dateStr.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleanStr)) {
    return cleanStr;
  }

  const datePart = cleanStr.includes('T') ? cleanStr.split('T')[0] : cleanStr;
  const parts = datePart.split('-');

  if (parts.length === 3 && parts[0].length === 4) {
    const [year, month, day] = parts;
    return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
  }

  // Fallback for Date parseable strings
  try {
    const d = new Date(cleanStr);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    }
  } catch {
    // ignore
  }

  return cleanStr;
}

/**
 * Formats a transaction or activity date with time into "DD/MM/YYYY • HH:MM"
 */
export function formatDateTimeDDMMYYYY(dateStr: string, timeStr?: string): string {
  try {
    const formattedDate = formatDateDDMMYYYY(dateStr);
    return timeStr ? `${formattedDate} • ${timeStr}` : formattedDate;
  } catch {
    return timeStr ? `${dateStr} ${timeStr}` : dateStr;
  }
}

/**
 * Formats a cash amount with commas as thousand separators and no decimal places.
 * E.g., 50000 -> "50,000", 1250000 -> "1,250,000", -3000 -> "-3,000", null/undefined -> "0"
 */
export function formatCash(amount?: number | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) {
    return '0';
  }
  const rounded = Math.round(amount);
  return rounded.toLocaleString('en-US');
}

/**
 * Formats a cash amount with currency symbol, commas, and no decimal places.
 * E.g., 50000, "Rs. " -> "Rs. 50,000", -1500, "Rs. " -> "-Rs. 1,500"
 */
export function formatCurrency(amount?: number | null, symbol: string = 'Rs. '): string {
  const val = amount || 0;
  if (val < 0) {
    return `-${symbol}${formatCash(Math.abs(val))}`;
  }
  return `${symbol}${formatCash(val)}`;
}

/**
 * Returns true if a transaction counts as earned/counted Income (regular income or an Add Money entry toggled to Count as Income).
 */
export function isIncomeTx(t: Pick<Transaction, 'type' | 'countInIncome'>): boolean {
  return t.type === 'income' || (t.type === 'deposit' && Boolean(t.countInIncome));
}

/**
 * Returns true if a transaction is a personal/non-income Add Money deposit (random family money, etc.).
 */
export function isPersonalDepositTx(t: Pick<Transaction, 'type' | 'countInIncome'>): boolean {
  return t.type === 'deposit' && !t.countInIncome;
}
