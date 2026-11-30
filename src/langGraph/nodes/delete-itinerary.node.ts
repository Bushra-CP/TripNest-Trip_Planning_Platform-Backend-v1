import type { TripGraphState } from "@/langGraph/trip-graph.state";

import type { IItineraryService } from "@/interfaces/IServices/user(traveler)/trip-planning/itinerary.service.interface";

export const createDeleteItineraryNode = (itineraryService: IItineraryService) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("\n========== DELETE ITINERARY ==========");

    try {
      // ==================================================
      // STEP 1: CHECK CONFIRMATION
      // ==================================================

      console.log("CHECKING DELETION STATE:", {
        confirmationStatus: state.confirmationStatus,
        itineraryRequested: state.itineraryRequested,
        itineraryAction: state.itineraryAction,
      });

      if (
        state.confirmationStatus !== "CONFIRMED" ||
        !state.itineraryRequested ||
        state.itineraryAction !== "DELETE"
      ) {
        console.error("DELETION WAS NOT CONFIRMED");

        return {
          response: "I haven't deleted your itinerary because your confirmation is missing.",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: null,
        };
      }

      // ==================================================
      // STEP 2: CHECK TRIP IDENTIFIERS
      // ==================================================

      if (!state.tripId || !state.threadId) {
        console.error("TRIP IDENTIFIERS ARE MISSING");

        return {
          response: "I couldn't identify your current trip. Your itinerary has not been deleted.",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: null,
        };
      }

      // ==================================================
      // STEP 3: DELETE THE ITINERARY
      // ==================================================

      console.log("DELETING SAVED ITINERARY");

      const deleted = await itineraryService.deleteItineraryByTripId(state.tripId, state.threadId);

      // ==================================================
      // STEP 4: CHECK DELETION RESULT
      // ==================================================

      if (!deleted) {
        console.log("NO ITINERARY WAS DELETED");

        return {
          response:
            "I couldn't find a saved itinerary to delete. Your itinerary may already have been deleted.",

          itineraryRequested: false,
          itineraryAction: null,
          confirmationStatus: null,
        };
      }

      console.log("ITINERARY DELETED SUCCESSFULLY");

      // ==================================================
      // STEP 5: RETURN UPDATED STATE
      // ==================================================

      return {
        response: "Your saved itinerary has been deleted successfully.",

        generatedItinerary: null,
        itineraryGeneratedNow: false,

        itineraryRequested: false,
        itineraryAction: null,
        confirmationStatus: null,

        pendingItineraryChange: null,
        modificationFeasibility: null,

        proposedItineraryDays: [],
        affectedDayNumbers: [],
      };
    } catch (error) {
      console.error("DELETE ITINERARY ERROR:", error);

      return {
        response:
          error instanceof Error
            ? `Something went wrong while deleting your itinerary: ${error.message}.`
            : "Something went wrong while deleting your itinerary. Please try again.",

        itineraryRequested: false,
        itineraryAction: null,
        confirmationStatus: null,
      };
    }
  };
};
