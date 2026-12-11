import { randomUUID } from "node:crypto";

import type { TripGraphState } from "../trip-graph.state";

import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";

export const createResolveTransportationSearchNode = (
  transportationIntentService: TransportationIntentService,
) => {
  return async (state: TripGraphState) => {
    console.log("[Trip Graph] Resolving transportation search details.");

    // Check whether the user is answering a previous
    // transportation search question.
    const isPendingSearch = state.transportationSearch.status === "NEEDS_INPUT";

    const previousSearch = isPendingSearch ? state.transportationSearch : null;

    // Extract locations from the latest user message.
    const extracted = await transportationIntentService.extractLocations(
      state.userMessage,
      previousSearch
        ? {
            source: previousSearch.source,
            destination: previousSearch.destination,
          }
        : undefined,
    );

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

    // Track where each value originated.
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

    // Source and destination are mandatory.
    // Travel date is optional.
    const status = source && destination ? "READY" : "NEEDS_INPUT";

    // Restore existing conversation history.
    const conversationHistory = [...(state.conversationHistory ?? [])];

    // Add the current user message only if it is not already present.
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
