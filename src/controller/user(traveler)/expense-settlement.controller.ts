import { inject, injectable } from "inversify";
import type { NextFunction, Request, Response } from "express";

import { TYPES } from "@/di/types";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

import { IExpenseSettlementService } from "@/interfaces/IServices/user(traveler)/trip-planning/expense-settlement.service.interface";

import { ResponseHandler } from "@/shared/http/responseHandler";

@injectable()
export class ExpenseSettlementController {
  constructor(
    @inject(TYPES.ExpenseSettlementService)
    private readonly _expenseSettlementService: IExpenseSettlementService,
  ) {}

  /**
   * Get automatic settlement suggestions.
   */
  getSettlementSuggestions = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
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

      const suggestions = await this._expenseSettlementService.getSettlementSuggestions(
        tripId,
        threadId,
      );

      ResponseHandler.success(
        res,
        STATUS_CODES.OK,
        "Settlement suggestions fetched successfully",
        suggestions,
      );
    } catch (error) {
      next(error);
    }
  };

  /**
   * Get member-wise expense and settlement balances.
   */
  getMemberBalances = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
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

      const balances = await this._expenseSettlementService.getMemberBalances(tripId, threadId);

      ResponseHandler.success(
        res,
        STATUS_CODES.OK,
        "Member balances fetched successfully",
        balances,
      );
    } catch (error) {
      next(error);
    }
  };

  /**
   * Get all settlements belonging to a trip.
   */
  getSettlementsByTripId = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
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

      const settlements = await this._expenseSettlementService.getSettlementsByTripId(
        tripId,
        threadId,
      );

      ResponseHandler.success(
        res,
        STATUS_CODES.OK,
        "Settlements fetched successfully",
        settlements,
      );
    } catch (error) {
      next(error);
    }
  };

  /**
   * Create a new repayment.
   */
  createSettlement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tripId, threadId, paidBy, paidTo, amount, currency } = req.body;

      if (typeof tripId !== "string" || !tripId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Trip ID is required");
        return;
      }

      if (typeof threadId !== "string" || !threadId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.INVALID_THREAD_ID);
        return;
      }

      if (
        typeof paidBy !== "string" ||
        !paidBy.trim() ||
        typeof paidTo !== "string" ||
        !paidTo.trim()
      ) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Payer and receiver IDs are required");
        return;
      }

      if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
        ResponseHandler.error(
          res,
          STATUS_CODES.BAD_REQUEST,
          "A valid settlement amount is required",
        );
        return;
      }

      const settlement = await this._expenseSettlementService.createSettlement({
        tripId,
        threadId,
        paidBy,
        paidTo,
        amount,
        currency,
      });

      ResponseHandler.success(
        res,
        STATUS_CODES.CREATED,
        "Settlement created successfully",
        settlement,
      );
    } catch (error) {
      next(error);
    }
  };

  /**
   * Mark a repayment as paid.
   */
  markSettlementAsPaid = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { settlementId } = req.params;
      const { tripId, threadId } = req.body;

      if (!settlementId || Array.isArray(settlementId)) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, "Settlement ID is required");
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

      const settlement = await this._expenseSettlementService.markSettlementAsPaid(
        settlementId,
        tripId,
        threadId,
      );

      ResponseHandler.success(
        res,
        STATUS_CODES.OK,
        "Settlement marked as paid successfully",
        settlement,
      );
    } catch (error) {
      next(error);
    }
  };
}
