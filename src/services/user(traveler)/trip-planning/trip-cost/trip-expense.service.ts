import { inject, injectable } from "inversify";
import { Types } from "mongoose";

import { TYPES } from "@/di/types";

import {
  CreateTripExpensePayload,
  ITripExpenseService,
  UpdateTripExpensePayload,
} from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";

import { ITripExpense } from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";

import { ITripExpenseRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-expense.repo.interface";

import { ITripRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip.repository.interface";

import { AppError } from "@/shared/errors/app.error";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

@injectable()
export class TripExpenseService implements ITripExpenseService {
  constructor(
    @inject(TYPES.TripExpenseRepository)
    private readonly _tripExpenseRepository: ITripExpenseRepository,

    @inject(TYPES.TripRepository)
    private readonly _tripRepository: ITripRepository,
  ) {}

  /**
   * Verify that the supplied tripId and threadId
   * belong to the same trip.
   */
  private async validateTrip(tripId: string, threadId: string): Promise<void> {
    if (!Types.ObjectId.isValid(tripId)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid trip ID");
    }

    if (!threadId || !threadId.trim()) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid thread ID");
    }

    const trip = await this._tripRepository.findByThreadId(threadId);

    if (!trip || trip._id.toString() !== tripId) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_NOT_FOUND);
    }
  }

  /**
   * Add a new expense or update an existing public transport expense
   * for the same journey segment.
   */
  async addExpense(data: CreateTripExpensePayload): Promise<ITripExpense> {
    await this.validateTrip(data.tripId, data.threadId);

    // Handle replacement for public transport expenses.
    if (data.category === "PUBLIC_TRANSPORT") {
      const existingExpenses = await this._tripExpenseRepository.findByTripIdAndCategory(
        data.tripId,
        "PUBLIC_TRANSPORT",
      );

      const from = String(data.details?.from ?? "")
        .trim()
        .toLowerCase();
      const to = String(data.details?.to ?? "")
        .trim()
        .toLowerCase();

      // Find an existing expense for the same journey segment.
      const existingExpense = existingExpenses.find((expense) => {
        const existingFrom = String(expense.details?.from ?? "")
          .trim()
          .toLowerCase();

        const existingTo = String(expense.details?.to ?? "")
          .trim()
          .toLowerCase();

        return existingFrom === from && existingTo === to;
      });

      // Update the existing expense instead of creating a duplicate.
      if (existingExpense) {
        const updatedExpense = await this._tripExpenseRepository.updateById(
          existingExpense._id.toString(),
          {
            title: data.title,
            amount: data.amount,
            currency: data.currency ?? "INR",
            costType: data.costType,
            status: data.status ?? "AVAILABLE",
            source: data.source ?? null,
            details: data.details ?? {},
          },
        );

        if (!updatedExpense) {
          throw new AppError(STATUS_CODES.NOT_FOUND, "Trip expense not found");
        }

        return updatedExpense;
      }
    }

    // Create a new expense if no matching segment exists.
    return this._tripExpenseRepository.create({
      ...data,
      tripId: new Types.ObjectId(data.tripId),
    });
  }

  /**
   * Get all expenses belonging to a trip.
   */
  async getExpensesByTripId(tripId: string, threadId: string): Promise<ITripExpense[]> {
    await this.validateTrip(tripId, threadId);

    return this._tripExpenseRepository.findByTripId(tripId);
  }

  /**
   * Get expenses belonging to a particular category.
   */
  async getExpensesByCategory(
    tripId: string,
    threadId: string,
    category: CreateTripExpensePayload["category"],
  ): Promise<ITripExpense[]> {
    await this.validateTrip(tripId, threadId);

    return this._tripExpenseRepository.findByTripIdAndCategory(tripId, category);
  }

  /**
   * Update an existing expense.
   */
  async updateExpense(
    expenseId: string,
    tripId: string,
    threadId: string,
    data: UpdateTripExpensePayload,
  ): Promise<ITripExpense> {
    await this.validateTrip(tripId, threadId);

    if (!Types.ObjectId.isValid(expenseId)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid expense ID");
    }

    const existingExpense = await this._tripExpenseRepository.findById(expenseId);

    if (!existingExpense || existingExpense.tripId.toString() !== tripId) {
      throw new AppError(STATUS_CODES.NOT_FOUND, "Trip expense not found");
    }

    const updatedExpense = await this._tripExpenseRepository.updateById(expenseId, data);

    if (!updatedExpense) {
      throw new AppError(STATUS_CODES.NOT_FOUND, "Trip expense not found");
    }

    return updatedExpense;
  }

  /**
   * Delete an existing expense.
   */
  async deleteExpense(expenseId: string, tripId: string, threadId: string): Promise<void> {
    await this.validateTrip(tripId, threadId);

    if (!Types.ObjectId.isValid(expenseId)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid expense ID");
    }

    const existingExpense = await this._tripExpenseRepository.findById(expenseId);

    if (!existingExpense || existingExpense.tripId.toString() !== tripId) {
      throw new AppError(STATUS_CODES.NOT_FOUND, "Trip expense not found");
    }

    await this._tripExpenseRepository.deleteById(expenseId);
  }
}
