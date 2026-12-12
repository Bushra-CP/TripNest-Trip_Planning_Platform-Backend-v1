import { randomUUID } from "node:crypto";

import type { TripGraphState } from "../trip-graph.state";

import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";

export const createResolveTransportationSearchNode = (
  transportationIntentService: TransportationIntentService,
) => {
  return async (state: TripGraphState) => {
    console.log("[Trip Graph] Resolving transportation search details.");

    const isPendingSearch = state.transportationSearch.status === "NEEDS_INPUT";

    const previousSearch = isPendingSearch ? state.transportationSearch : null;

    const extracted = await transportationIntentService.extractLocations(
      state.userMessage,
      previousSearch
        ? {
            source: previousSearch.source,
            destination: previousSearch.destination,
          }
        : undefined,
    );

    // Check whether this is a general transportation
    // request for a trip with multiple destinations.
    const isMultiDestinationRequest =
      !isPendingSearch &&
      !extracted.source &&
      !extracted.destination &&
      state.tripRequirements.destinations.length > 1;

    // Ask the user which route they want to search.
    if (isMultiDestinationRequest) {
      const route = [
        state.tripRequirements.source,
        ...state.tripRequirements.destinations.map((destination) => destination.name),
      ]
        .filter(Boolean)
        .join(" → ");

      const routePoints = [
        state.tripRequirements.source,
        ...state.tripRequirements.destinations.map((destination) => destination.name),
      ].filter((name): name is string => Boolean(name));

      const segments = routePoints
        .slice(1)
        .map((destination, index) => `${routePoints[index]} to ${destination}`);

      const response = `Your trip includes multiple destinations: ${route}.

You can search transportation separately for each route:

${segments.map((segment) => `• ${segment}`).join("\n")}

Which route would you like to search for first?`;

      const conversationHistory = [...(state.conversationHistory ?? [])];

      const lastMessage = conversationHistory[conversationHistory.length - 1];

      if (!(lastMessage?.role === "user" && lastMessage.content === state.userMessage)) {
        conversationHistory.push({
          id: randomUUID(),
          role: "user",
          content: state.userMessage,
        });
      }

      return {
        transportationSearch: {
          source: null,
          destination: null,
          travelDate: null,

          sourceOrigin: null,
          destinationOrigin: null,
          travelDateOrigin: null,

          status: "NEEDS_INPUT" as const,
        },

        response,
        conversationHistory,
      };
    }

    // Resolve source.
    const source =
      extracted.source ?? previousSearch?.source ?? state.tripRequirements.source ?? null;

    // Resolve destination.
    const destination =
      extracted.destination ??
      previousSearch?.destination ??
      state.tripRequirements.destinations[0]?.name ??
      null;

    // Resolve travel date.
    const travelDate =
      extracted.travelDate ??
      previousSearch?.travelDate ??
      state.tripRequirements.startDate ??
      null;

    const sourceOrigin = extracted.source
      ? "USER_MESSAGE"
      : previousSearch?.source
        ? previousSearch.sourceOrigin
        : state.tripRequirements.source
          ? "TRIP_REQUIREMENTS"
          : null;

    const destinationOrigin = extracted.destination
      ? "USER_MESSAGE"
      : previousSearch?.destination
        ? previousSearch.destinationOrigin
        : state.tripRequirements.destinations[0]?.name
          ? "TRIP_REQUIREMENTS"
          : null;

    const travelDateOrigin = extracted.travelDate
      ? "USER_MESSAGE"
      : previousSearch?.travelDate
        ? previousSearch.travelDateOrigin
        : state.tripRequirements.startDate
          ? "TRIP_REQUIREMENTS"
          : null;

    const status = source && destination ? "READY" : "NEEDS_INPUT";

    const conversationHistory = [...(state.conversationHistory ?? [])];

    const lastMessage = conversationHistory[conversationHistory.length - 1];

    if (!(lastMessage?.role === "user" && lastMessage.content === state.userMessage)) {
      conversationHistory.push({
        id: randomUUID(),
        role: "user",
        content: state.userMessage,
      });
    }

    console.log("[Trip Graph] Transportation search resolved:", {
      source,
      destination,
      travelDate,
      sourceOrigin,
      destinationOrigin,
      travelDateOrigin,
      status,
    });

    return {
      transportationSearch: {
        source,
        destination,
        travelDate,

        sourceOrigin,
        destinationOrigin,
        travelDateOrigin,

        status,
      },

      conversationHistory,
    };
  };
};
