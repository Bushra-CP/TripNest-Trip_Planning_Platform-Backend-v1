import { randomUUID } from "node:crypto";

import type { TripGraphState } from "../trip-graph.state";

import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";

import { TripDateService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-date.service";

import { ItineraryIntentService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-intent.service";

export const createResolveTransportationSearchNode = (
  transportationIntentService: TransportationIntentService,
  tripDateService: TripDateService,
  itineraryIntentService: ItineraryIntentService,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("[Transportation] Resolving search.");

    const isReturnJourney = state.journeyDirection === "RETURN";

    const isPendingSearch = state.transportationSearch.status === "NEEDS_INPUT";

    const previousSearch = isPendingSearch ? state.transportationSearch : null;

    const returnConfirmation = state.returnRouteConfirmation;

    const destinations = state.tripRequirements.destinations;

    const conversationHistory = [...(state.conversationHistory ?? [])];

    const addUserMessage = () => {
      const lastMessage = conversationHistory[conversationHistory.length - 1];

      if (lastMessage?.role !== "user" || lastMessage.content !== state.userMessage) {
        conversationHistory.push({
          id: randomUUID(),
          role: "user",
          content: state.userMessage,
          type: "TRANSPORTATION",
        });
      }
    };

    // --------------------------------------------------
    // TRANSPORTATION MODE
    // --------------------------------------------------

    const modes = state.transportationIntent.modes;

    const transportationIntent = {
      intent: "SEARCH" as const,
      modes,
    };

    // --------------------------------------------------
    // HANDLE RETURN ROUTE CONFIRMATION
    // --------------------------------------------------

    if (returnConfirmation?.status === "PENDING") {
      const confirmation = await itineraryIntentService.detectConfirmation(
        state.userMessage,
        "TRANSPORTATION",
      );

      console.log("[Transportation] Confirmation:", confirmation);

      if (confirmation === "NO") {
        addUserMessage();

        return {
          returnRouteConfirmation: {
            ...returnConfirmation,
            status: "REJECTED",
          },

          transportationIntent,

          transportationSearch: {
            plannedFrom: null,
            plannedTo: null,
            source: null,
            destination: null,
            travelDate: null,
            sourceOrigin: null,
            destinationOrigin: null,
            travelDateOrigin: null,
            status: "NEEDS_INPUT",
          },

          response:
            "No problem! Please specify your preferred departure location and destination for the return journey.",

          conversationHistory,
        };
      }

      if (confirmation === "YES") {
        const source = returnConfirmation.source;
        const destination = returnConfirmation.destination;

        const extractedDate = tripDateService.extractTransportationDate(state.userMessage);

        let travelDate: string | null = null;

        if (extractedDate) {
          const dateResult = tripDateService.validateTransportationDate(extractedDate);

          if (!dateResult.isValid) {
            addUserMessage();

            return {
              returnRouteConfirmation: {
                ...returnConfirmation,
                status: "CONFIRMED",
              },

              transportationIntent,

              transportationSearch: {
                plannedFrom: source,
                plannedTo: destination,
                source,
                destination,
                travelDate: null,
                sourceOrigin: "TRIP_REQUIREMENTS",
                destinationOrigin: "TRIP_REQUIREMENTS",
                travelDateOrigin: null,
                status: "NEEDS_INPUT",
              },

              response: dateResult.errorMessage ?? "Please provide a valid travel date.",

              conversationHistory,
            };
          }

          travelDate = dateResult.travelDate;
        }

        const hasDate = Boolean(travelDate);
        const hasMode = modes.length > 0;

        addUserMessage();

        return {
          returnRouteConfirmation: {
            ...returnConfirmation,
            status: "CONFIRMED",
          },

          transportationIntent,

          transportationSearch: {
            plannedFrom: source,
            plannedTo: destination,
            source,
            destination,
            travelDate,
            sourceOrigin: "TRIP_REQUIREMENTS",
            destinationOrigin: "TRIP_REQUIREMENTS",
            travelDateOrigin: travelDate ? "USER_MESSAGE" : null,
            status: hasDate && hasMode ? "READY" : "NEEDS_INPUT",
          },

          response: !hasDate
            ? `Great! Your return journey is from ${source} to ${destination}. On which date would you like to travel?`
            : !hasMode
              ? "Which transportation mode would you prefer: bus, train, or flight?"
              : "",

          conversationHistory,
        };
      }

      // Confirmation was unclear.
      // Check whether the user provided a different route.

      const routeResult = await transportationIntentService.extractLocations(state.userMessage);

      if (!routeResult.source || !routeResult.destination) {
        return {
          response: `Do you want to book your return journey from ${returnConfirmation.source} to ${returnConfirmation.destination}? Please confirm or reject this route.`,
        };
      }
    }

    // --------------------------------------------------
    // EXTRACT LOCATIONS AND DATE USING EXISTING LLM
    // --------------------------------------------------

    const extracted = await transportationIntentService.extractLocations(
      state.userMessage,
      previousSearch
        ? {
            source: previousSearch.source,
            destination: previousSearch.destination,
          }
        : undefined,
    );

    // --------------------------------------------------
    // RESOLVE ROUTE
    // --------------------------------------------------

    let source: string | null = null;

    let destination: string | null = null;

    let sourceOrigin: "USER_MESSAGE" | "TRIP_REQUIREMENTS" | null = null;

    let destinationOrigin: "USER_MESSAGE" | "TRIP_REQUIREMENTS" | null = null;

    // User explicitly provided a route.

    if (extracted.source && extracted.destination) {
      source = extracted.source;
      destination = extracted.destination;

      sourceOrigin = "USER_MESSAGE";
      destinationOrigin = "USER_MESSAGE";
    }

    // Preserve a previously confirmed or selected route.
    else if (previousSearch?.source && previousSearch?.destination) {
      source = previousSearch.source;
      destination = previousSearch.destination;

      sourceOrigin = previousSearch.sourceOrigin;
      destinationOrigin = previousSearch.destinationOrigin;
    }

    // Use trip requirements for a normal outbound journey.
    else if (!isReturnJourney) {
      source = state.tripRequirements.source ?? null;

      destination = destinations.length === 1 ? (destinations[0]?.name ?? null) : null;

      sourceOrigin = source ? "TRIP_REQUIREMENTS" : null;

      destinationOrigin = destination ? "TRIP_REQUIREMENTS" : null;
    }

    // --------------------------------------------------
    // HANDLE MULTI-DESTINATION OUTBOUND JOURNEY
    // --------------------------------------------------

    // Preserve the original outbound multi-destination behaviour.
    // Do not select the first destination automatically.

    const isMultiDestinationOutboundRequest =
      !isReturnJourney &&
      !isPendingSearch &&
      !extracted.source &&
      !extracted.destination &&
      destinations.length > 1;

    if (isMultiDestinationOutboundRequest) {
      const routePoints = [
        state.tripRequirements.source,
        ...destinations.map((item) => item.name),
      ].filter((name): name is string => Boolean(name));

      const route = routePoints.join(" → ");

      const segments = routePoints
        .slice(1)
        .map((destination, index) => `${routePoints[index]} to ${destination}`);

      addUserMessage();

      return {
        transportationIntent,

        transportationSearch: {
          plannedFrom: null,
          plannedTo: null,
          source: null,
          destination: null,
          travelDate: null,
          sourceOrigin: null,
          destinationOrigin: null,
          travelDateOrigin: null,
          status: "NEEDS_INPUT",
        },

        response: `Your trip includes multiple destinations: ${route}.

You can search transportation separately for each route:

${segments.map((segment) => `• ${segment}`).join("\n")}

Which route would you like to search for first?`,

        conversationHistory,
      };
    }

    // --------------------------------------------------
    // MULTI-DESTINATION RETURN JOURNEY
    // --------------------------------------------------

    if (isReturnJourney && destinations.length > 1 && !source && !destination) {
      const destinationNames = destinations.map((item) => item.name).join(" → ");

      addUserMessage();

      return {
        transportationIntent,

        transportationSearch: {
          plannedFrom: null,
          plannedTo: null,
          source: null,
          destination: null,
          travelDate: null,
          sourceOrigin: null,
          destinationOrigin: null,
          travelDateOrigin: null,
          status: "NEEDS_INPUT",
        },

        response: `Your trip includes multiple destinations: ${destinationNames}.

Please specify the departure location and destination for your return journey.`,

        conversationHistory,
      };
    }

    // --------------------------------------------------
    // SUGGEST SINGLE-DESTINATION RETURN ROUTE
    // --------------------------------------------------

    console.log("[Transportation] Return route eligibility:", {
      isReturnJourney,
      source,
      destination,
      isPendingSearch,
      returnConfirmation,
      tripSource: state.tripRequirements.source,
      destinations,
      destinationCount: destinations.length,
    });

    if (
      isReturnJourney &&
      !source &&
      !destination &&
      !isPendingSearch &&
      !returnConfirmation &&
      destinations.length === 1
    ) {
      const tripSource = state.tripRequirements.source?.trim() ?? "";

      const tripDestination = destinations[0]?.name?.trim() ?? "";

      if (tripSource && tripDestination) {
        const returnSource = tripDestination;
        const returnDestination = tripSource;

        addUserMessage();

        console.log("[Transportation] Suggested return route:", {
          returnSource,
          returnDestination,
        });

        return {
          returnRouteConfirmation: {
            status: "PENDING",
            source: returnSource,
            destination: returnDestination,
          },

          transportationIntent,

          transportationSearch: {
            plannedFrom: null,
            plannedTo: null,
            source: null,
            destination: null,
            travelDate: null,
            sourceOrigin: null,
            destinationOrigin: null,
            travelDateOrigin: null,
            status: "NEEDS_INPUT",
          },

          response: `Your trip is from ${tripSource} to ${tripDestination}.

Would you like to book your return journey from ${returnSource} to ${returnDestination}?`,

          conversationHistory,
        };
      }
    }

    // --------------------------------------------------
    // HANDLE MISSING ROUTE
    // --------------------------------------------------

    if (!source || !destination) {
      addUserMessage();

      return {
        transportationIntent,

        transportationSearch: {
          plannedFrom: source,
          plannedTo: destination,
          source,
          destination,
          travelDate: null,
          sourceOrigin,
          destinationOrigin,
          travelDateOrigin: null,
          status: "NEEDS_INPUT",
        },

        response: isReturnJourney
          ? "Please specify the departure location and destination for your return journey."
          : "Please specify the departure location and destination for your journey.",

        conversationHistory,
      };
    }

    // --------------------------------------------------
    // RESOLVE AND VALIDATE TRAVEL DATE
    // --------------------------------------------------

    const extractedDate =
      tripDateService.extractTransportationDate(state.userMessage) ?? extracted.travelDate;

    let travelDate = extractedDate ?? previousSearch?.travelDate ?? null;

    let travelDateOrigin: "USER_MESSAGE" | "TRIP_REQUIREMENTS" | null = extractedDate
      ? "USER_MESSAGE"
      : previousSearch?.travelDate
        ? previousSearch.travelDateOrigin
        : null;

    if (extractedDate) {
      const dateResult = tripDateService.validateTransportationDate(extractedDate);

      if (!dateResult.isValid) {
        addUserMessage();

        return {
          transportationIntent,

          transportationSearch: {
            plannedFrom: source,
            plannedTo: destination,
            source,
            destination,
            travelDate: null,
            sourceOrigin,
            destinationOrigin,
            travelDateOrigin: null,
            status: "NEEDS_INPUT",
          },

          response: dateResult.errorMessage ?? "Please provide a valid travel date.",

          conversationHistory,
        };
      }

      travelDate = dateResult.travelDate;

      travelDateOrigin = "USER_MESSAGE";
    }

    // --------------------------------------------------
    // CHECK REQUIRED DETAILS
    // --------------------------------------------------

    const hasDate = Boolean(travelDate);

    const hasMode = modes.length > 0;

    const status = hasDate && hasMode ? "READY" : "NEEDS_INPUT";

    // --------------------------------------------------
    // UPDATE CONVERSATION HISTORY
    // --------------------------------------------------

    addUserMessage();

    // --------------------------------------------------
    // RESPONSE
    // --------------------------------------------------

    let response = "";

    if (!hasDate) {
      response = `Your journey is from ${source} to ${destination}. On which date would you like to travel?`;
    } else if (!hasMode) {
      response = "Which transportation mode would you prefer: bus, train, or flight?";
    }

    console.log("[Transportation] Final search details:", {
      journeyDirection: state.journeyDirection,
      source,
      destination,
      travelDate,
      modes,
      status,
    });

    // --------------------------------------------------
    // RETURN UPDATED STATE
    // --------------------------------------------------

    return {
      transportationIntent,

      transportationSearch: {
        plannedFrom: source,
        plannedTo: destination,
        source,
        destination,
        travelDate,
        sourceOrigin,
        destinationOrigin,
        travelDateOrigin,
        status,
      },

      returnRouteConfirmation:
        isReturnJourney && extracted.source && extracted.destination ? null : returnConfirmation,

      conversationHistory,

      response,
    };
  };
};
