import { z } from 'zod';

// ==========================================
// Expense Category & Item Types
// ==========================================

export const ExpenseCategoryEnum = {
  CHARGING: 'CHARGING',
  FUEL: 'FUEL',
  FOOD: 'FOOD',
  STAY: 'STAY',
  TOLL: 'TOLL',
  OTHER: 'OTHER',
} as const;
export type ExpenseCategory = (typeof ExpenseCategoryEnum)[keyof typeof ExpenseCategoryEnum];
export const expenseCategorySchema = z.nativeEnum(ExpenseCategoryEnum);

export const ExpenseShareSchema = z.object({
  travelerId: z.string().min(1).max(100),
  travelerName: z.string().min(1).max(100),
  shareAmount: z.number().min(0).max(10_000_000),
});
export type ExpenseShare = z.infer<typeof ExpenseShareSchema>;

export const CreateExpenseRequestSchema = z.object({
  // Bounds (R1-E): an in-memory store, so sizes are capped.
  tripId: z.string().min(1).max(100),
  title: z.string().min(2).max(200),
  amount: z.number().positive().max(10_000_000),
  category: expenseCategorySchema,
  paidByTravelerId: z.string().min(1).max(100),
  paidByTravelerName: z.string().min(1).max(100),
  splitType: z.enum(['EQUAL', 'CUSTOM']).default('EQUAL'),
  shares: z.array(ExpenseShareSchema).min(1).max(50),
  receiptUrl: z.string().url().max(2000).optional(),
});
export type CreateExpenseRequest = z.infer<typeof CreateExpenseRequestSchema>;

export interface ExpenseItemDto {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByTravelerId: string;
  paidByTravelerName: string;
  splitType: 'EQUAL' | 'CUSTOM';
  shares: ExpenseShare[];
  receiptUrl?: string;
  createdAt: string;
}

export interface SettlementTransfer {
  fromTravelerId: string;
  fromTravelerName: string;
  toTravelerId: string;
  toTravelerName: string;
  amount: number;
}

export interface TripExpenseSummaryDto {
  tripId: string;
  totalSpent: number;
  categoryTotals: Record<string, number>;
  perTravelerPaid: Record<string, number>;
  perTravelerOwes: Record<string, number>;
  settlementTransfers: SettlementTransfer[];
  travelerCount: number;
}
