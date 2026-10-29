import { Router } from 'express';
import { expenseController } from '../controllers/expense.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Expenses are account state: the trip's owner only (R1-B), checked in the controller.
router.post('/:tripId/expenses', authenticate, (req, res, next) =>
  expenseController.addExpense(req, res, next)
);
router.get('/:tripId/expenses', authenticate, (req, res, next) =>
  expenseController.listExpenses(req, res, next)
);
router.get('/:tripId/expenses/settlement', authenticate, (req, res, next) =>
  expenseController.getSettlement(req, res, next)
);
router.delete('/:tripId/expenses/:expenseId', authenticate, (req, res, next) =>
  expenseController.deleteExpense(req, res, next)
);

export const expenseRoutes: Router = router;
