import { describe, it, expect } from 'vitest';
import { expenseService } from '../../services/expense.service.js';

describe('ExpenseService & Bilateral Debt Settlement Engine (Phase 5C)', () => {
  const tripId = `test-trip-${Date.now()}`;

  const travelers = [
    { id: 'usr-1', name: 'Rohan (Driver)' },
    { id: 'usr-2', name: 'Priya' },
    { id: 'usr-3', name: 'Amit' },
    { id: 'usr-4', name: 'Sneha' },
  ];

  it('should add expenses across multiple categories and retrieve them correctly', () => {
    // 1. DC Fast Charge paid by Rohan
    const exp1 = expenseService.addExpense({
      tripId,
      title: 'Tata Power 60kW DC Fast Charge',
      amount: 600,
      category: 'CHARGING',
      paidByTravelerId: travelers[0].id,
      paidByTravelerName: travelers[0].name,
      splitType: 'EQUAL',
      shares: travelers.map((t) => ({
        travelerId: t.id,
        travelerName: t.name,
        shareAmount: 150,
      })),
    });

    expect(exp1.id).toBeDefined();
    expect(exp1.category).toBe('CHARGING');

    // 2. Dhaba Dinner paid by Priya
    const exp2 = expenseService.addExpense({
      tripId,
      title: 'Dinner at Royal Dhaba',
      amount: 1200,
      category: 'FOOD',
      paidByTravelerId: travelers[1].id,
      paidByTravelerName: travelers[1].name,
      splitType: 'EQUAL',
      shares: travelers.map((t) => ({
        travelerId: t.id,
        travelerName: t.name,
        shareAmount: 300,
      })),
    });

    // 3. Toll paid by Amit
    const exp3 = expenseService.addExpense({
      tripId,
      title: 'Expressway Toll Plaza',
      amount: 320,
      category: 'TOLL',
      paidByTravelerId: travelers[2].id,
      paidByTravelerName: travelers[2].name,
      splitType: 'EQUAL',
      shares: travelers.map((t) => ({
        travelerId: t.id,
        travelerName: t.name,
        shareAmount: 80,
      })),
    });

    const allExpenses = expenseService.getTripExpenses(tripId);
    expect(allExpenses.length).toBe(3);
  });

  it('should compute zero-penny discrepancy across 4 travelers with bilateral debt minimization', () => {
    const settlement = expenseService.getSettlement(tripId);

    expect(settlement.totalSpent).toBe(600 + 1200 + 320); // 2120
    expect(settlement.categoryTotals.CHARGING).toBe(600);
    expect(settlement.categoryTotals.FOOD).toBe(1200);
    expect(settlement.categoryTotals.TOLL).toBe(320);
    expect(settlement.travelerCount).toBe(4);

    // Verify Zero-Penny Discrepancy Guarantee:
    // Total transferred from debtors must equal total received by creditors
    const totalTransfers = settlement.settlementTransfers.reduce((acc, t) => acc + t.amount, 0);

    // Calculate expected net creditor sum
    // Per-traveler share = 2120 / 4 = 530
    // Rohan paid 600 -> owes 530 -> Net +70 (creditor)
    // Priya paid 1200 -> owes 530 -> Net +670 (creditor)
    // Amit paid 320 -> owes 530 -> Net -210 (debtor)
    // Sneha paid 0 -> owes 530 -> Net -530 (debtor)
    // Total debtor amount = 210 + 530 = 740
    // Total creditor amount = 70 + 670 = 740
    expect(Math.round(totalTransfers)).toBe(740);

    // Minimal transfer count verification: At most (N - 1) transfers for N travelers
    expect(settlement.settlementTransfers.length).toBeLessThanOrEqual(travelers.length - 1);

    // Each transfer must have valid from and to traveler references
    settlement.settlementTransfers.forEach((t) => {
      expect(t.fromTravelerId).not.toBe(t.toTravelerId);
      expect(t.amount).toBeGreaterThan(0);
    });
  });

  it('should delete an expense and dynamically update settlement matrix', () => {
    const expenses = expenseService.getTripExpenses(tripId);
    const expenseToDelete = expenses[0];

    const deleted = expenseService.deleteExpense(tripId, expenseToDelete.id);
    expect(deleted).toBe(true);

    const updatedExpenses = expenseService.getTripExpenses(tripId);
    expect(updatedExpenses.length).toBe(expenses.length - 1);

    const updatedSettlement = expenseService.getSettlement(tripId);
    expect(updatedSettlement.totalSpent).toBe(1200 + 320);
  });
});
