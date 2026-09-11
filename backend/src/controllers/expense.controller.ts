import { Request, Response, NextFunction } from 'express';
import { CreateExpenseRequestSchema, ApiResponse } from '@safarai/types';
import { expenseService } from '../services/expense.service.js';

export class ExpenseController {
  /**
   * Add a trip expense.
   * POST /api/v1/trips/:tripId/expenses
   */
  async addExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = CreateExpenseRequestSchema.parse({
        ...req.body,
        tripId: req.params.tripId,
      });
      const expense = expenseService.addExpense(validated);

      const response: ApiResponse<typeof expense> = {
        success: true,
        data: expense,
      };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * List all expenses for a trip.
   * GET /api/v1/trips/:tripId/expenses
   */
  async listExpenses(req: Request, res: Response, _next: NextFunction): Promise<void> {
    const expenses = expenseService.getTripExpenses(req.params.tripId);
    res.status(200).json({ success: true, data: expenses });
  }

  /**
   * Get settlement matrix (who-owes-who).
   * GET /api/v1/trips/:tripId/expenses/settlement
   */
  async getSettlement(req: Request, res: Response, _next: NextFunction): Promise<void> {
    const settlement = expenseService.getSettlement(req.params.tripId);
    res.status(200).json({ success: true, data: settlement });
  }

  /**
   * Delete a specific expense.
   * DELETE /api/v1/trips/:tripId/expenses/:expenseId
   */
  async deleteExpense(req: Request, res: Response, _next: NextFunction): Promise<void> {
    const success = expenseService.deleteExpense(req.params.tripId, req.params.expenseId);
    if (!success) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Expense not found' } });
      return;
    }
    res.status(200).json({ success: true, data: { deleted: true } });
  }
}

export const expenseController = new ExpenseController();
