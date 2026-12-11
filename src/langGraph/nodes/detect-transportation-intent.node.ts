import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";
import type { TripGraphState } from "../trip-graph.state";

/**
 * Detect whether the user is explicitly requesting
 * public transportation options.
 */
export const createDetectTransportationIntentNode = (
  transportationIntentService: TransportationIntentService,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("[Transportation Intent] Detecting intent:", state.userMessage);

    const detectedIntent = await transportationIntentService.detectIntent(state.userMessage);

    console.log("[Transportation Intent] Detected:", JSON.stringify(detectedIntent, null, 2));

    const isPendingTransportationSearch = state.transportationSearch.status === "NEEDS_INPUT";

    const transportationIntent =
      isPendingTransportationSearch && detectedIntent.intent === "NORMAL"
        ? state.transportationIntent
        : detectedIntent;

    console.log(
      "[Transportation Intent] Final intent:",
      JSON.stringify(transportationIntent, null, 2),
    );

    return {
      transportationIntent,
    };
  };
};
