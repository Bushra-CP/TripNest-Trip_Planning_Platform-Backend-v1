import {
  TransportationIntentService,
  type TransportationMode,
} from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";

import type { TripGraphState } from "../trip-graph.state";

export const createDetectTransportationIntentNode = (
  transportationIntentService: TransportationIntentService,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("[Transportation Intent] Detecting intent:", state.userMessage);

    const detectedIntent = await transportationIntentService.detectIntent(state.userMessage);

    console.log("[Transportation Intent] Detected:", JSON.stringify(detectedIntent, null, 2));

    const message = state.userMessage.toLowerCase().trim();

    // ------------------------------------------------------------
    // DETECT RETURN JOURNEY REQUEST
    // ------------------------------------------------------------

    const isReturnRequest =
      /\b(return\s+journey|return\s+trip|return\s+ticket|return\s+flight|return\s+train|return\s+bus|journey\s+back|travel\s+back|going\s+back|coming\s+back|round\s+trip)\b/i.test(
        message,
      );

    const isStartingReturnRequest =
      isReturnRequest && state.returnRouteConfirmation?.status !== "PENDING";

    // ------------------------------------------------------------
    // CHECK EXISTING TRANSPORTATION SEARCH STATE
    // ------------------------------------------------------------

    const isPendingSearch = state.transportationSearch.status === "NEEDS_INPUT";

    const isPendingReturnConfirmation = state.returnRouteConfirmation?.status === "PENDING";

    const isRejectedReturnConfirmation = state.returnRouteConfirmation?.status === "REJECTED";

    const search = state.transportationSearch;

    const hasSelectedRoute = Boolean(search.source && search.destination);

    const hasSelectedDate = Boolean(search.travelDate);

    const hasSelectedMode = state.transportationIntent.modes.length > 0;

    // ------------------------------------------------------------
    // IDENTIFY WHETHER THE USER ANSWERED THE PENDING QUESTION
    // ------------------------------------------------------------

    // Accept both simple answers such as "train" and sentences
    // such as "I will travel by train".

    const isModeAnswer =
      /^(bus|buses|train|trains|railway|railways|flight|flights)$/i.test(message) ||
      /\b(?:travel|travelling|traveling|go|going|prefer|choose|take)\s+(?:(?:by|in|on)\s+)?(?:a\s+)?(?:bus|train|flight)\b/i.test(
        message,
      );

    const isDateAnswer =
      /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}(?:st|nd|rd|th)?)\b/i.test(
        message,
      );

    const isRouteAnswer =
      /\bfrom\s+.+\s+to\s+.+/i.test(message) || /^[a-z\s]+?\s+to\s+[a-z\s]+$/i.test(message);

    const isConfirmationAnswer = /^(yes|yeah|yep|no|nope)$/i.test(message);

    // Only interpret a message as an answer to a transportation
    // question when a transportation search is actually pending.

    const isExpectedSearchAnswer =
      isPendingSearch &&
      ((!hasSelectedRoute && isRouteAnswer) ||
        (hasSelectedRoute && !hasSelectedDate && isDateAnswer) ||
        (hasSelectedRoute && hasSelectedDate && !hasSelectedMode && isModeAnswer));

    const isExpectedReturnConfirmation = isPendingReturnConfirmation && isConfirmationAnswer;

    const isContinuingTransportationFlow =
      !isStartingReturnRequest &&
      (isExpectedSearchAnswer ||
        isExpectedReturnConfirmation ||
        (isPendingReturnConfirmation && !isRejectedReturnConfirmation));

    // ------------------------------------------------------------
    // PRESERVE EXISTING TRANSPORTATION FLOW
    // ------------------------------------------------------------

    if (isContinuingTransportationFlow) {
      console.log("[Transportation Intent] Continuing existing transportation flow.");

      const selectedModes: TransportationMode[] = [];

      // Extract a mode only when the pending question is
      // specifically asking the user to select a mode.

      const isSelectingMode =
        isPendingSearch && hasSelectedRoute && hasSelectedDate && !hasSelectedMode && isModeAnswer;

      if (isSelectingMode) {
        if (/\b(bus|buses)\b/i.test(message)) {
          selectedModes.push("BUS");
        }

        if (/\b(train|trains|railway|railways)\b/i.test(message)) {
          selectedModes.push("TRAIN");
        }

        if (/\b(flight|flights|airline|airlines)\b/i.test(message)) {
          selectedModes.push("FLIGHT");
        }
      }

      const modes =
        selectedModes.length > 0
          ? [...new Set(selectedModes)]
          : detectedIntent.intent === "SEARCH" && detectedIntent.modes.length > 0
            ? detectedIntent.modes
            : state.transportationIntent.modes;

      console.log("[Transportation Intent] Selected transportation modes:", modes);

      return {
        transportationIntent: {
          intent: "SEARCH",
          modes,
        },

        journeyDirection: state.journeyDirection,

        transportationSearch: state.transportationSearch,

        returnRouteConfirmation: state.returnRouteConfirmation,

        terminalSelection: state.terminalSelection,
      };
    }

    // ------------------------------------------------------------
    // HANDLE NORMAL MESSAGE
    // ------------------------------------------------------------

    if (detectedIntent.intent === "NORMAL") {
      console.log(
        "[Transportation Intent] Normal message detected. Clearing stale terminal selection.",
      );

      return {
        transportationIntent: detectedIntent,

        terminalSelection: {
          sourceTerminals: [],
          destinationTerminals: [],
          selectedSourceTerminal: null,
          selectedDestinationTerminal: null,
          status: "NOT_STARTED",
        },
      };
    }

    // ------------------------------------------------------------
    // START A NEW TRANSPORTATION SEARCH
    // ------------------------------------------------------------

    console.log("[Transportation Intent] Starting a new transportation search.");

    const journeyDirection = isReturnRequest ? "RETURN" : "OUTBOUND";

    console.log("[Transportation Intent] Journey direction:", {
      userMessage: state.userMessage,
      isReturnRequest,
      journeyDirection,
    });

    return {
      transportationIntent: detectedIntent,

      journeyDirection,

      returnRouteConfirmation: null,

      terminalSelection: {
        sourceTerminals: [],
        destinationTerminals: [],
        selectedSourceTerminal: null,
        selectedDestinationTerminal: null,
        status: "NOT_STARTED",
      },

      transportationSearch: {
        plannedFrom: null,
        plannedTo: null,

        source: null,
        destination: null,

        travelDate: null,

        sourceOrigin: null,
        destinationOrigin: null,
        travelDateOrigin: null,

        status: "NOT_STARTED",
      },
    };
  };
};
