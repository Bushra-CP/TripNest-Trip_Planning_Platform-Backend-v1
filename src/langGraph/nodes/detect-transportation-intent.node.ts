import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";
import type { TripGraphState } from "../trip-graph.state";

/**
 * Detect whether the user is explicitly requesting
 * public transportation options.
 *
 *
 * The detected intent is stored in TripGraphState
 * and used by the graph for conditional routing.
 */
export const createDetectTransportationIntentNode = (
  transportationIntentService: TransportationIntentService,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("[Transportation Intent] Detecting intent:", state.userMessage);

    const transportationIntent = await transportationIntentService.detectIntent(state.userMessage);

    console.log("[Transportation Intent] Detected:", JSON.stringify(transportationIntent, null, 2));

    return {
      transportationIntent,
    };
  };
};
