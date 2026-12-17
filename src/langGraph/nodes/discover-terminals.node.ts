import { ITerminalDiscoveryService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/terminal-discovery.service.interface";
import type { TripGraphState } from "../trip-graph.state";

export const createDiscoverTerminalsNode = (
  terminalDiscoveryService: ITerminalDiscoveryService,
) => {
  return async (state: TripGraphState) => {
    console.log("[Trip Graph] Starting terminal discovery.");

    const { source, destination } = state.transportationSearch;

    const modes = state.transportationIntent.modes;

    // Validate resolved transportation locations.
    if (!source || !destination) {
      console.log("[Trip Graph] Transportation locations are incomplete.");

      return {
        transportationSearch: {
          ...state.transportationSearch,
          status: "NEEDS_INPUT" as const,
        },
        response:
          "Please provide your departure city and destination before searching for transportation.",
      };
    }

    try {
      // Discover departure and arrival terminals.
      const result = await terminalDiscoveryService.discoverTerminals({
        source,
        destination,
        modes,
      });

      console.log("[Trip Graph] Terminal discovery completed.");

      return {
        terminalSelection: {
          sourceTerminals: result.source.terminals,
          destinationTerminals: result.destination.terminals,

          selectedSourceTerminal: null,
          selectedDestinationTerminal: null,

          status: "PENDING" as const,
        },

        response: "Please select your departure and arrival terminals.",
      };
    } catch (error) {
      console.error("[Trip Graph] Terminal discovery failed:", error);

      return {
        response:
          "I couldn't retrieve the transportation terminals right now. Your selected route, travel date, and transportation mode are saved. Please try again shortly.",
      };
    }
  };
};
