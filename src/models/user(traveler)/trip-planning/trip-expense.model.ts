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

    // Public transportation fare details.
    pricePerPassenger: {
      type: Number,
      default: null,
      min: 0.01,
    },

    passengerCount: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value: number | null) => value === null || Number.isInteger(value),
        message: "Passenger count must be a whole number.",
      },
    },

    // Actual contributions made by trip members.
    payments: [
      {
        _id: false,
        userId: {
          type: Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        amount: {
          type: Number,
          required: true,
          min: 0.01,
        },
      },
    ],

    // Members responsible for sharing the expense.
    splitBetween: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    splitType: {
      type: String,
      enum: ["EQUAL", "CUSTOM"],
    },

    memberShares: [
      {
        _id: false,
        userId: {
          type: Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        amount: {
          type: Number,
          required: true,
          min: 0.01,
        },
      },
    ],
  },
  {
    timestamps: true,
  },
);

tripExpenseSchema.index({ tripId: 1, category: 1 });

export const TripExpenseModel = mongoose.model<ITripExpense>("TripExpense", tripExpenseSchema);
