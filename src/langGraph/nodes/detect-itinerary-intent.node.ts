import { ItineraryIntentService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-intent.service";
import type { TripGraphState } from "../trip-graph.state";
import type { TripRequirements } from "@/interfaces/trip-planning/trip.interfaces";

const hasTripRequirementsChanged = (
  previous: TripRequirements,
  current: TripRequirements,
): boolean => {
  const normalize = (value: string | null) => value?.trim().toLowerCase() ?? null;

  const normalizeArray = (values: string[]) => values.map((value) => normalize(value)).sort();

  const normalizeDestinations = (requirements: TripRequirements) =>
    requirements.destinations.map((destination) => ({
      name: normalize(destination.name),

      days:
        requirements.destinations.length === 1 && destination.days == null
          ? requirements.totalDays
          : destination.days,
    }));

  const previousDestinations = normalizeDestinations(previous);

  const currentDestinations = normalizeDestinations(current);

  const previousRequirements = {
    source: normalize(previous.source),
    destinations: previousDestinations,
    startDate: previous.startDate,
    numberOfTravelers: previous.numberOfTravelers,
    budget: previous.budget,
    travelMode: normalize(previous.travelMode),
    travelType: previous.travelType,
    tripType: normalize(previous.tripType),
    preferences: normalizeArray(previous.preferences),
    mustVisitPlaces: normalizeArray(previous.mustVisitPlaces),
    preferredActivities: normalizeArray(previous.preferredActivities),
    excludedPlaces: normalizeArray(previous.excludedPlaces),
    excludedActivityTypes: normalizeArray(previous.excludedActivityTypes),
    additionalDetails: normalizeArray(previous.additionalDetails),
  };

  const currentRequirements = {
    source: normalize(current.source),
    destinations: currentDestinations,
    startDate: current.startDate,
    numberOfTravelers: current.numberOfTravelers,
    budget: current.budget,
    travelMode: normalize(current.travelMode),
    travelType: current.travelType,
    tripType: normalize(current.tripType),
    preferences: normalizeArray(current.preferences),
    mustVisitPlaces: normalizeArray(current.mustVisitPlaces),
    preferredActivities: normalizeArray(current.preferredActivities),
    excludedPlaces: normalizeArray(current.excludedPlaces),
    excludedActivityTypes: normalizeArray(current.excludedActivityTypes),
    additionalDetails: normalizeArray(current.additionalDetails),
  };

  return JSON.stringify(previousRequirements) !== JSON.stringify(currentRequirements);
};

export const createDetectItineraryIntentNode = (itineraryIntentService: ItineraryIntentService) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("\n========== DETECT ITINERARY INTENT ==========");

    console.log("CURRENT ITINERARY STATE:", {
      threadId: state.threadId,
      userMessage: state.userMessage,
      itineraryRequested: state.itineraryRequested,
      itineraryAction: state.itineraryAction,
      confirmationStatus: state.confirmationStatus,
      pendingItineraryChange: state.pendingItineraryChange,
      modificationFeasibility: state.modificationFeasibility,
      proposedItineraryDays: state.proposedItineraryDays.length,
      affectedDayNumbers: state.affectedDayNumbers,
      modificationClarificationRequested: state.modificationClarificationRequested,
      recommendationRequested: state.recommendationRequested,
      recommendationDayNumber: state.recommendationDayNumber,
      generationReason: state.generationReason,
      pendingDurationChange: state.pendingDurationChange,
      previousTripRequirements: state.previousTripRequirements,
    });

    // Prepare conversation history for recommendation detection.
    const conversationHistory = state.conversationHistory
      .map((message) => `${message.role}: ${message.content}`)
      .join("\n");

    // ============================================================
    // STEP 1: HANDLE PENDING MODIFICATION CONFIRMATION
    // ============================================================

    const isPendingModificationConfirmation =
      state.itineraryRequested === true &&
      state.itineraryAction === "MODIFY" &&
      state.confirmationStatus === "PENDING" &&
      state.pendingItineraryChange !== null &&
      state.modificationFeasibility !== null;

    if (isPendingModificationConfirmation) {
      console.log("HANDLING PENDING MODIFICATION CONFIRMATION");

      const result = await itineraryIntentService.interpretModificationResponse(state.userMessage);

      console.log("MODIFICATION RESPONSE INTERPRETATION:", result);

      // ------------------------------------------------------------
      // 1A. USER CONFIRMED MODIFICATION
      // ------------------------------------------------------------

      if (result.intent === "CONFIRM") {
        console.log("USER CONFIRMED ITINERARY MODIFICATION");

        return {
          response: result.message,

          itineraryRequested: true,
          itineraryAction: "MODIFY",
          confirmationStatus: "CONFIRMED",

          // Preserve the exact proposal that was assessed.
          pendingItineraryChange: state.pendingItineraryChange,
          modificationFeasibility: state.modificationFeasibility,
          proposedItineraryDays: state.proposedItineraryDays,
          affectedDayNumbers: state.affectedDayNumbers,

          modificationClarificationRequested: false,
        };
      }

      // ------------------------------------------------------------
      // 1B. USER REJECTED MODIFICATION
      // ------------------------------------------------------------

      if (result.intent === "REJECT") {
        console.log("USER REJECTED ITINERARY MODIFICATION");

        return {
          response:
            result.message || "No problem. Your original saved itinerary remains unchanged.",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: "REJECTED",

          // Clear the rejected modification.
          pendingItineraryChange: null,
          modificationFeasibility: null,
          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // ------------------------------------------------------------
      // 1C. USER REQUESTED ADDITIONAL MODIFICATIONS
      // ------------------------------------------------------------

      if (result.intent === "MODIFY") {
        console.log("USER REQUESTED CHANGES TO THE PROPOSAL");

        if (!result.updatedRequest?.trim()) {
          return {
            response:
              "Could you please describe what you would like to change in the proposed itinerary?",

            itineraryRequested: true,
            itineraryAction: "MODIFY",
            confirmationStatus: "PENDING",

            pendingItineraryChange: state.pendingItineraryChange,
            modificationFeasibility: state.modificationFeasibility,
            proposedItineraryDays: state.proposedItineraryDays,
            affectedDayNumbers: state.affectedDayNumbers,

            modificationClarificationRequested: false,
          };
        }

        // Extract the newly requested modifications.
        const updatedChange = await itineraryIntentService.extractModification(
          result.updatedRequest,
          state.recommendedAttractions,
        );

        console.log("UPDATED ITINERARY MODIFICATION:", JSON.stringify(updatedChange, null, 2));

        return {
          response: "I've understood your additional changes. Let me reassess the itinerary.",

          itineraryRequested: true,
          itineraryAction: "MODIFY",
          confirmationStatus: null,

          // Replace the previous pending modification.
          pendingItineraryChange: updatedChange,

          // Previous feasibility assessment is no longer valid.
          modificationFeasibility: null,

          // A new proposal must be generated.
          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // ------------------------------------------------------------
      // 1D. USER ASKS A CLARIFICATION QUESTION
      // ------------------------------------------------------------

      if (result.intent === "CLARIFY") {
        console.log("USER NEEDS CLARIFICATION");

        // Check whether the user is actually requesting
        // attraction recommendations.
        const recommendation = await itineraryIntentService.detectRecommendationRequest(
          state.userMessage,
          conversationHistory,
        );

        console.log("RECOMMENDATION INTENT WHILE MODIFICATION IS PENDING:", recommendation);

        // ----------------------------------------------------------
        // 1D-1. ATTRACTION RECOMMENDATION REQUEST
        // ----------------------------------------------------------

        if (recommendation.recommendationRequested) {
          console.log("ROUTING TO ATTRACTION RECOMMENDATIONS");

          return {
            recommendationRequested: true,
            recommendationDayNumber: recommendation.dayNumber,
            recommendedAttractions: [],

            // Preserve the pending modification.
            itineraryRequested: true,
            itineraryAction: "MODIFY",
            confirmationStatus: "PENDING",

            pendingItineraryChange: state.pendingItineraryChange,
            modificationFeasibility: state.modificationFeasibility,
            proposedItineraryDays: state.proposedItineraryDays,
            affectedDayNumbers: state.affectedDayNumbers,

            modificationClarificationRequested: false,
          };
        }

        // ----------------------------------------------------------
        // 1D-2. NORMAL MODIFICATION CLARIFICATION
        // ----------------------------------------------------------

        console.log("ROUTING TO MODIFICATION CLARIFICATION");

        return {
          // The dedicated clarification node will generate
          // the actual response.
          response: "",

          itineraryRequested: true,
          itineraryAction: "MODIFY",
          confirmationStatus: "PENDING",

          // Preserve the existing proposal and its assessment.
          pendingItineraryChange: state.pendingItineraryChange,
          modificationFeasibility: state.modificationFeasibility,
          proposedItineraryDays: state.proposedItineraryDays,
          affectedDayNumbers: state.affectedDayNumbers,

          modificationClarificationRequested: true,
        };
      }
    }

    // ============================================================
    // STEP 2: HANDLE OTHER PENDING ITINERARY CONFIRMATIONS
    // ============================================================

    if (state.itineraryRequested === true && state.confirmationStatus === "PENDING") {
      console.log("HANDLING PENDING ITINERARY CONFIRMATION");

      // ------------------------------------------------------------
      // HANDLE PENDING ITINERARY DELETION CONFIRMATION
      // ------------------------------------------------------------

      if (state.itineraryAction === "DELETE") {
        console.log("HANDLING PENDING ITINERARY DELETION CONFIRMATION");

        const deletionConfirmation = await itineraryIntentService.detectConfirmation(
          state.userMessage,
        );

        console.log("DELETION CONFIRMATION:", deletionConfirmation);

        if (deletionConfirmation === "YES") {
          return {
            response: "Deletion confirmed. I'll delete your saved itinerary.",
            itineraryRequested: true,
            itineraryAction: "DELETE",
            confirmationStatus: "CONFIRMED",

            generationReason: null,
            pendingDurationChange: null,
            pendingItineraryChange: null,
            modificationFeasibility: null,
            proposedItineraryDays: [],
            affectedDayNumbers: [],
            modificationClarificationRequested: false,
            recommendationRequested: false,
            recommendationDayNumber: null,
            recommendedAttractions: [],
          };
        }

        if (deletionConfirmation === "NO") {
          return {
            response:
              "Okay, I won't delete your itinerary. Your saved itinerary remains unchanged.",
            itineraryRequested: false,
            itineraryAction: null,
            confirmationStatus: "REJECTED",

            generationReason: null,
            pendingDurationChange: null,
            pendingItineraryChange: null,
            modificationFeasibility: null,
            proposedItineraryDays: [],
            affectedDayNumbers: [],
            modificationClarificationRequested: false,
            recommendationRequested: false,
            recommendationDayNumber: null,
            recommendedAttractions: [],
          };
        }

        return {
          response:
            "Please confirm whether you want to delete your saved itinerary. Reply yes to delete it or no to keep it.",
          itineraryRequested: true,
          itineraryAction: "DELETE",
          confirmationStatus: "PENDING",

          generationReason: null,
          pendingDurationChange: null,
          pendingItineraryChange: null,
          modificationFeasibility: null,
          proposedItineraryDays: [],
          affectedDayNumbers: [],
          modificationClarificationRequested: false,
          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // This is the existing YES/NO confirmation flow for creation.
      const confirmation = await itineraryIntentService.detectConfirmation(state.userMessage);

      console.log("USER CONFIRMATION:", confirmation);
      console.log("PENDING CONFIRMATION USER MESSAGE:", state.userMessage);
      console.log("DETECTED CONFIRMATION:", confirmation);
      console.log("PENDING REQUIREMENTS:", state.pendingTripRequirements);

      // ------------------------------------------------------------
      // 2A. USER CONFIRMED
      // ------------------------------------------------------------

      if (confirmation === "YES") {
        console.log("USER CONFIRMED ITINERARY REQUEST");

        return {
          itineraryRequested: true,
          itineraryAction: state.itineraryAction,
          confirmationStatus: "CONFIRMED",

          generationReason: state.generationReason,
          pendingDurationChange: state.pendingDurationChange,

          pendingItineraryChange: state.pendingItineraryChange,
          modificationFeasibility: state.modificationFeasibility,
          proposedItineraryDays: state.proposedItineraryDays,
          affectedDayNumbers: state.affectedDayNumbers,

          modificationClarificationRequested: false,

          tripRequirements: state.pendingTripRequirements
            ? state.pendingTripRequirements
            : state.tripRequirements,

          pendingTripRequirements: null,
        };
      }

      // ------------------------------------------------------------
      // 2B. USER REJECTED
      // ------------------------------------------------------------

      if (confirmation === "NO") {
        console.log("USER REJECTED ITINERARY REQUEST");

        return {
          response: "No problem! Let me know whenever you'd like to continue planning your trip.",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: "REJECTED",

          pendingItineraryChange: null,
          modificationFeasibility: null,
          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          pendingTripRequirements: null,
        };
      }

      // ------------------------------------------------------------
      // 2C. CHECK FOR RECOMMENDATION REQUEST
      // ------------------------------------------------------------

      const recommendation = await itineraryIntentService.detectRecommendationRequest(
        state.userMessage,
        conversationHistory,
      );

      console.log("RECOMMENDATION INTENT WHILE ITINERARY CONFIRMATION IS PENDING:", recommendation);

      if (recommendation.recommendationRequested) {
        return {
          recommendationRequested: true,
          recommendationDayNumber: recommendation.dayNumber,
          recommendedAttractions: [],

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: null,

          pendingItineraryChange: null,
          modificationFeasibility: null,
          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,
        };
      }

      // ------------------------------------------------------------
      // 2D. CHECK FOR A NEW ITINERARY REQUEST
      // ------------------------------------------------------------

      const newIntent = await itineraryIntentService.detectIntent(state.userMessage);

      console.log("NEW ITINERARY INTENT:", newIntent);

      // A new modification needs its own extracted changes.
      if (newIntent.itineraryRequested && newIntent.itineraryAction === "MODIFY") {
        const change = await itineraryIntentService.extractModification(
          state.userMessage,
          state.recommendedAttractions,
        );

        return {
          itineraryRequested: true,
          itineraryAction: "MODIFY",
          confirmationStatus: null,

          pendingItineraryChange: change,
          modificationFeasibility: null,
          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // A new creation request replaces the previous request.
      if (newIntent.itineraryRequested && newIntent.itineraryAction === "CREATE") {
        console.log("NEW ITINERARY CREATION REQUEST:", newIntent.generationReason);

        return {
          itineraryRequested: true,
          itineraryAction: "CREATE",
          confirmationStatus: null,

          // Preserve the reason for generating the itinerary.
          generationReason: newIntent.generationReason,

          // Clear any previous duration-change request.
          pendingDurationChange: null,

          pendingItineraryChange: null,
          modificationFeasibility: null,
          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // ------------------------------------------------------------
      // 2E. CONFIRMATION STILL PENDING
      // ------------------------------------------------------------

      return {
        response:
          "Would you like me to proceed with generating your itinerary? Please confirm or tell me what you would like to change about your trip.",

        itineraryRequested: true,
        itineraryAction: state.itineraryAction,
        confirmationStatus: "PENDING",

        pendingItineraryChange: state.pendingItineraryChange,
        modificationFeasibility: state.modificationFeasibility,
        proposedItineraryDays: state.proposedItineraryDays,
        affectedDayNumbers: state.affectedDayNumbers,

        modificationClarificationRequested: false,
      };
    }

    console.log("\n========== REQUIREMENT CHANGE DEBUG ==========");

    console.log("HAS EXISTING ITINERARY:", state.hasExistingItinerary);

    console.log("PENDING TRIP REQUIREMENTS:", state.pendingTripRequirements);

    console.log("PREVIOUS REQUIREMENTS:", JSON.stringify(state.previousTripRequirements, null, 2));

    console.log("CURRENT REQUIREMENTS:", JSON.stringify(state.tripRequirements, null, 2));

    console.log(
      "REQUIREMENTS CHANGED:",
      hasTripRequirementsChanged(state.previousTripRequirements, state.tripRequirements),
    );

    console.log("==============================================\n");

    // ============================================================
    // DETECT TRIP REQUIREMENT CHANGES
    // ============================================================

    if (
      !state.pendingTripRequirements &&
      hasTripRequirementsChanged(state.previousTripRequirements, state.tripRequirements)
    ) {
      console.log("TRIP REQUIREMENT CHANGE DETECTED");

      // CASE A: No existing itinerary
      if (!state.hasExistingItinerary) {
        console.log("NO EXISTING ITINERARY - UPDATING REQUIREMENTS");

        return {
          response:
            "I've updated your trip requirements. Is there anything else you'd like to change about your trip?",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: null,

          generationReason: null,
          pendingDurationChange: null,
          pendingTripRequirements: null,

          pendingItineraryChange: null,
          modificationFeasibility: null,

          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // CASE B: An itinerary already exists
      console.log("EXISTING ITINERARY - REQUESTING REPLACEMENT CONFIRMATION");

      return {
        response:
          "I understand that you want to change your trip requirements. These changes will require generating a new itinerary and replacing your existing one. Would you like me to proceed?",

        // Keep original requirements until confirmation.
        tripRequirements: state.previousTripRequirements,

        // Store updated requirements separately.
        pendingTripRequirements: state.tripRequirements,

        itineraryRequested: true,
        itineraryAction: "CREATE",
        confirmationStatus: "PENDING",
        generationReason: "REGENERATE",

        pendingDurationChange: null,
        pendingItineraryChange: null,
        modificationFeasibility: null,

        proposedItineraryDays: [],
        affectedDayNumbers: [],

        modificationClarificationRequested: false,

        recommendationRequested: false,
        recommendationDayNumber: null,
        recommendedAttractions: [],
      };
    }

    // ============================================================
    // STEP 3: DETECT ATTRACTION RECOMMENDATIONS FIRST
    // ============================================================

    const recommendation = await itineraryIntentService.detectRecommendationRequest(
      state.userMessage,
      conversationHistory,
    );

    console.log("ATTRACTION RECOMMENDATION INTENT:", recommendation);

    if (recommendation.recommendationRequested) {
      console.log("ATTRACTION RECOMMENDATION REQUEST DETECTED");

      return {
        recommendationRequested: true,
        recommendationDayNumber: recommendation.dayNumber,
        recommendedAttractions: [],

        itineraryRequested: false,
        itineraryAction: null,
        confirmationStatus: null,

        pendingItineraryChange: null,
        modificationFeasibility: null,
        proposedItineraryDays: [],
        affectedDayNumbers: [],

        modificationClarificationRequested: false,
      };
    }

    // ============================================================
    // STEP 4: DETECT ITINERARY CREATION OR MODIFICATION
    // ============================================================

    const result = await itineraryIntentService.detectIntent(state.userMessage);

    console.log("ITINERARY INTENT RESULT:", result);

    // ------------------------------------------------------------
    // 4A. HANDLE ITINERARY DELETION REQUEST
    // ------------------------------------------------------------

    if (result.itineraryRequested && result.itineraryAction === "DELETE") {
      console.log("ITINERARY DELETION REQUEST DETECTED");

      return {
        response:
          "Are you sure you want to delete your saved itinerary? This action cannot be undone.",

        itineraryRequested: true,
        itineraryAction: "DELETE",
        confirmationStatus: "PENDING",

        generationReason: null,
        pendingDurationChange: null,

        pendingItineraryChange: null,
        modificationFeasibility: null,
        proposedItineraryDays: [],
        affectedDayNumbers: [],

        modificationClarificationRequested: false,

        recommendationRequested: false,
        recommendationDayNumber: null,
        recommendedAttractions: [],
      };
    }

    // ------------------------------------------------------------
    // 4A. HANDLE ITINERARY MODIFICATION
    // ------------------------------------------------------------

    if (
      result.itineraryRequested &&
      result.itineraryAction === "MODIFY" &&
      state.hasExistingItinerary
    ) {
      console.log("ITINERARY MODIFICATION REQUEST DETECTED");

      const change = await itineraryIntentService.extractModification(
        state.userMessage,
        state.recommendedAttractions,
      );

      console.log("EXTRACTED ITINERARY MODIFICATION:", JSON.stringify(change, null, 2));

      return {
        itineraryRequested: true,
        itineraryAction: "MODIFY",
        confirmationStatus: null,

        pendingItineraryChange: change,
        modificationFeasibility: null,

        // Clear any previous proposal.
        proposedItineraryDays: [],
        affectedDayNumbers: [],

        modificationClarificationRequested: false,

        recommendationRequested: false,
        recommendationDayNumber: null,
        recommendedAttractions: [],
      };
    }

    // ------------------------------------------------------------
    // 4B. HANDLE ITINERARY CREATION
    // ------------------------------------------------------------

    if (result.itineraryRequested && result.itineraryAction === "CREATE") {
      console.log("ITINERARY GENERATION REQUEST DETECTED");
      console.log("GENERATION REASON:", result.generationReason);

      // ------------------------------------------------------------
      // HANDLE DURATION CHANGE
      // ------------------------------------------------------------

      if (result.generationReason === "DURATION_CHANGE") {
        console.log("DURATION CHANGE REQUEST DETECTED");

        const durationResult = await itineraryIntentService.extractDurationChange(
          state.userMessage,
          state.tripRequirements?.totalDays ?? 0,
        );

        console.log("EXTRACTED DURATION:", durationResult);

        // The current duration should come from the existing saved
        // requirements, not from the extracted new requirements.
        const currentDays = state.previousTripRequirements.totalDays;
        const newDays = durationResult.newTotalDays;

        if (currentDays === null) {
          return {
            response:
              "I couldn't determine your current trip duration. Please update your trip details first.",

            itineraryRequested: false,
            itineraryAction: null,
            confirmationStatus: null,

            generationReason: null,
            pendingDurationChange: null,
          };
        }

        // ----------------------------------------------------------
        // 4B-1. INVALID OR UNDETERMINED DURATION
        // ----------------------------------------------------------

        if (newDays === null) {
          return {
            response: durationResult.message,

            itineraryRequested: false,
            itineraryAction: null,
            confirmationStatus: null,

            generationReason: null,
            pendingDurationChange: null,
          };
        }

        // ----------------------------------------------------------
        // 4B-2. REQUESTED DURATION IS THE SAME
        // ----------------------------------------------------------

        if (newDays === currentDays) {
          return {
            response: `Your trip is already planned for ${currentDays} days. There is no duration change needed.`,

            itineraryRequested: false,
            itineraryAction: null,
            confirmationStatus: null,

            generationReason: null,
            pendingDurationChange: null,
          };
        }

        // ----------------------------------------------------------
        // 4B-3. HANDLE DURATION CHANGE BASED ON ITINERARY EXISTENCE
        // ----------------------------------------------------------

        // CASE A: No existing itinerary
        if (!state.hasExistingItinerary) {
          console.log("NO EXISTING ITINERARY - UPDATING TRIP DURATION");

          return {
            response: `Sure! I've updated your trip duration from ${currentDays} days to ${newDays} days. Is there anything else you'd like to change about your trip?`,

            // Update requirements directly.
            tripRequirements: {
              ...state.tripRequirements,
              totalDays: newDays,
            },

            itineraryRequested: false,
            itineraryAction: null,
            confirmationStatus: null,

            generationReason: null,
            pendingDurationChange: null,

            pendingItineraryChange: null,
            modificationFeasibility: null,

            proposedItineraryDays: [],
            affectedDayNumbers: [],

            modificationClarificationRequested: false,

            recommendationRequested: false,
            recommendationDayNumber: null,
            recommendedAttractions: [],
          };
        }

        // CASE B: An itinerary already exists
        console.log("EXISTING ITINERARY - REQUESTING REPLACEMENT CONFIRMATION");

        const durationChangeMessage = `Your current trip is planned for ${currentDays} days. Changing it to ${newDays} days will generate a new itinerary and replace your existing plan. Are you sure you'd like to proceed?`;

        return {
          response: durationChangeMessage,

          itineraryRequested: true,
          itineraryAction: "CREATE",
          confirmationStatus: "PENDING",

          generationReason: "DURATION_CHANGE",

          tripRequirements: {
            ...state.tripRequirements,
            totalDays: currentDays,
          },

          pendingDurationChange: {
            newTotalDays: newDays,
          },

          pendingItineraryChange: null,
          modificationFeasibility: null,

          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // ------------------------------------------------------------
      // HANDLE NORMAL CREATE OR REGENERATE
      // ------------------------------------------------------------

      if (result.generationReason === "REGENERATE") {
        // No existing itinerary to regenerate.
        if (!state.hasExistingItinerary) {
          console.log("NO EXISTING ITINERARY - REGENERATION NOT POSSIBLE");

          return {
            response: "You don't have an itinerary generated yet. Would you like me to create one?",

            itineraryRequested: false,
            itineraryAction: null,
            confirmationStatus: null,

            generationReason: null,

            pendingDurationChange: null,
            pendingItineraryChange: null,
            modificationFeasibility: null,

            proposedItineraryDays: [],
            affectedDayNumbers: [],

            modificationClarificationRequested: false,

            recommendationRequested: false,
            recommendationDayNumber: null,
            recommendedAttractions: [],
          };
        }

        // Existing itinerary: continue with the original confirmation.
        return {
          response:
            "Are you sure you want to regenerate your itinerary? I'll create a completely new itinerary based on your current trip requirements.",

          itineraryRequested: true,
          itineraryAction: "CREATE",
          confirmationStatus: "PENDING",

          generationReason: "REGENERATE",

          pendingDurationChange: null,

          pendingItineraryChange: null,
          modificationFeasibility: null,

          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // ------------------------------------------------------------
      // NORMAL ITINERARY CREATION
      // ------------------------------------------------------------

      // Check whether an itinerary already exists.
      if (state.hasExistingItinerary) {
        console.log("ITINERARY ALREADY EXISTS - BLOCKING DUPLICATE CREATION");

        return {
          response:
            "You already have an itinerary generated for this trip. You can check your existing itinerary. If you'd like a different plan, you can ask me to regenerate it.",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: null,

          generationReason: null,

          pendingDurationChange: null,
          pendingItineraryChange: null,
          modificationFeasibility: null,

          proposedItineraryDays: [],
          affectedDayNumbers: [],

          modificationClarificationRequested: false,

          recommendationRequested: false,
          recommendationDayNumber: null,
          recommendedAttractions: [],
        };
      }

      // No existing itinerary: proceed with normal generation.
      return {
        itineraryRequested: true,
        itineraryAction: "CREATE",
        confirmationStatus: null,

        generationReason: result.generationReason,

        pendingDurationChange: null,

        pendingItineraryChange: null,
        modificationFeasibility: null,

        proposedItineraryDays: [],
        affectedDayNumbers: [],

        modificationClarificationRequested: false,

        recommendationRequested: false,
        recommendationDayNumber: null,
        recommendedAttractions: [],
      };
    }

    // ============================================================
    // STEP 5: CLEAR COMPLETED CONFIRMATION STATE
    // ============================================================

    if (state.itineraryRequested && state.confirmationStatus === "CONFIRMED") {
      console.log("CLEARING COMPLETED ITINERARY CONFIRMATION");

      return {
        itineraryRequested: false,
        itineraryAction: null,
        confirmationStatus: null,

        pendingItineraryChange: null,
        modificationFeasibility: null,
        proposedItineraryDays: [],
        affectedDayNumbers: [],

        modificationClarificationRequested: false,
      };
    }

    // ============================================================
    // STEP 6: PRESERVE AN EXISTING ITINERARY REQUEST
    // ============================================================

    if (state.itineraryRequested) {
      console.log("PRESERVING EXISTING ITINERARY REQUEST");

      return {
        itineraryRequested: true,
        itineraryAction: state.itineraryAction,
        confirmationStatus: state.confirmationStatus,

        pendingItineraryChange: state.pendingItineraryChange,
        modificationFeasibility: state.modificationFeasibility,
        proposedItineraryDays: state.proposedItineraryDays,
        affectedDayNumbers: state.affectedDayNumbers,

        modificationClarificationRequested: false,
      };
    }

    // ============================================================
    // STEP 7: CONTINUE NORMAL TRIP-PLANNING CONVERSATION
    // ============================================================

    console.log("NO ITINERARY OR RECOMMENDATION INTENT DETECTED");

    return {
      itineraryRequested: false,
      itineraryAction: null,

      recommendationRequested: false,
      recommendationDayNumber: null,
      recommendedAttractions: [],

      confirmationStatus: null,

      pendingItineraryChange: null,
      modificationFeasibility: null,
      proposedItineraryDays: [],
      affectedDayNumbers: [],

      modificationClarificationRequested: false,
    };
  };
};
