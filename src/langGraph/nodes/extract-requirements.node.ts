import { TripExtractionService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-extraction.service";
import type { TripGraphState } from "../trip-graph.state";

// Extract trip requirements from the user's message.
export const createExtractRequirementsNode = (tripExtractionService: TripExtractionService) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    const extractionResult = await tripExtractionService.extractTripRequirements(
      state.userMessage,
      state.conversationHistory,
      state.currentKnowledgeDestination,
    );

    console.log("\n========== TRIP EXTRACTION DEBUG ==========");

    console.log("LATEST USER MESSAGE:", state.userMessage);

    console.log("PREVIOUS DESTINATIONS:", state.tripRequirements.destinations);

    console.log("EXTRACTED DESTINATIONS:", extractionResult.requirements.destinations);

    console.log("EXTRACTED FULL REQUIREMENTS:", extractionResult.requirements);

    console.log("===========================================\n");

    // Normalize the previous travel type before copying the state.
    const previousTravelType =
      state.tripRequirements.travelType === "PUBLIC" ||
      state.tripRequirements.travelType === "PRIVATE"
        ? state.tripRequirements.travelType
        : null;

    return {
      title: extractionResult.title,

      previousTripRequirements: {
        ...state.tripRequirements,
        travelType: previousTravelType,
      },

      tripRequirements: extractionResult.requirements,
      missingFields: extractionResult.missingFields,
      destinationOrderChanged: extractionResult.destinationOrderChanged,
      currentKnowledgeDestination: extractionResult.knowledgeDestination,

      itineraryGeneratedNow: false,
    };
  };
};
