import { Container } from "inversify";
import { TYPES } from "../types";
import { IRoomService } from "@/interfaces/IServices/user(traveler)/IRoomService";
import { RoomService } from "@/services/user(traveler)/trip-planning/room.service";
import { RoomController } from "@/controller/user(traveler)/room.controller";
import { TripPlanningRoutes } from "@/routes/user(traveler)/trip-planning.routes";
import { IMessageService } from "@/interfaces/IServices/user(traveler)/IMessageService";
import { MessageService } from "@/services/user(traveler)/trip-planning/message.service";
import { MessageController } from "@/controller/user(traveler)/message.controller";
import { IPublicTransportService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/public-transport.service.interface";
import { PublicTransportService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/public-transport.service";
import { YaanmitraService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/yaanmitra.service";
import { TripCostController } from "@/controller/user(traveler)/trip-cost.controller";
import { IFuelPriceService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/fuel-price.service.interface";
import { IYaanmitraService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/yaanmitra.service.interface";
import { EVChargingPriceService } from "@/services/user(traveler)/trip-planning/trip-cost/private transport/ev-charging-price.service";
import { IEVChargingPriceService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/ev-charging-price.service.interface";
import { ITripCostService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/trip-cost.service.interface";
import { TripCostService } from "@/services/user(traveler)/trip-planning/trip-cost/private transport/trip-cost.service";
import { FuelPriceService } from "@/services/user(traveler)/trip-planning/trip-cost/private transport/fuel-price.service";
import { PublicTransportController } from "@/controller/user(traveler)/public-transport.controller";
import { TripExpenseRepository } from "@/repositories/user(traveler)/trip-planning/trip-expense.repository";
import { ITripExpenseRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-expense.repo.interface";
import { TripExpenseService } from "@/services/user(traveler)/trip-planning/trip-cost/trip-expense.service";
import { ITripExpenseService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";
import { TripExpenseController } from "@/controller/user(traveler)/trip-expense.controller";
import { ExpenseSettlementRepository } from "@/repositories/user(traveler)/trip-planning/expense-settlement.repository";
import { ExpenseSettlementService } from "@/services/user(traveler)/trip-planning/trip-cost/expense-settlement.service";
import { IExpenseSettlementRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/expense-settlement.repo.interface";
import { IExpenseSettlementService } from "@/interfaces/IServices/user(traveler)/trip-planning/expense-settlement.service.interface";
import { ExpenseSettlementController } from "@/controller/user(traveler)/expense-settlement.controller";
import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";
import { TerminalDiscoveryService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/terminal-discovery.service";
import { ITerminalDiscoveryService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/terminal-discovery.service.interface";

export function registerTripPlanning(container: Container): void {
  container.bind<IRoomService>(TYPES.RoomService).to(RoomService);
  container.bind(TYPES.RoomController).to(RoomController);
  container.bind<IMessageService>(TYPES.MessageService).to(MessageService);
  container.bind(TYPES.MessageController).to(MessageController);
  container.bind(TYPES.TripPlanningRoutes).to(TripPlanningRoutes);

  // Trip cost related
  container.bind<IFuelPriceService>(TYPES.FuelPriceService).to(FuelPriceService);
  container.bind<ITripCostService>(TYPES.TripCostService).to(TripCostService);
  container.bind<IEVChargingPriceService>(TYPES.EVChargingPriceService).to(EVChargingPriceService);
  container.bind(TYPES.TripCostController).to(TripCostController);
  container.bind<IYaanmitraService>(TYPES.YaanmitraService).to(YaanmitraService);
  container.bind<IPublicTransportService>(TYPES.PublicTransportService).to(PublicTransportService);
  container.bind(TYPES.PublicTransportController).to(PublicTransportController);
  container
    .bind<ITripExpenseRepository>(TYPES.TripExpenseRepository)
    .to(TripExpenseRepository)
    .inSingletonScope();
  container
    .bind<ITripExpenseService>(TYPES.TripExpenseService)
    .to(TripExpenseService)
    .inSingletonScope();
  container.bind(TYPES.TripExpenseController).to(TripExpenseController);
  container
    .bind<IExpenseSettlementRepository>(TYPES.ExpenseSettlementRepository)
    .to(ExpenseSettlementRepository)
    .inSingletonScope();
  container
    .bind<IExpenseSettlementService>(TYPES.ExpenseSettlementService)
    .to(ExpenseSettlementService)
    .inSingletonScope();
  container.bind(TYPES.ExpenseSettlementController).to(ExpenseSettlementController);
  container.bind(TYPES.TransportationIntentService).to(TransportationIntentService);
  container
    .bind<ITerminalDiscoveryService>(TYPES.TerminalDiscoveryService)
    .to(TerminalDiscoveryService);
}
