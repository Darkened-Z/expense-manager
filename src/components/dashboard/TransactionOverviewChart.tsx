'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Transaction } from '@/types';
import { formatCash, isIncomeTx, isPersonalDepositTx } from '@/lib/formatters';

interface TransactionOverviewChartProps {
  transactions: Transaction[];
  currencySymbol: string;
}

export const TransactionOverviewChart: React.FC<TransactionOverviewChartProps> = ({
  transactions,
  currencySymbol,
}) => {
  const [chartType, setChartType] = useState<'expense' | 'income' | 'deposit'>('expense');
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const currentMonthIdx = new Date().getMonth(); // 0-indexed

  // Calculate monthly aggregates
  const monthlyData = months.map((m, idx) => {
    // Generate realistic data mapping from actual transactions + baseline for visualization
    const txMatches = transactions.filter((t) => {
      if (chartType === 'income') {
        if (!isIncomeTx(t)) return false;
      } else if (chartType === 'deposit') {
        if (!isPersonalDepositTx(t)) return false;
      } else if (t.type !== chartType) {
        return false;
      }
      const d = new Date(t.date);
      return !isNaN(d.getTime()) && d.getMonth() === idx;
    });

    const sum = txMatches.reduce((acc, t) => acc + t.amount, 0);

    return {
      month: m,
      value: sum,
      actualCount: txMatches.length,
      isCurrent: idx === currentMonthIdx,
    };
  });

  const hasData = monthlyData.some((d) => d.value > 0);
  const maxValue = Math.max(...monthlyData.map((d) => d.value), 100);

  return (
    <div className="bg-[#12141a] border border-[#22252f] rounded-none p-4 sm:p-6 flex flex-col justify-between max-w-full overflow-hidden">
      {/* Header Controls */}
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h3 className="text-sm font-semibold text-white tracking-wide">Transaction overview</h3>
          <p className="text-xs text-zinc-500">Monthly breakdown & trend</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Expenses vs Income Toggle */}
          <div className="relative">
            <button
              onClick={() => setShowTypeDropdown(!showTypeDropdown)}
              className="flex items-center gap-1.5 bg-[#181b23] hover:bg-[#1f232e] border border-[#2c303d] px-2.5 py-1 rounded-none text-xs font-medium text-zinc-300 transition-colors"
            >
              <span className="text-white font-medium">
                {chartType === 'expense' ? 'Expenses' : chartType === 'income' ? 'Income' : 'Added Money'}
              </span>
              <ChevronDown className="w-3 h-3 text-zinc-500" />
            </button>

            {showTypeDropdown && (
              <div className="absolute right-0 mt-1.5 w-32 bg-[#181b23] border border-[#2c303d] rounded-none py-1 z-20">
                <button
                  onClick={() => {
                    setChartType('expense');
                    setShowTypeDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs ${chartType === 'expense' ? 'text-white font-semibold bg-[#16181f]' : 'text-zinc-300'}`}
                >
                  Expenses
                </button>
                <button
                  onClick={() => {
                    setChartType('income');
                    setShowTypeDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs ${chartType === 'income' ? 'text-white font-semibold bg-[#16181f]' : 'text-zinc-300'}`}
                >
                  Income
                </button>
                <button
                  onClick={() => {
                    setChartType('deposit');
                    setShowTypeDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs ${chartType === 'deposit' ? 'text-white font-semibold bg-[#16181f]' : 'text-zinc-300'}`}
                >
                  Added Money
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bar Chart Canvas or Empty State */}
      {!hasData ? (
        <div className="h-44 flex flex-col items-center justify-center text-center py-6">
          <span className="text-xs text-zinc-500">
            No {chartType === 'expense' ? 'expenses' : 'income'} yet
          </span>
        </div>
      ) : (
        <div className="h-44 flex items-end justify-between gap-1 sm:gap-2 pt-6 pb-2 px-0.5 sm:px-1 relative">
          {/* Tooltip */}
          {hoveredIndex !== null && (
            <div
              className="absolute -top-3 bg-zinc-900 border border-[#353a4a] px-2.5 py-1 rounded-none text-xs pointer-events-none transform -translate-x-1/2 z-20"
              style={{
                left: `${(hoveredIndex / 11) * 90 + 5}%`,
              }}
            >
              <div className="text-[10px] text-zinc-400">{monthlyData[hoveredIndex].month} Total</div>
              <div className="font-mono font-bold text-white">
                {currencySymbol}{formatCash(monthlyData[hoveredIndex].value)}
              </div>
            </div>
          )}

          {monthlyData.map((d, i) => {
            const heightPercent = d.value > 0 ? Math.max((d.value / maxValue) * 100, 8) : 0;
            const isSelected = hoveredIndex === i || (hoveredIndex === null && d.isCurrent);

            return (
              <div
                key={d.month}
                className="flex-1 flex flex-col items-center gap-2 group cursor-pointer h-full justify-end"
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                {/* Bar */}
                <div className="w-full max-w-[18px] bg-[#16181f] rounded-none relative flex items-end justify-center overflow-hidden h-full">
                  <div
                    className={`w-full rounded-none transition-all duration-300 ${
                      chartType === 'expense'
                        ? isSelected
                          ? 'bg-rose-400'
                          : 'bg-rose-600 group-hover:bg-rose-400'
                        : isSelected
                        ? 'bg-emerald-400'
                        : 'bg-emerald-600 group-hover:bg-emerald-400'
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>

                {/* Month label */}
                <span
                  className={`text-[10px] transition-colors font-medium ${
                    isSelected ? 'text-white font-bold' : 'text-zinc-500 group-hover:text-zinc-300'
                  }`}
                >
                  {d.month}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
