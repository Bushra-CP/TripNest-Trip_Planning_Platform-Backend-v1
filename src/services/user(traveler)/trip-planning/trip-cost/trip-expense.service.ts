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

import { IMemberRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/member.repo.interface";

@injectable()
export class TripExpenseService implements ITripExpenseService {
  constructor(
    @inject(TYPES.TripExpenseRepository)
    private readonly _tripExpenseRepository: ITripExpenseRepository,

    @inject(TYPES.TripRepository)
    private readonly _tripRepository: ITripRepository,

    @inject(TYPES.MemberRepository)
    private readonly _memberRepository: IMemberRepository,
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
   * Validate public transportation fare details.
   */
  private calculatePublicTransportAmount(
    pricePerPassenger: number,
    passengerCount: number,
  ): number {
    if (!Number.isFinite(pricePerPassenger) || pricePerPassenger <= 0) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Fare per passenger must be greater than zero.");
    }

    if (!Number.isInteger(passengerCount) || passengerCount < 1) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "Passenger count must be a positive whole number.",
      );
    }

    return Math.round(pricePerPassenger * passengerCount * 100) / 100;
  }

  /**
   * Validate payment contributors and expense participants.
   * All referenced users must belong to the trip.
   */
  private async validateExpenseMembers(
    tripId: string,
    data: {
      payments?: { userId: string; amount: number }[];
      splitBetween?: string[];
      memberShares?: { userId: string; amount: number }[];
    },
  ): Promise<void> {
    const payments = data.payments ?? [];
    const splitBetween = data.splitBetween ?? [];
    const memberShares = data.memberShares ?? [];

    const userIds = [
      ...payments.map((payment) => payment.userId),
      ...splitBetween,
      ...memberShares.map((share) => share.userId),
    ];

    if (userIds.some((id) => !Types.ObjectId.isValid(id))) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "One or more expense member IDs are invalid.");
    }

    if (payments.some((payment) => !Number.isFinite(payment.amount) || payment.amount <= 0)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Payment amounts must be greater than zero.");
    }

    if (memberShares.some((share) => !Number.isFinite(share.amount) || share.amount < 0)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Member share amounts cannot be negative.");
    }

    const paymentUserIds = payments.map((payment) => payment.userId.toLowerCase());

    if (new Set(paymentUserIds).size !== paymentUserIds.length) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "A member cannot be added as a payment contributor more than once.",
      );
    }

    const normalizedSplitBetween = splitBetween.map((id) => id.toLowerCase());

    if (new Set(normalizedSplitBetween).size !== normalizedSplitBetween.length) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "Duplicate members are not allowed in an expense split.",
      );
    }

    const shareUserIds = memberShares.map((share) => share.userId.toLowerCase());

    if (new Set(shareUserIds).size !== shareUserIds.length) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "A member cannot have multiple share entries for the same expense.",
      );
    }

    if (userIds.length === 0) {
      return;
    }

    const members = await this._memberRepository.findByTripId(tripId);

    const memberIds = members.map((member) => member.userId._id.toString().toLowerCase());

    const invalidMembers = userIds.filter((userId) => !memberIds.includes(userId.toLowerCase()));

    if (invalidMembers.length > 0) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "One or more expense contributors or participants are not members of this trip.",
      );
    }
  }

  /**
   * Convert payment and splitting payloads into MongoDB ObjectIds.
   */
  private convertMemberReferences(data: {
    payments?: { userId: string; amount: number }[] | undefined;
    splitBetween?: string[] | undefined;
    memberShares?: { userId: string; amount: number }[] | undefined;
  }) {
    return {
      ...(data.payments !== undefined && {
        payments: data.payments.map((payment) => ({
          userId: new Types.ObjectId(payment.userId),
          amount: payment.amount,
        })),
      }),

      ...(data.splitBetween !== undefined && {
        splitBetween: data.splitBetween.map((userId) => new Types.ObjectId(userId)),
      }),

      ...(data.memberShares !== undefined && {
        memberShares: data.memberShares.map((share) => ({
          userId: new Types.ObjectId(share.userId),
          amount: share.amount,
        })),
      }),
    };
  }

  /**
   * Add a new expense or update an existing public transport expense
   * for the same journey segment.
   */
  async addExpense(data: CreateTripExpensePayload): Promise<ITripExpense> {
    await this.validateTrip(data.tripId, data.threadId);

    await this.validateExpenseMembers(data.tripId, data);

    // Calculate public transportation total.
    let amount = data.amount;

    if (data.category === "PUBLIC_TRANSPORT") {
      if (data.pricePerPassenger != null || data.passengerCount != null) {
        if (data.pricePerPassenger == null) {
          throw new AppError(STATUS_CODES.BAD_REQUEST, "Fare per passenger is required.");
        }

        const passengerCount = data.passengerCount ?? 1;

        amount = this.calculatePublicTransportAmount(data.pricePerPassenger, passengerCount);
      }
    }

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

      const existingExpense = existingExpenses.find((expense) => {
        const existingFrom = String(expense.details?.from ?? "")
          .trim()
          .toLowerCase();

        const existingTo = String(expense.details?.to ?? "")
          .trim()
          .toLowerCase();

        return existingFrom === from && existingTo === to;
      });

      if (existingExpense) {
        const updatedExpense = await this._tripExpenseRepository.updateById(
          existingExpense._id.toString(),
          {
            title: data.title,
            amount,
            currency: data.currency ?? "INR",
            costType: data.costType,
            status: data.status ?? "AVAILABLE",
            source: data.source ?? null,
            details: data.details ?? {},
            pricePerPassenger: data.pricePerPassenger ?? null,
            passengerCount: data.pricePerPassenger != null ? (data.passengerCount ?? 1) : null,
            splitType: data.splitType,
            ...this.convertMemberReferences(data),
          },
        );

        if (!updatedExpense) {
          throw new AppError(STATUS_CODES.NOT_FOUND, "Trip expense not found");
        }

        return updatedExpense;
      }
    }

    // Create a new expense if no matching segment exists.
    const { threadId: _threadId, payments, splitBetween, memberShares, ...expenseData } = data;

    return this._tripExpenseRepository.create({
      ...expenseData,

      amount,

      tripId: new Types.ObjectId(data.tripId),

      ...(data.category === "PUBLIC_TRANSPORT" && {
        pricePerPassenger: data.pricePerPassenger ?? null,
        passengerCount: data.pricePerPassenger != null ? (data.passengerCount ?? 1) : null,
      }),

      ...this.convertMemberReferences({
        payments,
        splitBetween,
        memberShares,
      }),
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

    await this.validateExpenseMembers(tripId, data);

    let expenseData: UpdateTripExpensePayload & { amount?: number | null } = {
      ...data,
    };

    // Recalculate total whenever passenger details are edited.
    if (
      existingExpense.category === "PUBLIC_TRANSPORT" &&
      (data.pricePerPassenger !== undefined || data.passengerCount !== undefined)
    ) {
      const pricePerPassenger = data.pricePerPassenger ?? existingExpense.pricePerPassenger;

      const passengerCount = data.passengerCount ?? existingExpense.passengerCount ?? 1;

      if (pricePerPassenger == null) {
        throw new AppError(
          STATUS_CODES.BAD_REQUEST,
          "Fare per passenger is required to calculate the total.",
        );
      }

      const amount = this.calculatePublicTransportAmount(pricePerPassenger, passengerCount);

      expenseData = {
        ...expenseData,
        pricePerPassenger,
        passengerCount,
        amount,
      };
    }

    // Separate fields that need ObjectId conversion.
    const { payments, splitBetween, memberShares, ...otherExpenseData } = expenseData;

    const updatedExpense = await this._tripExpenseRepository.updateById(expenseId, {
      ...otherExpenseData,

      ...this.convertMemberReferences({
        payments,
        splitBetween,
        memberShares,
      }),
    });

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
