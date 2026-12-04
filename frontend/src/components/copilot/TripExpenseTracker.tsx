'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  Plus,
  ArrowRight,
  Zap,
  Flame,
  Utensils,
  Hotel,
  Ticket,
  Package,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Dialog, Sheet } from '@/components/ui/dialog';
import {
  ExpenseItemDto,
  ExpenseCategory,
  TripExpenseSummaryDto,
  SettlementTransfer,
} from '@safarai/types';

interface TripExpenseTrackerProps {
  isOpen: boolean;
  onClose: () => void;
  tripId: string;
  travelers?: { id: string; name: string }[];
}

const DEFAULT_TRAVELERS = [
  { id: 'usr-1', name: 'Rohan (Driver)' },
  { id: 'usr-2', name: 'Priya' },
  { id: 'usr-3', name: 'Amit' },
];

export function TripExpenseTracker({
  isOpen,
  onClose,
  tripId,
  travelers = DEFAULT_TRAVELERS,
}: TripExpenseTrackerProps) {
  const [expenses, setExpenses] = useState<ExpenseItemDto[]>([]);
  const [summary, setSummary] = useState<TripExpenseSummaryDto | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Form state for adding expense
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('FOOD');
  const [paidBy, setPaidBy] = useState(travelers[0]?.id || 'usr-1');

  const LOCAL_STORAGE_KEY = `safarai_trip_expenses_${tripId}`;

  // Quick preset shortcuts
  const presets = [
    { label: '⚡ ₹650 DC Fast Charge', title: 'Highway Fast Charging (Tata Power)', amount: '650', category: 'CHARGING' as ExpenseCategory },
    { label: '🍲 ₹850 Highway Dhaba', title: 'Dinner at Royal Dhaba', amount: '850', category: 'FOOD' as ExpenseCategory },
    { label: '🛣️ ₹320 Expressway Toll', title: 'Toll Plaza Plaza FASTag', amount: '320', category: 'TOLL' as ExpenseCategory },
    { label: '☕ ₹180 Chai & Snacks', title: 'Tea & Vada Pav Break', amount: '180', category: 'FOOD' as ExpenseCategory },
  ];

  const recomputeLocalSummary = useCallback((items: ExpenseItemDto[]) => {
    const totalSpent = items.reduce((sum, item) => sum + item.amount, 0);
    const categoryTotals: Record<ExpenseCategory, number> = {
      CHARGING: 0,
      FUEL: 0,
      FOOD: 0,
      STAY: 0,
      TOLL: 0,
      OTHER: 0,
    };
    items.forEach((item) => {
      categoryTotals[item.category] = (categoryTotals[item.category] || 0) + item.amount;
    });

    // Local bilateral settlement approximation
    const balances: Record<string, number> = {};
    travelers.forEach((t) => (balances[t.name] = 0));

    items.forEach((item) => {
      balances[item.paidByTravelerName] = (balances[item.paidByTravelerName] || 0) + item.amount;
      item.shares.forEach((share) => {
        balances[share.travelerName] = (balances[share.travelerName] || 0) - share.shareAmount;
      });
    });

    const travelerMap = new Map(travelers.map((t) => [t.name, t.id]));
    const creditors: { id: string; name: string; amount: number }[] = [];
    const debtors: { id: string; name: string; amount: number }[] = [];

    const perTravelerPaid: Record<string, number> = {};
    const perTravelerOwes: Record<string, number> = {};

    travelers.forEach((t) => {
      perTravelerPaid[t.id] = 0;
      perTravelerOwes[t.id] = 0;
    });

    items.forEach((item) => {
      perTravelerPaid[item.paidByTravelerId] = (perTravelerPaid[item.paidByTravelerId] || 0) + item.amount;
      item.shares.forEach((share) => {
        perTravelerOwes[share.travelerId] = (perTravelerOwes[share.travelerId] || 0) + share.shareAmount;
      });
    });

    Object.entries(balances).forEach(([name, bal]) => {
      const id = travelerMap.get(name) || name;
      if (bal > 0.01) creditors.push({ id, name, amount: bal });
      else if (bal < -0.01) debtors.push({ id, name, amount: -bal });
    });

    const settlementTransfers: SettlementTransfer[] = [];
    let cIdx = 0;
    let dIdx = 0;
    while (cIdx < creditors.length && dIdx < debtors.length) {
      const matchAmount = Math.min(creditors[cIdx].amount, debtors[dIdx].amount);
      if (matchAmount > 0.01) {
        settlementTransfers.push({
          fromTravelerId: debtors[dIdx].id,
          fromTravelerName: debtors[dIdx].name,
          toTravelerId: creditors[cIdx].id,
          toTravelerName: creditors[cIdx].name,
          amount: Math.round(matchAmount * 100) / 100,
        });
      }
      creditors[cIdx].amount -= matchAmount;
      debtors[dIdx].amount -= matchAmount;
      if (creditors[cIdx].amount <= 0.01) cIdx++;
      if (debtors[dIdx].amount <= 0.01) dIdx++;
    }

    setSummary({
      tripId,
      totalSpent,
      categoryTotals,
      perTravelerPaid,
      perTravelerOwes,
      settlementTransfers,
      travelerCount: travelers.length,
    });
  }, [tripId, travelers]);

  /**
   * Loads the summary and expenses from the backend and mirrors them offline. If the backend is
   * unreachable, the summary is recomputed locally from `fallbackItems` (the expenses known on the
   * device at the time of the call).
   */
  const fetchExpenses = useCallback(
    async (fallbackItems: ExpenseItemDto[]) => {
      setIsLoading(true);
      try {
        const res = await apiClient<TripExpenseSummaryDto>(`/trips/${tripId}/expenses/settlement`);
        // apiClient unwraps the API envelope; also accept a response that arrives wrapped once more.
        const summaryData = (res as TripExpenseSummaryDto & { data?: TripExpenseSummaryDto })?.data || res;
        if (summaryData && typeof summaryData.totalSpent === 'number') {
          setSummary(summaryData);
        }

        const listRes = await apiClient<ExpenseItemDto[]>(`/trips/${tripId}/expenses`);
        const itemsData = (listRes as ExpenseItemDto[] & { data?: ExpenseItemDto[] })?.data || listRes;
        if (Array.isArray(itemsData)) {
          setExpenses(itemsData);
          // Save to offline mirror
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ expenses: itemsData, summary: summaryData }));
          } catch {
            // The offline mirror is best-effort: storage may be full or blocked.
          }
        }
      } catch {
        // Backend may be offline; fallback to computing locally from the known expenses
        recomputeLocalSummary(fallbackItems);
      } finally {
        setIsLoading(false);
      }
    },
    [tripId, LOCAL_STORAGE_KEY, recomputeLocalSummary]
  );

  // Load from local storage or server
  useEffect(() => {
    if (!isOpen) return;

    // 1. Try loading cached offline mirror first
    let cachedExpenses: ExpenseItemDto[] = [];
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        cachedExpenses = parsed.expenses || [];
        setExpenses(cachedExpenses);
        setSummary(parsed.summary || null);
      }
    } catch {
      // LocalStorage unavailable
    }

    // 2. Fetch fresh from backend
    fetchExpenses(cachedExpenses);
  }, [isOpen, LOCAL_STORAGE_KEY, fetchExpenses]);

  const handleAddExpense = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!title.trim() || isNaN(numAmount) || numAmount <= 0) return;

    const payer = travelers.find((t) => t.id === paidBy) || travelers[0];
    const splitPerPerson = Math.round((numAmount / travelers.length) * 100) / 100;
    const shares = travelers.map((t, idx) => ({
      travelerId: t.id,
      travelerName: t.name,
      shareAmount:
        idx === 0
          ? Math.round((numAmount - splitPerPerson * (travelers.length - 1)) * 100) / 100
          : splitPerPerson,
    }));

    const newExpense: ExpenseItemDto = {
      id: `exp-${Date.now()}`,
      tripId,
      title: title.trim(),
      amount: numAmount,
      category,
      paidByTravelerId: payer.id,
      paidByTravelerName: payer.name,
      splitType: 'EQUAL',
      shares,
      createdAt: new Date().toISOString(),
    };

    const updatedExpenses = [newExpense, ...expenses];
    setExpenses(updatedExpenses);
    recomputeLocalSummary(updatedExpenses);

    // Save offline
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ expenses: updatedExpenses }));
    } catch {
      // The offline mirror is best-effort: storage may be full or blocked.
    }

    // Post to server
    try {
      await apiClient(`/trips/${tripId}/expenses`, {
        method: 'POST',
        body: JSON.stringify({
          title: newExpense.title,
          amount: newExpense.amount,
          category: newExpense.category,
          paidByTravelerId: newExpense.paidByTravelerId,
          paidByTravelerName: newExpense.paidByTravelerName,
          splitType: 'EQUAL',
          shares,
        }),
      });
      fetchExpenses(updatedExpenses);
    } catch {
      // Not synced: the expense stays in the local list and offline mirror above. There is no retry
      // queue, so it reaches the server only if it is added again.
    }

    // Reset form
    setTitle('');
    setAmount('');
    setIsAddModalOpen(false);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    const updated = expenses.filter((e) => e.id !== expenseId);
    setExpenses(updated);
    recomputeLocalSummary(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ expenses: updated }));
      await apiClient(`/trips/${tripId}/expenses/${expenseId}`, { method: 'DELETE' });
    } catch {
      // The expense is already removed locally. If the mirror write or the server delete failed, the
      // next successful fetch restores the server's list.
    }
  };

  const getCategoryIcon = (cat: ExpenseCategory) => {
    switch (cat) {
      case 'CHARGING':
        return <Zap className="h-4 w-4 text-emerald-400" />;
      case 'FUEL':
        return <Flame className="h-4 w-4 text-amber-400" />;
      case 'FOOD':
        return <Utensils className="h-4 w-4 text-cyan-400" />;
      case 'STAY':
        return <Hotel className="h-4 w-4 text-purple-400" />;
      case 'TOLL':
        return <Ticket className="h-4 w-4 text-rose-400" />;
      case 'OTHER':
      default:
        return <Package className="h-4 w-4 text-slate-400" />;
    }
  };

  // Modal sheet with a stacked dialog for adding an expense (components/ui/dialog.tsx).
  return (
    <Sheet open={isOpen} onClose={onClose} aria-labelledby="expense-wallet-title" className="bg-slate-950 border-l border-emerald-500/30">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-500 text-emerald-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h3 id="expense-wallet-title" className="text-base font-black text-slate-100">In-Trip Expense Wallet</h3>
            <p className="text-[11px] text-slate-400">Shared bills • Bilateral debt splitter</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fetchExpenses(expenses)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-obsidian-panel transition"
            title="Refresh expenses"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense wallet"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-obsidian-panel transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Total Spent Summary Card */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-950/60 to-obsidian border border-emerald-500/40 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-bold">
              Total Trip Spend
            </span>
            <span className="text-2xl sm:text-3xl font-black font-mono text-emerald-300">
              ₹{(summary?.totalSpent || 0).toLocaleString()}
            </span>
          </div>

          {/* Category Mini-Bars */}
          {summary?.categoryTotals && (
            <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-1.5 rounded-lg bg-obsidian/80 border border-slate-800">
                <div className="text-slate-400 text-[10px]">Charging</div>
                <div className="font-mono font-bold text-emerald-400">
                  ₹{summary.categoryTotals.CHARGING || 0}
                </div>
              </div>
              <div className="p-1.5 rounded-lg bg-obsidian/80 border border-slate-800">
                <div className="text-slate-400 text-[10px]">Food</div>
                <div className="font-mono font-bold text-cyan-400">
                  ₹{summary.categoryTotals.FOOD || 0}
                </div>
              </div>
              <div className="p-1.5 rounded-lg bg-obsidian/80 border border-slate-800">
                <div className="text-slate-400 text-[10px]">Tolls</div>
                <div className="font-mono font-bold text-rose-400">
                  ₹{summary.categoryTotals.TOLL || 0}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bilateral Settlement Matrix */}
        {summary?.settlementTransfers && summary.settlementTransfers.length > 0 && (
          <div className="rounded-2xl bg-obsidian/80 border border-slate-800 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-2.5 block">
              🤝 Bilateral Settlement Plan (Minimal Transfers)
            </span>
            <div className="space-y-2">
              {summary.settlementTransfers.map((s, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-1.5 font-medium text-slate-300 truncate">
                    <span className="font-bold text-rose-300 truncate">{s.fromTravelerName}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500 flex-shrink-0" />
                    <span className="font-bold text-emerald-300 truncate">{s.toTravelerName}</span>
                  </div>
                  <span className="font-mono font-black text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-500/40">
                    ₹{s.amount.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Presets Bar */}
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
            1-Tap Quick Log Presets
          </span>
          <div className="grid grid-cols-2 gap-2">
            {presets.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setTitle(p.title);
                  setAmount(p.amount);
                  setCategory(p.category);
                  setIsAddModalOpen(true);
                }}
                className="p-2 rounded-xl bg-obsidian hover:bg-obsidian-panel border border-slate-800 text-left text-xs font-medium text-slate-200 truncate transition"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Expense List */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Trip Expenses ({expenses.length})
            </span>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Bill
            </button>
          </div>

          <div className="space-y-2">
            {expenses.length === 0 ? (
              <div className="p-6 text-center rounded-2xl bg-obsidian/40 border border-dashed border-slate-800 text-xs text-slate-500">
                No trip expenses logged yet. Tap "Add Bill" or use a quick preset above.
              </div>
            ) : (
              expenses.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-obsidian/90 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-obsidian-panel flex items-center justify-center">
                      {getCategoryIcon(item.category)}
                    </div>
                    <div className="truncate">
                      <div className="font-bold text-slate-200 truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-400">
                        Paid by <span className="text-slate-300 font-semibold">{item.paidByTravelerName}</span> • Split {item.shares.length} ways
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="font-mono font-bold text-sm text-emerald-400">
                      ₹{item.amount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteExpense(item.id)}
                      className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-obsidian-panel transition"
                      title="Delete expense"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add Expense Modal */}
      <Dialog
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        aria-labelledby="add-expense-title"
        className="max-w-sm rounded-2xl bg-slate-950 border border-emerald-500/40 p-5"
      >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h4 id="add-expense-title" className="text-base font-bold text-slate-100 flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-emerald-400" />
                Add Highway Expense
              </h4>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close add expense"
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Expense Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Jio-BP DC Charging"
                  required
                  className="w-full bg-obsidian border border-slate-800 rounded-lg p-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="e.g. 650"
                  required
                  className="w-full bg-obsidian border border-slate-800 rounded-lg p-2 font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full bg-obsidian border border-slate-800 rounded-lg p-2 text-slate-100 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="CHARGING">⚡ Charging</option>
                    <option value="FOOD">🍽️ Food</option>
                    <option value="TOLL">🛣️ Toll</option>
                    <option value="FUEL">⛽ Fuel</option>
                    <option value="STAY">🏨 Stay</option>
                    <option value="OTHER">📦 Other</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Paid By</label>
                  <select
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className="w-full bg-obsidian border border-slate-800 rounded-lg p-2 text-slate-100 focus:outline-none focus:border-emerald-400"
                  >
                    {travelers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4 pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-obsidian-panel text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Save & Split
                </button>
              </div>
            </form>
      </Dialog>
    </Sheet>
  );
}
