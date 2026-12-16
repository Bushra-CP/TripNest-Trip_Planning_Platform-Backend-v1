import { inject, injectable } from "inversify";
import { MongoClient } from "mongodb";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";

import { TYPES } from "@/di/types";
import { env } from "@/config/env";

import type { TripGraphState } from "@/langGraph/trip-graph.state";
import { createTripGraph } from "@/langGraph/trip.graph";

import { TripExtractionService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-extraction.service";
import { TripDateService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-date.service";
import { TripStateService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-state.service";
import { TripChangeDetectorService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-change-detector.service";
import { RoutePlanningService } from "@/services/user(traveler)/trip-planning/ai-planning/route-planning.service";

import { KnowledgeVectorSearchService } from "../rag/knowledge-vector-search.service";
import { RouteRequestService } from "../route-request.service";
import { KnowledgeQueryClassifierService } from "../knowledge-query-classifier.service";
import { KnowledgeSourceService } from "../knowledge-source.service";
import { KnowledgeSufficiencyService } from "../knowledge-sufficiency.service";
import { KnowledgeAcquisitionService } from "../knowledge-acquisition.service";

import { ItineraryIntentService } from "../../itinerary/itinerary-intent.service";
import { ItineraryTemplateRetrievalService } from "../../itinerary/itinerary-template-retrieval.service";
import { ItineraryGenerationService } from "../../itinerary/itinerary-generation.service";
import { ItineraryModificationValidationService } from "../../itinerary/itinerary-modification-validation.service";
import { ItineraryModificationFeasibilityService } from "../../itinerary/itinerary-modification-feasibility.service";
import { ItineraryModificationBuilderService } from "../../itinerary/itinerary-modification-builder.service";

import type { IItineraryService } from "@/interfaces/IServices/user(traveler)/trip-planning/itinerary.service.interface";
import { ItineraryScheduleService } from "../../itinerary/itinerary-schedule.service";
import { TransportationIntentService } from "../../trip-cost/public-transport/transportation-intent.service";
import { ITerminalDiscoveryService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/terminal-discovery.service.interface";
import { Command } from "@langchain/langgraph";
import { ITripExpenseService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";
import { ILogger } from "@/shared/logger/ILogger";

interface TerminalSelectionInput {
  sourceTerminalId: string;
  destinationTerminalId: string;
}

@injectable()
export class TripGraphService {
  private readonly graph: ReturnType<typeof createTripGraph>;

  private readonly checkpointer: MongoDBSaver;

  private readonly checkpointerInitialization: Promise<void>;

  constructor(
    @inject(TYPES.Logger)
    private readonly _logger: ILogger,

    @inject(TYPES.TripExtractionService)
    private readonly _tripExtractionService: TripExtractionService,

    @inject(TYPES.TripDateService)
    private readonly _tripDateService: TripDateService,

    @inject(TYPES.TripStateService)
    private readonly _tripStateService: TripStateService,

    @inject(TYPES.TripChangeDetectorService)
    private readonly _tripChangeDetectorService: TripChangeDetectorService,

    @inject(TYPES.RoutePlanningService)
    private readonly _routePlanningService: RoutePlanningService,

    @inject(TYPES.KnowledgeVectorSearchService)
    private readonly _knowledgeVectorSearchService: KnowledgeVectorSearchService,

    @inject(TYPES.KnowledgeQueryClassifierService)
    private readonly _knowledgeQueryClassifierService: KnowledgeQueryClassifierService,

    @inject(TYPES.KnowledgeSourceService)
    private readonly _knowledgeSourceService: KnowledgeSourceService,

    @inject(TYPES.RouteRequestService)
    private readonly _routeRequestService: RouteRequestService,

    @inject(TYPES.KnowledgeSufficiencyService)
    private readonly _knowledgeSufficiencyService: KnowledgeSufficiencyService,

    @inject(TYPES.KnowledgeAcquisitionService)
    private readonly _knowledgeAcquisitionService: KnowledgeAcquisitionService,

    @inject(TYPES.ItineraryIntentService)
    private readonly _itineraryIntentService: ItineraryIntentService,

    @inject(TYPES.ItineraryTemplateRetrievalService)
    private readonly _itineraryTemplateRetrievalService: ItineraryTemplateRetrievalService,

    @inject(TYPES.ItineraryGenerationService)
    private readonly _itineraryGenerationService: ItineraryGenerationService,

    @inject(TYPES.ItineraryScheduleService)
    private readonly _itineraryScheduleService: ItineraryScheduleService,

    @inject(TYPES.ItineraryModificationValidationService)
    private readonly _itineraryModificationValidationService: ItineraryModificationValidationService,

    @inject(TYPES.ItineraryService)
    private readonly _itineraryService: IItineraryService,

    @inject(TYPES.ItineraryModificationFeasibilityService)
    private readonly _itineraryModificationFeasibilityService: ItineraryModificationFeasibilityService,

    @inject(TYPES.ItineraryModificationBuilderService)
    private readonly _itineraryModificationBuilderService: ItineraryModificationBuilderService,

    // Transportation intent service.
    @inject(TYPES.TransportationIntentService)
    private readonly _transportationIntentService: TransportationIntentService,

    // Terminal discovery service.
    @inject(TYPES.TerminalDiscoveryService)
    private readonly _terminalDiscoveryService: ITerminalDiscoveryService,

    // Trip expense service.
    @inject(TYPES.TripExpenseService)
    private readonly _tripExpenseService: ITripExpenseService,
  ) {
    /*
     * The LangGraph checkpointer stores the graph state after each
     * graph execution, so when the next message arrives with the same
     * threadId, LangGraph can restore the previous state.
     */

    // Create a MongoDB client for LangGraph checkpoint storage.
    const mongoClient = new MongoClient(env.MONGO_URI!);

    // Create the LangGraph checkpointer.
    this.checkpointer = new MongoDBSaver({
      client: mongoClient,
      dbName: "TripNest",
    });

    // Initialize the checkpointer.
    this.checkpointerInitialization = this.initializeCheckpointer();

    // Create the trip-planning graph.
    this.graph = createTripGraph(
      this._logger,

      this._tripExtractionService,
      this._tripDateService,
      this._tripStateService,
      this._tripChangeDetectorService,
      this._routePlanningService,
      this._knowledgeVectorSearchService,
      this._knowledgeQueryClassifierService,
      this._knowledgeSourceService,
      this._routeRequestService,
      this._knowledgeSufficiencyService,
      this._knowledgeAcquisitionService,

      // Itinerary services.
      this._itineraryIntentService,
      this._itineraryTemplateRetrievalService,
      this._itineraryGenerationService,
      this._itineraryScheduleService,
      this._itineraryModificationValidationService,
      this._itineraryService,
      this._itineraryModificationFeasibilityService,
      this._itineraryModificationBuilderService,

      // Transportation services.
      this._transportationIntentService,
      this._terminalDiscoveryService,

      // Trip expense service.
      this._tripExpenseService,

      // Checkpointer.
      this.checkpointer,
    );
  }

  // Initialize MongoDB checkpoint storage.
  private async initializeCheckpointer(): Promise<void> {
    await this.checkpointer.setup();

    console.log("LangGraph MongoDB checkpointer initialized");
  }

  /**
   * Process a user message.
   */
  public async processMessage(
    userMessage: string,
    threadId: string,
    tripId: string,
    hasExistingItinerary: boolean,
  ): Promise<TripGraphState> {
    await this.checkpointerInitialization;

    const result = await this.graph.invoke(
      {
        userMessage,
        threadId,
        tripId,
        hasExistingItinerary,

        // Reset previous skip action for every new user message.
        skipPublicTransport: false,
        response: "",

        ragContext: [],
        ragSources: [],
        requestRoute: "none",

        itineraryGeneratedNow: false,
      },
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );

    return result;
  }

  /**
   * Retrieve the current graph state.
   */
  public async getState(threadId: string): Promise<TripGraphState | null> {
    await this.checkpointerInitialization;

    console.log("CURRENT THREAD ID:", threadId);

    const state = await this.graph.getState({
      configurable: {
        thread_id: threadId,
      },
    });

    if (!state || !state.values) {
      return null;
    }

    return state.values as TripGraphState;
  }

  /**
   * Update conversation history.
   */
  public async updateConversationHistory(
    threadId: string,
    conversationHistory: TripGraphState["conversationHistory"],
  ): Promise<void> {
    await this.checkpointerInitialization;

    console.log("[Trip Graph] Updating conversation history checkpoint.");

    await this.graph.updateState(
      {
        configurable: {
          thread_id: threadId,
        },
      },
      {
        conversationHistory,
      },
    );
  }

  /**
   * Resume transportation search after the user selects terminals.
   */
  public async resumeTerminalSelection(
    threadId: string,
    selection: TerminalSelectionInput,
  ): Promise<TripGraphState> {
    await this.checkpointerInitialization;

    // Retrieve the current graph state.
    const state = await this.getState(threadId);

    const graphState = await this.graph.getState({
      configurable: { thread_id: threadId },
    });

    console.log("[Terminal Selection] Graph checkpoint:", {
      next: graphState.next,
      tasks: graphState.tasks.map((task) => ({
        id: task.id,
        name: task.name,
        interrupts: task.interrupts,
      })),
    });

    const hasPendingInterrupt = graphState.tasks.some((task) => task.interrupts.length > 0);

    if (!hasPendingInterrupt) {
      throw new Error("No pending terminal selection interrupt found.");
    }

    if (!state) {
      throw new Error("Trip planning state not found.");
    }

    // Ensure the graph is waiting for terminal selection.
    if (state.terminalSelection.status !== "PENDING") {
      throw new Error("Terminal selection is not pending.");
    }

    // Validate the selected terminal IDs.
    const sourceTerminalExists = state.terminalSelection.sourceTerminals.some(
      (terminal) => terminal.googlePlaceId === selection.sourceTerminalId,
    );

    const destinationTerminalExists = state.terminalSelection.destinationTerminals.some(
      (terminal) => terminal.googlePlaceId === selection.destinationTerminalId,
    );

    if (!sourceTerminalExists || !destinationTerminalExists) {
      throw new Error("Invalid terminal selection.");
    }

    console.log("[Trip Graph] Resuming terminal selection.");

    // Resume the interrupted graph using the same thread ID.
    const result = await this.graph.invoke(
      new Command({
        resume: selection,
      }),
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );

    return result as TripGraphState;
  }

  /**
   * Update selected terminals after the initial selection is completed.
   * This is used when the user wants to retry transportation
   * with the same or different terminals.
   *
   * @param {string} threadId
   * @param {TerminalSelectionInput} selection
   * @return {*}  {Promise<TripGraphState>}
   * @memberof TripGraphService
   */
  public async updateTerminalSelection(
    threadId: string,
    selection: TerminalSelectionInput,
  ): Promise<TripGraphState> {
    await this.checkpointerInitialization;

    // Retrieve the existing graph state.
    const state = await this.getState(threadId);

    if (!state) {
      throw new Error("Trip planning state not found.");
    }

    // Ensure the initial terminal selection is already completed.
    if (state.terminalSelection.status !== "COMPLETED") {
      throw new Error("Terminal selection has not been completed.");
    }

    // Find the newly selected source terminal.
    const selectedSourceTerminal = state.terminalSelection.sourceTerminals.find(
      (terminal) => terminal.googlePlaceId === selection.sourceTerminalId,
    );

    // Find the newly selected destination terminal.
    const selectedDestinationTerminal = state.terminalSelection.destinationTerminals.find(
      (terminal) => terminal.googlePlaceId === selection.destinationTerminalId,
    );

    // Validate both selections.
    if (!selectedSourceTerminal || !selectedDestinationTerminal) {
      throw new Error("Invalid terminal selection.");
    }

    // Update the existing graph checkpoint.
    await this.graph.updateState(
      {
        configurable: {
          thread_id: threadId,
        },
      },
      {
        terminalSelection: {
          ...state.terminalSelection,
          selectedSourceTerminal,
          selectedDestinationTerminal,
          status: "COMPLETED",
        },
      },
    );

    // Return the updated graph state.
    const updatedState = await this.getState(threadId);

    if (!updatedState) {
      throw new Error("Failed to retrieve updated terminal selection.");
    }

    return updatedState;
  }

  public async skipPublicTransport(threadId: string): Promise<TripGraphState> {
    await this.checkpointerInitialization;

    // Retrieve the existing conversation state.
    const state = await this.getState(threadId);

    if (!state) {
      throw new Error("Trip planning state not found.");
    }

    // Invoke the graph with the skip action.
    const result = await this.graph.invoke(
      {
        userMessage: state.userMessage,
        threadId: state.threadId,
        tripId: state.tripId,
        skipPublicTransport: true,
      },
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );

    return result as TripGraphState;
  }

  /**
   * Continue trip planning after public transportation is confirmed.
   */
  public async confirmPublicTransport(
    threadId: string,
    confirmationMessage: string,
  ): Promise<TripGraphState> {
    await this.checkpointerInitialization;

    // Retrieve the existing conversation state.
    const state = await this.getState(threadId);

    if (!state) {
      throw new Error("Trip planning state not found.");
    }

    // Invoke the graph with the transportation confirmation.
    const result = await this.graph.invoke(
      {
        userMessage: state.userMessage,
        threadId: state.threadId,
        tripId: state.tripId,
        publicTransportConfirmationMessage: confirmationMessage,
      },
      {
        configurable: {
          thread_id: threadId,
        },
      },
    );

    return result as TripGraphState;
  }
}
