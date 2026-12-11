import { AIPlanningController } from "@/controller/user(traveler)/ai-planning.controller";
import { ExpenseSettlementController } from "@/controller/user(traveler)/expense-settlement.controller";
import { MemberController } from "@/controller/user(traveler)/member.controller";
import { MessageController } from "@/controller/user(traveler)/message.controller";
import { PublicTransportController } from "@/controller/user(traveler)/public-transport.controller";
import { RoomController } from "@/controller/user(traveler)/room.controller";
import { TripCostController } from "@/controller/user(traveler)/trip-cost.controller";
import { TripExpenseController } from "@/controller/user(traveler)/trip-expense.controller";
import { TripVehicleController } from "@/controller/user(traveler)/trip-vehicle.controller";
import { TripController } from "@/controller/user(traveler)/trip.controller";
import { VehicleController } from "@/controller/user(traveler)/vehicle.controller";
import { TYPES } from "@/di/types";
import { UserRole } from "@/enums/user-role.enum";
import { AuthenticateMiddleware } from "@/middleware/authenticate.middleware";
import { AuthorizeMiddleware } from "@/middleware/authorize.middleware";
import { validate } from "@/middleware/validate.middleware";
import {
  createVehicleSchema,
  updateVehicleSchema,
} from "@/validation/user(traveler)/trip-planning/vehicle.schema";
import { Router } from "express";
import { inject, injectable } from "inversify";

@injectable()
export class TripPlanningRoutes {
  public readonly router: Router;

  constructor(
    @inject(TYPES.RoomController)
    private readonly _roomController: RoomController,

    @inject(TYPES.MessageController)
    private readonly _messageController: MessageController,

    @inject(TYPES.AIPlanningController)
    private readonly _aiPlanningController: AIPlanningController,

    @inject(TYPES.TripController)
    private readonly _tripController: TripController,

    @inject(TYPES.VehicleController)
    private readonly _vehicleController: VehicleController,

    @inject(TYPES.AuthenticateMiddleware)
    private readonly _authenticateMiddleware: AuthenticateMiddleware,

    @inject(TYPES.AuthorizeMiddleware)
    private readonly _authorizeMiddleware: AuthorizeMiddleware,

    @inject(TYPES.MemberController)
    private readonly _memberController: MemberController,

    @inject(TYPES.TripVehicleController)
    private readonly _tripVehicleController: TripVehicleController,

    @inject(TYPES.TripCostController)
    private readonly _tripCostController: TripCostController,

    @inject(TYPES.PublicTransportController)
    private readonly _publicTransportController: PublicTransportController,

    @inject(TYPES.TripExpenseController)
    private readonly _tripExpenseController: TripExpenseController,

    @inject(TYPES.ExpenseSettlementController)
    private readonly _expenseSettlementController: ExpenseSettlementController,
  ) {
    this.router = Router();

    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    /**
     * Get room by room ID - join room
     */
    this.router.get(
      "/room/:roomId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._roomController.getRoom.bind(this._roomController),
    );

    //Get messages
    this.router.get(
      "/room/:roomId/messages",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._messageController.getMessagesByRoom.bind(this._messageController),
    );

    this.router.post(
      "/message",
      this._authenticateMiddleware.optionalAuthenticate,
      this._aiPlanningController.sendMessage.bind(this._aiPlanningController),
    );

    // Select transportation terminals.
    this.router.post(
      "/trips/:threadId/transportation/select-terminals",
      this._authenticateMiddleware.optionalAuthenticate,
      this._aiPlanningController.selectTransportationTerminals.bind(this._aiPlanningController),
    );

    // Retry public transportation search.
    this.router.post(
      "/trips/:threadId/transportation/retry",
      this._authenticateMiddleware.optionalAuthenticate,
      this._aiPlanningController.retryTransportationSearch.bind(this._aiPlanningController),
    );

    this.router.get(
      "/trip/:threadId",
      this._aiPlanningController.getPlanningState.bind(this._aiPlanningController),
    );

    // Skip public transportation options
    this.router.post(
      "/message/skip-public-transport",
      this._authenticateMiddleware.optionalAuthenticate,
      this._aiPlanningController.skipPublicTransport.bind(this._aiPlanningController),
    );

    this.router.get(
      "/trips",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripController.getMyTrips.bind(this._tripController),
    );

    this.router.delete(
      "/trips/:tripId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripController.deleteTrip.bind(this._tripController),
    );

    this.router.post(
      "/trips/convert-to-group",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripController.convertToGroupTrip.bind(this._tripController),
    );

    this.router.get(
      "/trips/:threadId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripController.getTripByThreadId.bind(this._tripController),
    );

    //MEMBER ROUTES
    this.router.post(
      "/members",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._memberController.createTripMember,
    );

    this.router.patch(
      "/members",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._memberController.updateTripMember,
    );

    this.router.delete(
      "/members",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._memberController.deleteTripMember,
    );

    this.router.get(
      "/members/:threadId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._memberController.getTripMembers,
    );

    //Vehicle routes
    this.router.post(
      "/vehicles",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      validate(createVehicleSchema),
      this._vehicleController.createVehicle.bind(this._vehicleController),
    );

    this.router.get(
      "/vehicles",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._vehicleController.getVehicles.bind(this._vehicleController),
    );

    this.router.get(
      "/vehicles/:vehicleId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._vehicleController.getVehicleById.bind(this._vehicleController),
    );

    this.router.patch(
      "/vehicles/:vehicleId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      validate(updateVehicleSchema),
      this._vehicleController.updateVehicle.bind(this._vehicleController),
    );

    this.router.delete(
      "/vehicles/:vehicleId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._vehicleController.deleteVehicle.bind(this._vehicleController),
    );

    //Trip Vehicle routes
    this.router.post(
      "/trip-vehicles",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.addVehicleToTrip.bind(this._tripVehicleController),
    );

    this.router.get(
      "/trip-vehicles/:tripId/final",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.getFinalSelectedVehicle.bind(this._tripVehicleController),
    );

    this.router.get(
      "/trip-vehicles/:tripId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.getTripVehicles.bind(this._tripVehicleController),
    );

    this.router.delete(
      "/trip-vehicles",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.removeVehicleFromTrip.bind(this._tripVehicleController),
    );

    this.router.post(
      "/trip-vehicles/vote",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.voteForVehicle.bind(this._tripVehicleController),
    );

    this.router.delete(
      "/trip-vehicles/vote",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.removeVote.bind(this._tripVehicleController),
    );

    this.router.patch(
      "/trip-vehicles/finalize",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.finalizeVehicle.bind(this._tripVehicleController),
    );

    this.router.patch(
      "/trip-vehicles/unfinalize",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripVehicleController.unfinalizeVehicle.bind(this._tripVehicleController),
    );

    //vehicle fuel cost calculation
    this.router.get(
      "/trip-vehicles/:tripId/costs",
      // this._authenticateMiddleware.authenticate,
      // this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripCostController.getTripVehicleCosts.bind(this._tripCostController),
    );

    // Public transportation options
    this.router.get(
      "/trips/:tripId/public-transport",
      this._publicTransportController.getPublicTransportOptions.bind(
        this._publicTransportController,
      ),
    );

    // Trip Expense routes
    this.router.post(
      "/trip-expenses",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripExpenseController.addExpense.bind(this._tripExpenseController),
    );

    this.router.get(
      "/trip-expenses/:tripId",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripExpenseController.getExpensesByTripId.bind(this._tripExpenseController),
    );

    this.router.get(
      "/trip-expenses/:tripId/category/:category",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripExpenseController.getExpensesByCategory.bind(this._tripExpenseController),
    );

    this.router.patch(
      "/trip-expenses/:expenseId",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripExpenseController.updateExpense.bind(this._tripExpenseController),
    );

    this.router.delete(
      "/trip-expenses/:expenseId",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripExpenseController.deleteExpense.bind(this._tripExpenseController),
    );

    // Expense Settlement routes
    // Get automatic settlement suggestions
    this.router.get(
      "/trip-settlements/:tripId/suggestions",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._expenseSettlementController.getSettlementSuggestions.bind(
        this._expenseSettlementController,
      ),
    );

    // Get member-wise expense and settlement balances
    this.router.get(
      "/trip-settlements/:tripId/balances",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._expenseSettlementController.getMemberBalances.bind(this._expenseSettlementController),
    );

    // Get all settlements for a trip
    this.router.get(
      "/trip-settlements/:tripId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._expenseSettlementController.getSettlementsByTripId.bind(
        this._expenseSettlementController,
      ),
    );

    // Create a settlement
    this.router.post(
      "/trip-settlements",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._expenseSettlementController.createSettlement.bind(this._expenseSettlementController),
    );

    // Mark a settlement as paid
    this.router.patch(
      "/trip-settlements/:settlementId/paid",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._expenseSettlementController.markSettlementAsPaid.bind(
        this._expenseSettlementController,
      ),
    );
  }
}
