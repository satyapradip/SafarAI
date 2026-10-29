import { Request, Response, NextFunction } from 'express';
import { CreateExpenseRequestSchema, ApiResponse } from '@safarai/types';
import { expenseService } from '../services/expense.service.js';
import { assertTripScopeOwnedBy } from '../services/trip-access.service.js';
import { NotFoundError, UnauthorizedError } from '../middleware/error.middleware.js';

/**
 * The trip whose expenses the request addresses, once the caller is confirmed as its owner (R1-B).
 * Another user's trip answers 404 before the expense store is read or changed.
 */
async function ownedTripId(req: Request): Promise<string> {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  const { tripId } = req.params;
  await assertTripScopeOwnedBy(tripId, req.user.sub);
  return tripId;
}

export class ExpenseController {
  /**
   * Add a trip expense.
   * POST /api/v1/trips/:tripId/expenses
   */
  async addExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tripId = await ownedTripId(req);
      const validated = CreateExpenseRequestSchema.parse({
        ...req.body,
        tripId,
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
  async listExpenses(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const expenses = expenseService.getTripExpenses(await ownedTripId(req));
      res.status(200).json({ success: true, data: expenses });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get settlement matrix (who-owes-who).
   * GET /api/v1/trips/:tripId/expenses/settlement
   */
  async getSettlement(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const settlement = expenseService.getSettlement(await ownedTripId(req));
      res.status(200).json({ success: true, data: settlement });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Delete a specific expense.
   * DELETE /api/v1/trips/:tripId/expenses/:expenseId
   */
  async deleteExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const success = expenseService.deleteExpense(await ownedTripId(req), req.params.expenseId);
      if (!success) {
        throw new NotFoundError('Expense');
      }
      res.status(200).json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  }
}

export const expenseController = new ExpenseController();
