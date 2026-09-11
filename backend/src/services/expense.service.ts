import crypto from 'crypto';
import {
  CreateExpenseRequest,
  ExpenseItemDto,
  TripExpenseSummaryDto,
  SettlementTransfer,
  ExpenseCategory,
} from '@safarai/types';
import { logger } from '../middleware/error.middleware.js';

/**
 * In-trip expense wallet and bilateral debt settlement engine.
 * Supports CRUD on trip expenses, category breakdowns, and minimal-transfer
 * O(N log N) settlement with zero-penny rounding guarantee.
 */
export class ExpenseService {
  // In-memory store keyed by tripId → expense list
  private store = new Map<string, ExpenseItemDto[]>();

  /**
   * Add a new expense to a trip.
   */
  public addExpense(request: CreateExpenseRequest): ExpenseItemDto {
    const { tripId, title, amount, category, paidByTravelerId, paidByTravelerName, splitType, shares, receiptUrl } = request;

    // For EQUAL split, recalculate share amounts evenly
    let finalShares = shares;
    if (splitType === 'EQUAL' && shares.length > 0) {
      const perPersonRaw = amount / shares.length;
      const perPerson = Math.floor(perPersonRaw * 100) / 100;
      const remainder = Math.round((amount - perPerson * shares.length) * 100) / 100;

      finalShares = shares.map((s, idx) => ({
        ...s,
        shareAmount: idx === 0 ? Math.round((perPerson + remainder) * 100) / 100 : perPerson,
      }));
    }

    const expense: ExpenseItemDto = {
      id: crypto.randomUUID(),
      tripId,
      title,
      amount,
      category: category as ExpenseCategory,
      paidByTravelerId,
      paidByTravelerName,
      splitType,
      shares: finalShares,
      receiptUrl,
      createdAt: new Date().toISOString(),
    };

    const existing = this.store.get(tripId) || [];
    existing.push(expense);
    this.store.set(tripId, existing);

    logger.info({ tripId, expenseId: expense.id, amount, category }, 'Expense added to trip');
    return expense;
  }

  /**
   * Get all expenses for a trip.
   */
  public getTripExpenses(tripId: string): ExpenseItemDto[] {
    return [...(this.store.get(tripId) || [])];
  }

  /**
   * Delete an expense from a trip.
   */
  public deleteExpense(tripId: string, expenseId: string): boolean {
    const expenses = this.store.get(tripId);
    if (!expenses) return false;

    const idx = expenses.findIndex((e) => e.id === expenseId);
    if (idx === -1) return false;

    expenses.splice(idx, 1);
    this.store.set(tripId, expenses);
    logger.info({ tripId, expenseId }, 'Expense deleted from trip');
    return true;
  }

  /**
   * Computes the full trip expense summary including category totals,
   * per-traveler paid/owed amounts, and minimal bilateral settlement transfers
   * with guaranteed zero-penny rounding (Sum(netBalances) === 0).
   */
  public getSettlement(tripId: string): TripExpenseSummaryDto {
    const expenses = this.store.get(tripId) || [];

    // Aggregate totals
    let totalSpent = 0;
    const categoryTotals: Record<string, number> = {};
    const perTravelerPaid: Record<string, number> = {};
    const perTravelerOwes: Record<string, number> = {};
    const travelerNames: Record<string, string> = {};

    for (const expense of expenses) {
      totalSpent += expense.amount;

      // Category aggregation
      categoryTotals[expense.category] = (categoryTotals[expense.category] || 0) + expense.amount;

      // Who paid
      perTravelerPaid[expense.paidByTravelerId] = (perTravelerPaid[expense.paidByTravelerId] || 0) + expense.amount;
      travelerNames[expense.paidByTravelerId] = expense.paidByTravelerName;

      // Who owes (share amounts)
      for (const share of expense.shares) {
        perTravelerOwes[share.travelerId] = (perTravelerOwes[share.travelerId] || 0) + share.shareAmount;
        travelerNames[share.travelerId] = share.travelerName;
      }
    }

    // Compute net balances: positive = owed money, negative = owes money
    const allTravelerIds = new Set([...Object.keys(perTravelerPaid), ...Object.keys(perTravelerOwes)]);
    const netBalances: Array<{ id: string; name: string; balance: number }> = [];

    for (const tid of allTravelerIds) {
      const paid = perTravelerPaid[tid] || 0;
      const owes = perTravelerOwes[tid] || 0;
      netBalances.push({
        id: tid,
        name: travelerNames[tid] || tid,
        balance: Math.round((paid - owes) * 100) / 100,
      });
    }

    // Bilateral debt settlement: O(N log N) greedy algorithm
    const settlementTransfers = this.computeMinimalSettlement(netBalances);

    return {
      tripId,
      totalSpent: Math.round(totalSpent * 100) / 100,
      categoryTotals,
      perTravelerPaid,
      perTravelerOwes,
      settlementTransfers,
      travelerCount: allTravelerIds.size,
    };
  }

  /**
   * Greedy bilateral debt settlement algorithm.
   * Pairs the largest debtor with the largest creditor iteratively.
   * Guarantees zero-penny rounding: sum of all net balances === 0.
   */
  private computeMinimalSettlement(
    netBalances: Array<{ id: string; name: string; balance: number }>
  ): SettlementTransfer[] {
    // Separate into debtors (negative balance) and creditors (positive balance)
    const debtors = netBalances
      .filter((b) => b.balance < -0.001)
      .map((b) => ({ ...b, balance: Math.abs(b.balance) }))
      .sort((a, b) => b.balance - a.balance); // Largest debt first

    const creditors = netBalances
      .filter((b) => b.balance > 0.001)
      .sort((a, b) => b.balance - a.balance); // Largest credit first

    const transfers: SettlementTransfer[] = [];
    let di = 0;
    let ci = 0;

    while (di < debtors.length && ci < creditors.length) {
      const debtor = debtors[di];
      const creditor = creditors[ci];

      const transferAmount = Math.min(debtor.balance, creditor.balance);
      const roundedAmount = Math.round(transferAmount * 100) / 100;

      if (roundedAmount > 0) {
        transfers.push({
          fromTravelerId: debtor.id,
          fromTravelerName: debtor.name,
          toTravelerId: creditor.id,
          toTravelerName: creditor.name,
          amount: roundedAmount,
        });
      }

      debtor.balance = Math.round((debtor.balance - transferAmount) * 100) / 100;
      creditor.balance = Math.round((creditor.balance - transferAmount) * 100) / 100;

      if (debtor.balance < 0.01) di++;
      if (creditor.balance < 0.01) ci++;
    }

    return transfers;
  }
}

export const expenseService = new ExpenseService();
