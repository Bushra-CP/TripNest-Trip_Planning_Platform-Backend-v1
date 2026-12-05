import {
  ITripExpense,
  TripExpenseCategory,
  TripExpenseStatus,
  TripExpenseType,
} from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";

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
}

export interface UpdateTripExpensePayload {
  title?: string;
  amount?: number | null;
  currency?: string;
  costType?: TripExpenseType;
  status?: TripExpenseStatus;
  source?: string | null;
  details?: Record<string, unknown>;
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
