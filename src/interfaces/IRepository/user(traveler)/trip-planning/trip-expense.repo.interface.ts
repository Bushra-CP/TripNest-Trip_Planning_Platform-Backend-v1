import {
  ITripExpense,
  TripExpenseCategory,
} from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";
import type { IBaseRepository } from "../../IBaseRepository";

export interface ITripExpenseRepository extends IBaseRepository<ITripExpense> {
  findByTripId(tripId: string): Promise<ITripExpense[]>;

  findByTripIdAndCategory(tripId: string, category: TripExpenseCategory): Promise<ITripExpense[]>;
}
