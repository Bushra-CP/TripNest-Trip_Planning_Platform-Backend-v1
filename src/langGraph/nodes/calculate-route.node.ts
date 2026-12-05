import { RoutePlanningService } from "@/services/user(traveler)/trip-planning/ai-planning/route-planning.service";
import type { TripGraphState } from "../trip-graph.state";

// Calculate the route using the existing route service.
export const createCalculateRouteNode = (routePlanningService: RoutePlanningService) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    const { source, destinations, travelMode } = state.tripRequirements;

    // Route cannot be calculated without a source and destination.
    if (!source || destinations.length === 0) {
      return {
        route: null,
      };
    }

    try {
      const route = await routePlanningService.calculateRoute({
        source,
        destinations: destinations.map((destination) => destination.name),
        travelMode,
      });

      return {
        route,
      };
    } catch (error) {
      console.error("Route calculation failed:", error);

      // Allow the conversation to continue even if route calculation fails.
      return {
        route: null,
      };
    }
  };
};
