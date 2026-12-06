import { injectable } from "inversify";

import { BaseRepository } from "@/repositories/base.repository";

import { IExpenseSettlement } from "@/interfaces/IModel/trip-planning/expense-settlement.model.interface";

import { IExpenseSettlementRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/expense-settlement.repo.interface";

import { ExpenseSettlementModel } from "@/models/user(traveler)/trip-planning/expense-settlement.model";

@injectable()
export class ExpenseSettlementRepository
  extends BaseRepository<IExpenseSettlement>
  implements IExpenseSettlementRepository
{
  constructor() {
    super(ExpenseSettlementModel);
  }

  async findByTripId(tripId: string): Promise<IExpenseSettlement[]> {
    return ExpenseSettlementModel.find({ tripId }).sort({ createdAt: -1 }).exec();
  }
}
