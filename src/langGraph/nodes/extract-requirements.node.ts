import { TripExtractionService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-extraction.service";
import type { TripGraphState } from "../trip-graph.state";
import { ILogger } from "@/shared/logger/ILogger";

// Extract trip requirements from the user's message.
export const createExtractRequirementsNode = (
  tripExtractionService: TripExtractionService,
  _logger: ILogger,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    // Exclude transportation-related messages from requirement extraction.
    const requirementHistory = state.conversationHistory.filter(
      (message) => message.type !== "TRANSPORTATION",
    );

    // logger.info(
    //   "FILTERED REQUIREMENT HISTORY:",
    //   requirementHistory.map((message) => ({
    //     role: message.role,
    //     content: message.content,
    //     type: message.type,
    //   })),
    // );

    const extractionResult = await tripExtractionService.extractTripRequirements(
      state.userMessage,
      requirementHistory,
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
