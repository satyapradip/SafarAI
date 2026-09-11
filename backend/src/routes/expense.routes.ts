import { Router } from 'express';
import { expenseController } from '../controllers/expense.controller.js';

const router = Router();

router.post('/:tripId/expenses', (req, res, next) =>
  expenseController.addExpense(req, res, next)
);

router.get('/:tripId/expenses', (req, res, next) =>
  expenseController.listExpenses(req, res, next)
);

router.get('/:tripId/expenses/settlement', (req, res, next) =>
  expenseController.getSettlement(req, res, next)
);

router.delete('/:tripId/expenses/:expenseId', (req, res, next) =>
  expenseController.deleteExpense(req, res, next)
);

export const expenseRoutes: Router = router;
