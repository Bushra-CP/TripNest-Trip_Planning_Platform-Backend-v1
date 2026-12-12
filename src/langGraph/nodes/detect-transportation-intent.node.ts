import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";
import type { TripGraphState } from "../trip-graph.state";

export const createDetectTransportationIntentNode = (
  transportationIntentService: TransportationIntentService,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("[Transportation Intent] Detecting intent:", state.userMessage);

    const detectedIntent = await transportationIntentService.detectIntent(state.userMessage);

    console.log("[Transportation Intent] Detected:", JSON.stringify(detectedIntent, null, 2));

    const isWaitingForRoute = state.transportationSearch.status === "NEEDS_INPUT";

    const hasResolvedRoute =
      Boolean(state.transportationSearch.source) && Boolean(state.transportationSearch.destination);

    const isWaitingForTerminals = hasResolvedRoute && state.terminalSelection.status === "PENDING";

    if (detectedIntent.intent === "NORMAL") {
      // Preserve the original transportation intent when
      // the user is providing missing route information.
      if (isWaitingForRoute) {
        console.log(
          "[Transportation Intent] Pending transportation search. Preserving previous intent:",
          state.transportationIntent,
        );

        return {
          transportationIntent: state.transportationIntent,
        };
      }

      // Otherwise, treat this as a normal trip-planning message
      // and clear stale terminal selection.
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

    let transportationIntent = detectedIntent;

    // Preserve transportation intent only while waiting
    // for the user to provide a missing route.
    if (isWaitingForRoute && !hasResolvedRoute) {
      transportationIntent = detectedIntent;
    }

    // Explicit transportation requests use the newly detected intent.
    if (isWaitingForTerminals) {
      transportationIntent = detectedIntent;
    }

    console.log(
      "[Transportation Intent] Final intent:",
      JSON.stringify(transportationIntent, null, 2),
    );

    return {
      transportationIntent,
    };
  };
};
