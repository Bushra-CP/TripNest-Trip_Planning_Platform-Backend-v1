import mongoose, { Schema } from "mongoose";

import type { IExpenseSettlement } from "@/interfaces/IModel/trip-planning/expense-settlement.model.interface";

const expenseSettlementSchema = new Schema<IExpenseSettlement>(
  {
    tripId: {
      type: Schema.Types.ObjectId,
      ref: "Trip",
      required: true,
      index: true,
    },

    paidBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    paidTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    currency: {
      type: String,
      default: "INR",
    },

    status: {
      type: String,
      enum: ["PENDING", "PAID"],
      default: "PENDING",
    },

    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

expenseSettlementSchema.index({ tripId: 1, status: 1 });

export const ExpenseSettlementModel = mongoose.model<IExpenseSettlement>(
  "ExpenseSettlement",
  expenseSettlementSchema,
);
