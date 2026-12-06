import { Document, Types } from "mongoose";

export type TripExpenseCategory =
  "PRIVATE_TRANSPORT" | "PUBLIC_TRANSPORT" | "ACCOMMODATION" | "FOOD" | "ACTIVITIES" | "OTHER";

export type TripExpenseType = "ESTIMATED" | "LISTED" | "ACTUAL";

export type TripExpenseStatus = "AVAILABLE" | "UNAVAILABLE";

export type TripExpenseSplitType = "EQUAL" | "CUSTOM";

// Represents how much each member actually contributed.
export interface ITripExpensePayment {
  userId: Types.ObjectId;
  amount: number;
}

// Represents how much each member is responsible for.
export interface ITripExpenseMemberShare {
  userId: Types.ObjectId;
  amount: number;
}

export interface ITripExpense extends Document {
  tripId: Types.ObjectId;

  category: TripExpenseCategory;

  title: string;

  // Total expense amount.
  amount: number | null;

  currency: string;

  costType: TripExpenseType;

  status: TripExpenseStatus;

  source: string | null;

  details: Record<string, unknown>;

  // Public transportation fare details.
  // These fields are optional because other expense categories
  // do not require passenger information.
  pricePerPassenger?: number | null;

  passengerCount?: number | null;

  // Cost splitting.
  payments?: ITripExpensePayment[];
  splitBetween?: Types.ObjectId[];
  splitType?: TripExpenseSplitType;
  memberShares?: ITripExpenseMemberShare[];

  createdAt: Date;

  updatedAt: Date;
}
