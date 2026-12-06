import { IExpenseSettlement } from "@/interfaces/IModel/trip-planning/expense-settlement.model.interface";

export interface CreateExpenseSettlementPayload {
  tripId: string;
  threadId: string;
  paidBy: string;
  paidTo: string;
  amount: number;
  currency?: string;
}

export interface SettlementSuggestion {
  paidBy: string;
  paidTo: string;
  amount: number;
}

// NEW: Complete financial breakdown for each member.
export interface MemberBalanceSummary {
  userId: string;
  totalPaid: number;
  totalShare: number;
  settlementPaid: number;
  settlementReceived: number;
  balance: number;
}

export interface IExpenseSettlementService {
  createSettlement(data: CreateExpenseSettlementPayload): Promise<IExpenseSettlement>;

  getSettlementsByTripId(tripId: string, threadId: string): Promise<IExpenseSettlement[]>;

  markSettlementAsPaid(
    settlementId: string,
    tripId: string,
    threadId: string,
  ): Promise<IExpenseSettlement>;

  getSettlementSuggestions(tripId: string, threadId: string): Promise<SettlementSuggestion[]>;

  // NEW: Get the financial breakdown of every group member.
  getMemberBalances(tripId: string, threadId: string): Promise<MemberBalanceSummary[]>;
}
