import { inject, injectable } from "inversify";
import { Types } from "mongoose";
import { randomUUID } from "node:crypto";

import { TYPES } from "@/di/types";

import type { AIChatResult, ChatMessage } from "@/interfaces/trip-planning/ai-planning.interfaces";

import { TripGraphService } from "./graph/trip-graph.service";
import { UUIDUtil } from "@/shared/utils/uuid.util";

import type { ITripRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip.repository.interface";

import type { ITripRequirementsRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-requirements.repository.interface";

import { TripRequirementsService } from "../trip-requirements.service";
import { TripRouteService } from "../trip-route.service";

import { AppError } from "@/shared/errors/app.error";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

import { ItineraryService } from "../itinerary/itinerary.service";

import type { IItineraryIngestionQueue } from "@/interfaces/IQueue/itinerary-ingestion-job.interfaces";

import { PublicTransportService } from "../trip-cost/public-transport/public-transport.service";

import type { TripRequirements } from "@/interfaces/trip-planning/trip.interfaces";

import type { IPublicTransportResponse } from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";
import { TripGraphState } from "@/langGraph/trip-graph.state";

interface TerminalSelectionInput {
  sourceTerminalId: string;
  destinationTerminalId: string;
}

@injectable()
export class AIPlanningService {
  constructor(
    @inject(TYPES.TripGraphService)
    private readonly _tripGraphService: TripGraphService,

    @inject(TYPES.UUIDUtil)
    private readonly _uuidUtil: UUIDUtil,

    @inject(TYPES.TripRepository)
    private readonly _tripRepository: ITripRepository,

    @inject(TYPES.TripRequirementsService)
    private readonly _tripRequirementsService: TripRequirementsService,

    @inject(TYPES.TripRequirementsRepository)
    private readonly _tripRequirementsRepository: ITripRequirementsRepository,

    @inject(TYPES.TripRouteService)
    private readonly _tripRouteService: TripRouteService,

    @inject(TYPES.ItineraryService)
    private readonly _itineraryService: ItineraryService,

    @inject(TYPES.ItineraryIngestionQueue)
    private readonly _itineraryIngestionQueue: IItineraryIngestionQueue,

    @inject(TYPES.PublicTransportService)
    private readonly _publicTransportService: PublicTransportService,
  ) {}

  public async generateResponse(
    userId: string | null,
    userMessage: string,
    threadId?: string,
  ): Promise<AIChatResult> {
    let currentThreadId = threadId;
    let trip;

    // ============================================================
    // CREATE OR RETRIEVE TRIP
    // ============================================================

    if (!currentThreadId) {
      currentThreadId = this._uuidUtil.generate();

      trip = await this._tripRepository.create({
        ownerId: userId ? new Types.ObjectId(userId) : null,
        threadId: currentThreadId,
        tripMode: "solo",
        status: "planning",
        roomId: null,
      });
    } else {
      trip = await this._tripRepository.findByThreadId(currentThreadId);

      if (!trip) {
        throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_NOT_FOUND);
      }

      // Associate a previously guest-owned trip with the logged-in user.
      if (userId && !trip.ownerId) {
        await this._tripRepository.updateOne(
          { threadId: currentThreadId },
          {
            ownerId: new Types.ObjectId(userId),
          },
        );

        trip.ownerId = new Types.ObjectId(userId);
      }
    }

    // ============================================================
    // RETRIEVE PREVIOUS REQUIREMENTS
    // ============================================================

    const previousRequirements = await this._tripRequirementsRepository.findByTripId(
      trip._id.toString(),
    );

    // ============================================================
    // PROCESS MESSAGE THROUGH LANGGRAPH
    // ============================================================

    const result = await this._tripGraphService.processMessage(
      userMessage,
      currentThreadId,
      trip._id.toString(),
    );

    // ============================================================
    // HANDLE EXPLICIT TRANSPORTATION SEARCH REQUESTS
    // ============================================================

    const isTransportationSearch =
      result.transportationIntent?.intent === "SEARCH" ||
      result.transportationSearch.status === "NEEDS_INPUT" ||
      result.terminalSelection.status === "PENDING";

    if (isTransportationSearch) {
      console.log("[Public Transport] Transportation search detected.");

      console.log("[Public Transport] Search details:", result.transportationSearch);

      console.log("[Public Transport] Terminal selection status:", result.terminalSelection.status);

      let reply: string;

      // Restore conversation history.
      const conversationHistory: ChatMessage[] = [...(result.conversationHistory ?? [])];

      // Add the current user message if it is not already present.
      const lastMessage = conversationHistory[conversationHistory.length - 1];

      if (!(lastMessage?.role === "user" && lastMessage.content === userMessage)) {
        conversationHistory.push({
          id: randomUUID(),
          role: "user",
          content: userMessage,
        });
      }

      // ------------------------------------------------------------
      // CASE 1: SOURCE OR DESTINATION IS MISSING
      // ------------------------------------------------------------

      if (result.transportationSearch.status === "NEEDS_INPUT") {
        console.log("[Public Transport] Waiting for missing transportation locations.");

        reply = result.response || "Please provide your departure city and destination.";
      }

      // ------------------------------------------------------------
      // CASE 2: TERMINAL DISCOVERY COMPLETED
      // ------------------------------------------------------------
      else if (result.terminalSelection.status === "PENDING") {
        console.log("[Public Transport] Terminal candidates are ready for selection.");

        reply =
          "I found transportation terminals for your route. Please select your departure and arrival terminals.";
      }

      // ------------------------------------------------------------
      // CASE 3: TERMINAL DISCOVERY DID NOT PRODUCE CANDIDATES
      // ------------------------------------------------------------
      else {
        console.log("[Public Transport] Terminal discovery has not completed.");

        reply =
          result.response || "I couldn't discover terminals for this route. Please try again.";
      }

      // Add assistant response.
      conversationHistory.push({
        id: randomUUID(),
        role: "assistant",
        content: reply,
      });

      // Temporarily disabled to test LangGraph interrupt.
      // await this._tripGraphService.updateConversationHistory(
      //   currentThreadId,
      //   conversationHistory,
      // );

      console.log("[Public Transport] Search conversation prepared.");

      // Return without executing normal trip-planning persistence.
      // PublicTransportService will be called after terminal selection.
      return {
        reply,
        title: result.title,
        requirements: result.tripRequirements,
        missingFields: result.missingFields,
        isComplete: result.isComplete,
        canGenerateDraft: result.canGenerateDraft,
        routeChanged: result.routeChanged,
        route: result.route,

        publicTransport: null,

        terminalSelection:
          result.terminalSelection.status === "PENDING"
            ? {
                status: "PENDING",
                source: {
                  city: result.transportationSearch.source,
                  terminals: result.terminalSelection.sourceTerminals,
                  selectedTerminal: null,
                },
                destination: {
                  city: result.transportationSearch.destination,
                  terminals: result.terminalSelection.destinationTerminals,
                  selectedTerminal: null,
                },
              }
            : null,

        ragSources: result.ragSources ?? [],
        conversationHistory,
        threadId: currentThreadId,
        tripId: trip._id.toString(),
        generatedItinerary: null,
      };
    }

    // ============================================================
    // NORMAL TRIP-PLANNING WORKFLOW
    // ============================================================

    console.info("PREVIOUS TRIP REQUIREMENTS:", previousRequirements);

    console.info("TRIP STATE:", JSON.stringify(result.tripRequirements, null, 2));

    console.info("TITLE:", result.title);

    // Update the trip title when the graph provides one.
    if (result.title) {
      await this._tripRepository.updateById(trip._id.toString(), {
        title: result.title,
      });
    }

    // Persist the latest trip requirements.
    await this._tripRequirementsService.saveRequirements({
      tripId: trip._id.toString(),
      requirements: result.tripRequirements,
    });

    // ============================================================
    // FETCH PUBLIC TRANSPORT WHEN REQUIREMENTS CHANGE
    // ============================================================

    let publicTransportOptions: IPublicTransportResponse | null = null;

    if (this.shouldFetchPublicTransport(previousRequirements, result.tripRequirements)) {
      try {
        console.log("[Public Transport] Fetching updated transport options...");

        publicTransportOptions = await this._publicTransportService.getPublicTransportOptions(
          trip._id.toString(),
        );

        console.log(
          "[Public Transport] RESPONSE:",
          JSON.stringify(publicTransportOptions, null, 2),
        );

        console.log("[Public Transport] Options fetched successfully.");
      } catch (error) {
        // A transport API failure should not interrupt normal trip planning.
        console.error("[Public Transport] Failed to fetch options:", error);
      }
    }

    // Create context for conversation persistence.
    const publicTransportContext = publicTransportOptions
      ? this.createPublicTransportContext(publicTransportOptions)
      : undefined;

    // ============================================================
    // PERSIST ROUTE
    // ============================================================

    if (result.route) {
      await this._tripRouteService.saveRoute({
        tripId: trip._id.toString(),
        route: result.route,
      });
    }

    let reply = result.response;

    // ============================================================
    // HANDLE AVAILABLE PUBLIC TRANSPORT OPTIONS
    // ============================================================

    const hasTransportOptions = publicTransportOptions?.segments.some(
      (segment) => segment.options.length > 0,
    );

    if (hasTransportOptions) {
      const modes = [
        ...new Set(
          publicTransportOptions!.segments.flatMap((segment) =>
            segment.options.map((option) => option.mode.toLowerCase()),
          ),
        ),
      ];

      const transportLabel = modes.join(" and ");

      reply = `Here are the available ${transportLabel} options for your trip. Please select an option or skip for now.`;
    }

    const conversationHistory: ChatMessage[] = [...(result.conversationHistory ?? [])];

    console.log("result.itineraryGeneratedNow:", result.itineraryGeneratedNow);

    console.log("result.generatedItinerary:", result.generatedItinerary);

    // ============================================================
    // SAVE GENERATED ITINERARY
    // ============================================================

    if (result.itineraryGeneratedNow && result.generatedItinerary) {
      const savedItinerary = await this._itineraryService.saveItinerary({
        tripId: trip._id.toString(),
        threadId: currentThreadId,
        userId,
        requirements: result.tripRequirements,
        title: result.generatedItinerary.title,
        days: result.generatedItinerary.days,
      });

      console.log("Saved itinerary:", savedItinerary);

      // Queue ingestion without waiting for the worker to finish.
      if (!result.reusedExistingTemplate && !savedItinerary.templateId) {
        console.log("[Itinerary] New itinerary generated. Starting RAG ingestion.");

        await this._itineraryIngestionQueue.addJob({
          itineraryId: savedItinerary._id.toString(),
        });
      } else {
        console.log("[Itinerary] Existing RAG template reused. Skipping ingestion.");
      }

      reply =
        "Your itinerary is ready! You can view it in the Itinerary tab. If you'd like any changes, just tell me here!";
    }

    // ============================================================
    // UPDATE CONVERSATION HISTORY
    // ============================================================

    const lastMessage = conversationHistory[conversationHistory.length - 1];

    const previousMessage = conversationHistory[conversationHistory.length - 2];

    const currentTurnAlreadyHasAssistantResponse =
      lastMessage?.role === "assistant" &&
      previousMessage?.role === "user" &&
      previousMessage.content === userMessage;

    if (currentTurnAlreadyHasAssistantResponse) {
      // Preserve existing assistant message and metadata.
      conversationHistory[conversationHistory.length - 1] = {
        ...lastMessage,
        content: reply,

        ...(publicTransportContext ? { publicTransportContext } : {}),
      };
    } else {
      const lastUserMessage = [...conversationHistory]
        .reverse()
        .find((message) => message.role === "user");

      if (lastUserMessage?.content !== userMessage) {
        conversationHistory.push({
          id: randomUUID(),
          role: "user",
          content: userMessage,
        });
      }

      conversationHistory.push({
        id: randomUUID(),
        role: "assistant",
        content: reply,

        ...(result.ragSources?.length ? { ragSources: result.ragSources } : {}),

        ...(publicTransportContext ? { publicTransportContext } : {}),
      });
    }

    // Persist conversation history.
    await this._tripGraphService.updateConversationHistory(currentThreadId, conversationHistory);

    console.log("PERSISTED CONVERSATION HISTORY:", JSON.stringify(conversationHistory, null, 2));

    // ============================================================
    // RETURN NORMAL TRIP-PLANNING RESPONSE
    // ============================================================

    return {
      reply,
      title: result.title,
      requirements: result.tripRequirements,
      missingFields: result.missingFields,
      isComplete: result.isComplete,
      canGenerateDraft: result.canGenerateDraft,
      routeChanged: result.routeChanged,
      route: result.route,
      publicTransport: publicTransportOptions,
      terminalSelection: null,
      ragSources: result.ragSources ?? [],
      conversationHistory,
      threadId: currentThreadId,
      tripId: trip._id.toString(),
      generatedItinerary: result.generatedItinerary,
    };
  }

  public async getPlanningState(threadId: string): Promise<AIChatResult | null> {
    const trip = await this._tripRepository.findByThreadId(threadId);

    if (!trip) {
      return null;
    }

    const state = await this._tripGraphService.getState(threadId);

    if (!state) {
      return null;
    }

    const itinerary = await this._itineraryService.getItineraryByTripId(
      trip._id.toString(),
      threadId,
    );

    console.log(
      "RESTORED CONVERSATION HISTORY:",
      JSON.stringify(state.conversationHistory, null, 2),
    );

    const terminalSelection =
      state.terminalSelection.status !== "NOT_STARTED"
        ? {
            status: state.terminalSelection.status,
            source: {
              city: state.transportationSearch.source,
              terminals: state.terminalSelection.sourceTerminals,
              selectedTerminal: state.terminalSelection.selectedSourceTerminal,
            },
            destination: {
              city: state.transportationSearch.destination,
              terminals: state.terminalSelection.destinationTerminals,
              selectedTerminal: state.terminalSelection.selectedDestinationTerminal,
            },
          }
        : null;

    return {
      reply: state.response,
      title: state.title,
      requirements: state.tripRequirements,
      missingFields: state.missingFields,
      isComplete: state.isComplete,
      canGenerateDraft: state.canGenerateDraft,
      routeChanged: state.routeChanged,
      route: state.route,

      // Confirmed transport restoration will be implemented separately.
      publicTransport: null,
      terminalSelection,

      ragSources: state.ragSources ?? [],
      conversationHistory: state.conversationHistory ?? [],
      threadId,
      tripId: trip._id.toString(),

      generatedItinerary: itinerary
        ? {
            title: itinerary.title,
            days: itinerary.days,
          }
        : null,
    };
  }

  public async skipPublicTransport(threadId: string): Promise<ChatMessage[]> {
    const trip = await this._tripRepository.findByThreadId(threadId);

    if (!trip) {
      throw new AppError(STATUS_CODES.NOT_FOUND, "Trip not found.");
    }

    const result = await this._tripGraphService.skipPublicTransport(threadId);

    return result.conversationHistory ?? [];
  }

  //Resume transportation search after terminal selection.
  public async selectTransportationTerminals(
    threadId: string,
    selection: TerminalSelectionInput,
  ): Promise<AIChatResult> {
    // Retrieve the trip.
    const trip = await this._tripRepository.findByThreadId(threadId);

    if (!trip) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_NOT_FOUND);
    }

    console.log("[Public Transport] Resuming terminal selection.");

    // Resume the interrupted LangGraph workflow.
    const result = await this._tripGraphService.resumeTerminalSelection(threadId, selection);

    // Verify that terminal selection is complete.
    if (result.terminalSelection.status !== "COMPLETED") {
      throw new Error("Terminal selection could not be completed.");
    }

    // Fetch transportation options using the selected terminals.
    return this.fetchTransportationOptions(threadId, trip._id.toString(), result);
  }

  public async retryTransportationSearch(
    threadId: string,
    selection: TerminalSelectionInput,
  ): Promise<AIChatResult> {
    // Retrieve the trip.
    const trip = await this._tripRepository.findByThreadId(threadId);

    if (!trip) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_NOT_FOUND);
    }

    console.log("[Public Transport] Retrying transportation search.");

    // Update the selected terminals in the existing graph checkpoint.
    // This also supports retrying with the same terminal IDs.
    const result = await this._tripGraphService.updateTerminalSelection(threadId, selection);

    // Fetch transportation options using the updated selection.
    return this.fetchTransportationOptions(threadId, trip._id.toString(), result);
  }

  private async fetchTransportationOptions(
    threadId: string,
    tripId: string,
    result: TripGraphState,
  ): Promise<AIChatResult> {
    const selectedSourceTerminal = result.terminalSelection.selectedSourceTerminal;

    const selectedDestinationTerminal = result.terminalSelection.selectedDestinationTerminal;

    if (!selectedSourceTerminal || !selectedDestinationTerminal) {
      throw new Error("Selected terminals are missing.");
    }

    const requestedModes = result.transportationIntent?.modes ?? [];

    if (requestedModes.length === 0) {
      throw new Error("No transportation modes were selected.");
    }

    const searchRequest = {
      source: selectedSourceTerminal.city,
      destination: selectedDestinationTerminal.city,
      travelDate: result.transportationSearch.travelDate,
    };

    const publicTransportOptions = await this._publicTransportService.getPublicTransportOptions(
      tripId,
      requestedModes,
      searchRequest,
    );

    const hasAvailableOptions = publicTransportOptions.segments.some(
      (segment) => segment.options.length > 0,
    );

    const reply = hasAvailableOptions
      ? "Here are the public transportation options available for your selected route."
      : "I couldn't find available transportation options for your selected route. You can try another travel mode or search again later.";

    const publicTransportContext = this.createPublicTransportContext(publicTransportOptions);

    const conversationHistory: ChatMessage[] = [...(result.conversationHistory ?? [])];

    conversationHistory.push({
      id: randomUUID(),
      role: "assistant",
      content: reply,
      ...(publicTransportContext ? { publicTransportContext } : {}),
    });

    await this._tripGraphService.updateConversationHistory(threadId, conversationHistory);

    return {
      reply,
      title: result.title,
      requirements: result.tripRequirements,
      missingFields: result.missingFields,
      isComplete: result.isComplete,
      canGenerateDraft: result.canGenerateDraft,
      routeChanged: result.routeChanged,
      route: result.route,
      publicTransport: publicTransportOptions,
      terminalSelection: {
        status: "COMPLETED",
        source: {
          city: result.transportationSearch.source,
          terminals: result.terminalSelection.sourceTerminals,
          selectedTerminal: selectedSourceTerminal,
        },
        destination: {
          city: result.transportationSearch.destination,
          terminals: result.terminalSelection.destinationTerminals,
          selectedTerminal: selectedDestinationTerminal,
        },
      },
      ragSources: result.ragSources ?? [],
      conversationHistory,
      threadId,
      tripId,
      generatedItinerary: null,
    };
  }

  public async confirmPublicTransport(threadId: string): Promise<ChatMessage[]> {
    const trip = await this._tripRepository.findByThreadId(threadId);

    if (!trip) {
      throw new Error("Trip not found.");
    }

    const confirmationMessage =
      trip.tripMode === "group"
        ? "Your transportation details have been added to the Ledger for one passenger. You can update the passenger count and manage expense splitting anytime from the Ledger tab."
        : "Your transportation details have been added to the Ledger for one passenger. You can update the passenger count and total cost anytime from the Ledger tab.";

    const result = await this._tripGraphService.confirmPublicTransport(
      threadId,
      confirmationMessage,
    );

    return result.conversationHistory ?? [];
  }

  /*
   * Extract only the route, date and transport modes.
   * Full transport options are not stored in conversation history.
   */
  private createPublicTransportContext(
    response: IPublicTransportResponse,
  ): ChatMessage["publicTransportContext"] {
    const segments = response.segments
      .filter((segment) => segment.options.length > 0)
      .map((segment) => ({
        from: segment.from,
        to: segment.to,
        travelDate: segment.travelDate,
        modes: [...new Set(segment.options.map((option) => option.mode))],
      }));

    if (segments.length === 0) {
      return undefined;
    }

    return { segments };
  }

  private shouldFetchPublicTransport(
    previous: TripRequirements | null,
    current: TripRequirements,
  ): boolean {
    const currentMode = current.travelMode?.toLowerCase();

    const isPublicTransport =
      currentMode === "train" ||
      currentMode === "flight" ||
      (currentMode === "bus" && current.travelType === "PUBLIC");

    if (!isPublicTransport) {
      return false;
    }

    // No previous requirements means this is a new selection.
    if (!previous) {
      return true;
    }

    const previousMode = previous.travelMode?.toLowerCase();

    const wasPreviouslyEligible =
      previousMode === "train" ||
      previousMode === "flight" ||
      (previousMode === "bus" && previous.travelType === "PUBLIC");

    // Previously selected transport was not eligible.
    if (!wasPreviouslyEligible) {
      return true;
    }

    // Check whether transport mode changed.
    if (previousMode !== currentMode) {
      return true;
    }

    // Check whether the bus type changed.
    if (currentMode === "bus" && previous.travelType !== current.travelType) {
      return true;
    }

    // Check whether source changed.
    if (previous.source !== current.source) {
      return true;
    }

    // Check whether destinations changed.
    const previousDestinations = previous.destinations.map((stop) =>
      stop.name.trim().toLowerCase(),
    );

    const currentDestinations = current.destinations.map((stop) => stop.name.trim().toLowerCase());

    if (JSON.stringify(previousDestinations) !== JSON.stringify(currentDestinations)) {
      return true;
    }

    // Check whether travel date changed.
    if (previous.startDate !== current.startDate) {
      return true;
    }

    return false;
  }
}
