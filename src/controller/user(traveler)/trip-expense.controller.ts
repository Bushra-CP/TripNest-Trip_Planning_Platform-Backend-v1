import { inject, injectable } from "inversify";
import type { NextFunction, Request, Response } from "express";

import { TYPES } from "@/di/types";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

import { ITripExpenseService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";

import { TripExpenseCategory } from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";

import { ResponseHandler } from "@/shared/http/responseHandler";
import { AIPlanningService } from "@/services/user(traveler)/trip-planning/ai-planning/ai-planning.service";

@injectable()
export class TripExpenseController {
  constructor(
    @inject(TYPES.TripExpenseService)
    private readonly _tripExpenseService: ITripExpenseService,

    @inject(TYPES.AIPlanningService)
    private readonly _aiPlanningService: AIPlanningService,
  ) {}

  // Add expense
  addExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const {
        tripId,
        threadId,
        category,
        title,
        amount,
        currency,
        costType,
        status,
        source,
        details,
        payments,
        splitBetween,
        splitType,
        memberShares,
        pricePerPassenger,
        passengerCount,
      } = req.body;

      if (typeof tripId !== "string" || !tripId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Trip ID is required");
        return;
      }

      if (typeof threadId !== "string" || !threadId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.INVALID_THREAD_ID);
        return;
      }

      if (!category || !title || !costType) {
        ResponseHandler.error(
          res,
          STATUS_CODES.BAD_REQUEST,
          "Category, title and cost type are required",
        );
        return;
      }

      const expense = await this._tripExpenseService.addExpense({
        tripId,
        threadId,
        category,
        title,
        amount,
        currency,
        costType,
        status,
        source,
        details,
        payments,
        splitBetween,
        splitType,
        memberShares,
        pricePerPassenger,
        passengerCount,
      });

      if (category === "PUBLIC_TRANSPORT") {
        const conversationHistory = await this._aiPlanningService.confirmPublicTransport(threadId);

        ResponseHandler.success(res, STATUS_CODES.CREATED, "Trip expense added successfully", {
          expense,
          conversationHistory,
        });

        return;
      }

      ResponseHandler.success(
        res,
        STATUS_CODES.CREATED,
        "Trip expense added successfully",
        expense,
      );
    } catch (error) {
      next(error);
    }
  };

  // Get all expenses
  getExpensesByTripId = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tripId } = req.params;
      const { threadId } = req.query;

      if (!tripId || Array.isArray(tripId)) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Trip ID is required");
        return;
      }

      if (typeof threadId !== "string" || !threadId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.INVALID_THREAD_ID);
        return;
      }

      const expenses = await this._tripExpenseService.getExpensesByTripId(tripId, threadId);

      ResponseHandler.success(res, STATUS_CODES.OK, "Trip expenses fetched successfully", expenses);
    } catch (error) {
      next(error);
    }
  };

  // Get expenses by category
  getExpensesByCategory = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { tripId, category } = req.params;
      const { threadId } = req.query;

      const validCategories: TripExpenseCategory[] = [
        "PRIVATE_TRANSPORT",
        "PUBLIC_TRANSPORT",
        "ACCOMMODATION",
        "FOOD",
        "ACTIVITIES",
        "OTHER",
      ];

      if (!tripId || Array.isArray(tripId)) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Trip ID is required");
        return;
      }

      if (typeof threadId !== "string" || !threadId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.INVALID_THREAD_ID);
        return;
      }

      if (!validCategories.includes(category as TripExpenseCategory)) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Invalid expense category");
        return;
      }

      const expenses = await this._tripExpenseService.getExpensesByCategory(
        tripId,
        threadId,
        category as TripExpenseCategory,
      );

      ResponseHandler.success(res, STATUS_CODES.OK, "Trip expenses fetched successfully", expenses);
    } catch (error) {
      next(error);
    }
  };

  // Update expense
  updateExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { expenseId } = req.params;
      const { tripId, threadId, ...updateData } = req.body;

      if (!expenseId || Array.isArray(expenseId)) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Expense ID is required");
        return;
      }

      if (typeof tripId !== "string" || !tripId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Trip ID is required");
        return;
      }

      if (typeof threadId !== "string" || !threadId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.INVALID_THREAD_ID);
        return;
      }

      const expense = await this._tripExpenseService.updateExpense(
        expenseId,
        tripId,
        threadId,
        updateData,
      );

      ResponseHandler.success(res, STATUS_CODES.OK, "Trip expense updated successfully", expense);
    } catch (error) {
      next(error);
    }
  };

  // Delete expense
  deleteExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { expenseId } = req.params;
      const { tripId, threadId } = req.query;

      if (!expenseId || Array.isArray(expenseId)) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Expense ID is required");
        return;
      }

      if (typeof tripId !== "string" || !tripId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Trip ID is required");
        return;
      }

      if (typeof threadId !== "string" || !threadId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.INVALID_THREAD_ID);
        return;
      }

      await this._tripExpenseService.deleteExpense(expenseId, tripId, threadId);

      ResponseHandler.success(res, STATUS_CODES.OK, "Trip expense deleted successfully", null);
    } catch (error) {
      next(error);
    }
  };
}
