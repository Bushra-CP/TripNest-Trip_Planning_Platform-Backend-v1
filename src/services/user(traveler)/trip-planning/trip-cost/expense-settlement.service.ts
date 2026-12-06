import { inject, injectable } from "inversify";
import { Types } from "mongoose";

import { TYPES } from "@/di/types";

import {
  CreateExpenseSettlementPayload,
  IExpenseSettlementService,
  SettlementSuggestion,
  MemberBalanceSummary,
} from "@/interfaces/IServices/user(traveler)/trip-planning/expense-settlement.service.interface";

import { IExpenseSettlement } from "@/interfaces/IModel/trip-planning/expense-settlement.model.interface";

import { IExpenseSettlementRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/expense-settlement.repo.interface";

import { ITripExpenseRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-expense.repo.interface";

import { ITripRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip.repository.interface";

import { IMemberRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/member.repo.interface";

import { AppError } from "@/shared/errors/app.error";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

@injectable()
export class ExpenseSettlementService implements IExpenseSettlementService {
  constructor(
    @inject(TYPES.ExpenseSettlementRepository)
    private readonly _settlementRepository: IExpenseSettlementRepository,

    @inject(TYPES.TripExpenseRepository)
    private readonly _tripExpenseRepository: ITripExpenseRepository,

    @inject(TYPES.TripRepository)
    private readonly _tripRepository: ITripRepository,

    @inject(TYPES.MemberRepository)
    private readonly _memberRepository: IMemberRepository,
  ) {}

  /**
   * Validate the trip and ensure it is a group trip.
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

    if (trip.tripMode !== "group") {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "Expense settlements are available only for group trips.",
      );
    }
  }

  /**
   * Calculate complete financial information for every trip member.
   *
   * totalPaid:
   * Total contributions made towards expenses.
   *
   * totalShare:
   * Total expense amount assigned to the member.
   *
   * settlementPaid:
   * Total repayments made by the member.
   *
   * settlementReceived:
   * Total repayments received by the member.
   *
   * balance:
   * totalPaid - totalShare + settlementPaid - settlementReceived
   *
   * Positive balance = member should receive money.
   * Negative balance = member owes money.
   *
   * Pending and paid settlements are both included
   * to prevent duplicate repayment suggestions.
   */
  private async calculateMemberBalances(tripId: string): Promise<MemberBalanceSummary[]> {
    const [expenses, settlements, members] = await Promise.all([
      this._tripExpenseRepository.findByTripId(tripId),
      this._settlementRepository.findByTripId(tripId),
      this._memberRepository.findByTripId(tripId),
    ]);

    const balances = new Map<string, MemberBalanceSummary>();

    // Initialize financial information for every trip member.
    for (const member of members) {
      const userId = member.userId._id.toString().toLowerCase();

      balances.set(userId, {
        userId,
        totalPaid: 0,
        totalShare: 0,
        settlementPaid: 0,
        settlementReceived: 0,
        balance: 0,
      });
    }

    // Calculate actual expense contributions and shares.
    for (const expense of expenses) {
      for (const payment of expense.payments ?? []) {
        const userId = payment.userId.toString().toLowerCase();
        const member = balances.get(userId);

        if (member) {
          member.totalPaid += payment.amount;
        }
      }

      for (const share of expense.memberShares ?? []) {
        const userId = share.userId.toString().toLowerCase();
        const member = balances.get(userId);

        if (member) {
          member.totalShare += share.amount;
        }
      }
    }

    // Calculate repayments made and received.
    for (const settlement of settlements) {
      const paidBy = settlement.paidBy.toString().toLowerCase();
      const paidTo = settlement.paidTo.toString().toLowerCase();

      const payer = balances.get(paidBy);
      const receiver = balances.get(paidTo);

      if (payer) {
        payer.settlementPaid += settlement.amount;
      }

      if (receiver) {
        receiver.settlementReceived += settlement.amount;
      }
    }

    // Calculate the final outstanding balance.
    for (const member of balances.values()) {
      member.balance =
        member.totalPaid - member.totalShare + member.settlementPaid - member.settlementReceived;
    }

    return Array.from(balances.values());
  }

  /**
   * Automatically match members who owe money
   * with members who should receive money.
   */
  private generateSuggestions(balances: MemberBalanceSummary[]): SettlementSuggestion[] {
    const creditors = balances
      .filter((member) => member.balance > 0.001)
      .map((member) => ({
        userId: member.userId,
        amount: Math.round(member.balance * 100),
      }));

    const debtors = balances
      .filter((member) => member.balance < -0.001)
      .map((member) => ({
        userId: member.userId,
        amount: Math.round(Math.abs(member.balance) * 100),
      }));

    const suggestions: SettlementSuggestion[] = [];

    let creditorIndex = 0;
    let debtorIndex = 0;

    while (creditorIndex < creditors.length && debtorIndex < debtors.length) {
      const creditor = creditors[creditorIndex];
      const debtor = debtors[debtorIndex];

      if (!creditor || !debtor) {
        break;
      }

      const settlementAmount = Math.min(creditor.amount, debtor.amount);

      if (settlementAmount > 0) {
        suggestions.push({
          paidBy: debtor.userId,
          paidTo: creditor.userId,
          amount: settlementAmount / 100,
        });
      }

      creditor.amount -= settlementAmount;
      debtor.amount -= settlementAmount;

      if (creditor.amount === 0) {
        creditorIndex++;
      }

      if (debtor.amount === 0) {
        debtorIndex++;
      }
    }

    return suggestions;
  }

  /**
   * Validate that both users belong to the trip.
   */
  private async validateSettlementMembers(
    tripId: string,
    paidBy: string,
    paidTo: string,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(paidBy) || !Types.ObjectId.isValid(paidTo)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid settlement member ID");
    }

    if (paidBy.toLowerCase() === paidTo.toLowerCase()) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "A member cannot settle an expense with themselves.",
      );
    }

    const [payer, receiver] = await Promise.all([
      this._memberRepository.findByTripAndUser(tripId, paidBy),
      this._memberRepository.findByTripAndUser(tripId, paidTo),
    ]);

    if (!payer || !receiver) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Both members must belong to this trip.");
    }
  }

  /**
   * Get complete financial breakdown for every group member.
   */
  async getMemberBalances(tripId: string, threadId: string): Promise<MemberBalanceSummary[]> {
    await this.validateTrip(tripId, threadId);

    return this.calculateMemberBalances(tripId);
  }

  /**
   * Generate automatic repayment suggestions for a group trip.
   */
  async getSettlementSuggestions(
    tripId: string,
    threadId: string,
  ): Promise<SettlementSuggestion[]> {
    await this.validateTrip(tripId, threadId);

    const balances = await this.calculateMemberBalances(tripId);

    return this.generateSuggestions(balances);
  }

  /**
   * Create a repayment between two members.
   *
   * The repayment must match an automatically generated
   * suggestion and cannot exceed the suggested amount.
   */
  async createSettlement(data: CreateExpenseSettlementPayload): Promise<IExpenseSettlement> {
    await this.validateTrip(data.tripId, data.threadId);

    if (!Number.isFinite(data.amount) || data.amount <= 0) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Settlement amount must be greater than zero.");
    }

    await this.validateSettlementMembers(data.tripId, data.paidBy, data.paidTo);

    const balances = await this.calculateMemberBalances(data.tripId);

    const suggestions = this.generateSuggestions(balances);

    const matchingSuggestion = suggestions.find(
      (suggestion) =>
        suggestion.paidBy === data.paidBy.toLowerCase() &&
        suggestion.paidTo === data.paidTo.toLowerCase(),
    );

    if (!matchingSuggestion) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "No outstanding repayment is suggested between these members.",
      );
    }

    const requestedAmount = Math.round(data.amount * 100);
    const suggestedAmount = Math.round(matchingSuggestion.amount * 100);

    if (requestedAmount > suggestedAmount) {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        `Settlement amount cannot exceed the suggested amount of ${matchingSuggestion.amount.toFixed(2)}.`,
      );
    }

    return this._settlementRepository.create({
      tripId: new Types.ObjectId(data.tripId),
      paidBy: new Types.ObjectId(data.paidBy),
      paidTo: new Types.ObjectId(data.paidTo),
      amount: requestedAmount / 100,
      currency: data.currency ?? "INR",
      status: "PENDING",
      paidAt: null,
    });
  }

  /**
   * Get all settlements belonging to a trip.
   */
  async getSettlementsByTripId(tripId: string, threadId: string): Promise<IExpenseSettlement[]> {
    await this.validateTrip(tripId, threadId);

    return this._settlementRepository.findByTripId(tripId);
  }

  /**
   * Mark a repayment as completed.
   */
  async markSettlementAsPaid(
    settlementId: string,
    tripId: string,
    threadId: string,
  ): Promise<IExpenseSettlement> {
    await this.validateTrip(tripId, threadId);

    if (!Types.ObjectId.isValid(settlementId)) {
      throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid settlement ID");
    }

    const settlement = await this._settlementRepository.findById(settlementId);

    if (!settlement || settlement.tripId.toString() !== tripId) {
      throw new AppError(STATUS_CODES.NOT_FOUND, "Settlement not found");
    }

    if (settlement.status === "PAID") {
      throw new AppError(
        STATUS_CODES.BAD_REQUEST,
        "This settlement has already been marked as paid.",
      );
    }

    const updatedSettlement = await this._settlementRepository.updateById(settlementId, {
      status: "PAID",
      paidAt: new Date(),
    });

    if (!updatedSettlement) {
      throw new AppError(STATUS_CODES.NOT_FOUND, "Settlement not found");
    }

    return updatedSettlement;
  }
}
