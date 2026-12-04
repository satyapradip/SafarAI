import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { CreateExpenseRequestSchema, ApiResponse } from '@safarai/types';
import { expenseService } from '../services/expense.service.js';
import { assertTripScopeOwnedBy, isIntentSessionId } from '../services/trip-access.service.js';
import { NotFoundError, UnauthorizedError } from '../middleware/error.middleware.js';

/**
 * The trip whose expenses the request addresses, once the caller is confirmed as its owner (R1-B).
 * Another user's trip answers 404 before the expense store is read or changed.
 */
async function ownedTrip(req: Request) {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  const { tripId } = req.params;
  await assertTripScopeOwnedBy(tripId, req.user.sub);
  return { tripId, userId: req.user.sub, temporary: isIntentSessionId(tripId) };
}

const expenseIdSchema = z.string().uuid();

export class ExpenseController {
  /**
   * Add a trip expense.
   * POST /api/v1/trips/:tripId/expenses
   */
  async addExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { tripId, userId, temporary } = await ownedTrip(req);
      const validated = CreateExpenseRequestSchema.parse({
        ...req.body,
        tripId,
      });
      const expense = temporary ? expenseService.addExpense(validated) : await expenseService.addSavedExpense(userId, validated);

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
      const { tripId, userId, temporary } = await ownedTrip(req);
      const expenses = temporary ? expenseService.getTripExpenses(tripId) : await expenseService.getSavedExpenses(tripId, userId);
      res.setHeader('Cache-Control', 'no-store');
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
      const { tripId, userId, temporary } = await ownedTrip(req);
      const expenses = temporary ? expenseService.getTripExpenses(tripId) : await expenseService.getSavedExpenses(tripId, userId);
      const settlement = expenseService.calculateSettlement(tripId, expenses);
      res.setHeader('Cache-Control', 'no-store');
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
      const { tripId, userId, temporary } = await ownedTrip(req);
      const { expenseId } = req.params;
      if (!expenseIdSchema.safeParse(expenseId).success) throw new NotFoundError('Expense');
      const success = temporary ? expenseService.deleteExpense(tripId, expenseId) : await expenseService.deleteSavedExpense(tripId, expenseId, userId);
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
