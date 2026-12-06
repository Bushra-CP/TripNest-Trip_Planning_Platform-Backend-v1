import { Document, Types } from "mongoose";

export type SettlementStatus = "PENDING" | "PAID";

export interface IExpenseSettlement extends Document {
  tripId: Types.ObjectId;

  paidBy: Types.ObjectId;

  paidTo: Types.ObjectId;

  amount: number;

  currency: string;

  status: SettlementStatus;

  paidAt: Date | null;

  createdAt: Date;

  updatedAt: Date;
}
