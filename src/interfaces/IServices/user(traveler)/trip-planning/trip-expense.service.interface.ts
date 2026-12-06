import {
  ITripExpense,
  TripExpenseCategory,
  TripExpenseSplitType,
  TripExpenseStatus,
  TripExpenseType,
} from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";

export interface TripExpensePaymentPayload {
  userId: string;
  amount: number;
}

export interface TripExpenseMemberSharePayload {
  userId: string;
  amount: number;
}

export interface CreateTripExpensePayload {
  tripId: string;
  threadId: string;

  category: TripExpenseCategory;
  title: string;

  amount: number | null;

  currency?: string;
  costType: TripExpenseType;
  status?: TripExpenseStatus;
  source?: string | null;
  details?: Record<string, unknown>;

  // Public transportation fare details.
  pricePerPassenger?: number | null;
  passengerCount?: number | null;

  // Cost splitting.
  payments?: TripExpensePaymentPayload[];
  splitBetween?: string[];
  splitType?: TripExpenseSplitType;
  memberShares?: TripExpenseMemberSharePayload[];
}

export interface UpdateTripExpensePayload {
  title?: string;
  amount?: number | null;
  currency?: string;
  costType?: TripExpenseType;
  status?: TripExpenseStatus;
  source?: string | null;
  details?: Record<string, unknown>;

  // Public transportation fare details.
  pricePerPassenger?: number | null;
  passengerCount?: number | null;

  // Cost splitting.
  payments?: TripExpensePaymentPayload[];
  splitBetween?: string[];
  splitType?: TripExpenseSplitType;
  memberShares?: TripExpenseMemberSharePayload[];
}

export interface ITripExpenseService {
  addExpense(data: CreateTripExpensePayload): Promise<ITripExpense>;

  getExpensesByTripId(tripId: string, threadId: string): Promise<ITripExpense[]>;

  getExpensesByCategory(
    tripId: string,
    threadId: string,
    category: TripExpenseCategory,
  ): Promise<ITripExpense[]>;

  updateExpense(
    expenseId: string,
    tripId: string,
    threadId: string,
    data: UpdateTripExpensePayload,
  ): Promise<ITripExpense>;

  deleteExpense(expenseId: string, tripId: string, threadId: string): Promise<void>;
}
