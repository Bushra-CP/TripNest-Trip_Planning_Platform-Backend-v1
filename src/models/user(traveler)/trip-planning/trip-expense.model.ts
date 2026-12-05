import { ITripExpense } from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";
import mongoose, { Schema, Types } from "mongoose";

const tripExpenseSchema = new Schema<ITripExpense>(
  {
    tripId: {
      type: Types.ObjectId,
      ref: "Trip",
      required: true,
      index: true,
    },

    category: {
      type: String,
      enum: [
        "PRIVATE_TRANSPORT",
        "PUBLIC_TRANSPORT",
        "ACCOMMODATION",
        "FOOD",
        "ACTIVITIES",
        "OTHER",
      ],
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    amount: {
      type: Number,
      default: null,
      min: 0,
    },

    currency: {
      type: String,
      default: "INR",
    },

    costType: {
      type: String,
      enum: ["ESTIMATED", "LISTED", "ACTUAL"],
      required: true,
    },

    status: {
      type: String,
      enum: ["AVAILABLE", "UNAVAILABLE"],
      default: "AVAILABLE",
    },

    source: {
      type: String,
      default: null,
    },

    details: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  },
);

tripExpenseSchema.index({ tripId: 1, category: 1 });

export const TripExpenseModel = mongoose.model<ITripExpense>("TripExpense", tripExpenseSchema);
