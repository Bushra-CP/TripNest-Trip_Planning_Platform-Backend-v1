import { IExpenseSettlement } from "@/interfaces/IModel/trip-planning/expense-settlement.model.interface";
import type { IBaseRepository } from "../../IBaseRepository";

export interface IExpenseSettlementRepository extends IBaseRepository<IExpenseSettlement> {
  findByTripId(tripId: string): Promise<IExpenseSettlement[]>;
}
