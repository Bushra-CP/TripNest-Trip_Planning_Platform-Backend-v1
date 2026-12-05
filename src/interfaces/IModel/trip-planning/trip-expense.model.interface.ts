import { Document, Types } from "mongoose";

export type TripExpenseCategory =
  "PRIVATE_TRANSPORT" | "PUBLIC_TRANSPORT" | "ACCOMMODATION" | "FOOD" | "ACTIVITIES" | "OTHER";

export type TripExpenseType = "ESTIMATED" | "LISTED" | "ACTUAL";

export type TripExpenseStatus = "AVAILABLE" | "UNAVAILABLE";

export interface ITripExpense extends Document {
  tripId: Types.ObjectId;

  category: TripExpenseCategory;

  title: string;

  amount: number | null;

  currency: string;

  costType: TripExpenseType;

  status: TripExpenseStatus;

  source: string | null;

  details: Record<string, unknown>;

  createdAt: Date;

  updatedAt: Date;
}
