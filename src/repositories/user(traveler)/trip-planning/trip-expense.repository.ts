import { injectable } from "inversify";
import { BaseRepository } from "@/repositories/base.repository";
import {
  ITripExpense,
  TripExpenseCategory,
} from "@/interfaces/IModel/trip-planning/trip-expense.model.interface";
import { ITripExpenseRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-expense.repo.interface";
import { TripExpenseModel } from "@/models/user(traveler)/trip-planning/trip-expense.model";

@injectable()
export class TripExpenseRepository
  extends BaseRepository<ITripExpense>
  implements ITripExpenseRepository
{
  constructor() {
    super(TripExpenseModel);
  }

  async findByTripId(tripId: string): Promise<ITripExpense[]> {
    return TripExpenseModel.find({ tripId }).sort({ createdAt: -1 }).exec();
  }

  async findByTripIdAndCategory(
    tripId: string,
    category: TripExpenseCategory,
  ): Promise<ITripExpense[]> {
    return TripExpenseModel.find({
      tripId,
      category,
    })
      .sort({ createdAt: -1 })
      .exec();
  }
}
