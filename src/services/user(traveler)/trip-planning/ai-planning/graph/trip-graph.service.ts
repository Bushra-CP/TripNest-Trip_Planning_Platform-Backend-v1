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

@injectable()
export class TripGraphService {
  private readonly graph: ReturnType<typeof createTripGraph>;

  private readonly checkpointer: MongoDBSaver;

  private readonly checkpointerInitialization: Promise<void>;

  constructor(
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

      // Transportation intent service.
      this._transportationIntentService,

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
  ): Promise<TripGraphState> {
    await this.checkpointerInitialization;

    const result = await this.graph.invoke(
      {
        userMessage,
        threadId,
        tripId,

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
