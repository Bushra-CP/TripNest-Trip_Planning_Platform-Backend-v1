import { ItineraryTemplateRetrievalService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-template-retrieval.service";

import type { TripGraphState } from "../trip-graph.state";

import { ItineraryGenerationService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-generation.service";
import { ItineraryScheduleService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-schedule.service";
import { ITripExpenseService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";
import { ILogger } from "@/shared/logger/ILogger";

export const createGenerateItineraryNode = (
  logger: ILogger,
  itineraryTemplateRetrievalService: ItineraryTemplateRetrievalService,
  itineraryGenerationService: ItineraryGenerationService,
  itineraryScheduleService: ItineraryScheduleService,
  tripExpenseService: ITripExpenseService,
) => {
  return async (state: TripGraphState): Promise<Partial<TripGraphState>> => {
    console.log("\n========== GENERATE ITINERARY NODE STARTED ==========\n");

    try {
      // STEP 1: Check itinerary generation conditions

      console.log("STEP 1: CHECKING GENERATION CONDITIONS");

      console.log("GENERATION STATE:", {
        itineraryRequested: state.itineraryRequested,
        itineraryAction: state.itineraryAction,
        confirmationStatus: state.confirmationStatus,
        generationReason: state.generationReason,
        pendingDurationChange: state.pendingDurationChange,
      });

      if (
        state.confirmationStatus !== "CONFIRMED" ||
        !state.itineraryRequested ||
        state.itineraryAction !== "CREATE"
      ) {
        console.log("GENERATION CANCELLED: Confirmation conditions not satisfied");

        return {
          itineraryGeneratedNow: false,
          response: "Please confirm your itinerary request before proceeding.",
        };
      }

      // STEP 1.1: Retrieve selected public transportation expenses.

      logger.info("\nSTEP 1.1: RETRIEVING PUBLIC TRANSPORT EXPENSES");

      const publicTransportExpenses = await tripExpenseService.getExpensesByCategory(
        state.tripId,
        state.threadId,
        "PUBLIC_TRANSPORT",
      );

      logger.info("PUBLIC TRANSPORT EXPENSE COUNT", {
        count: publicTransportExpenses.length,
      });

      logger.info("PUBLIC TRANSPORT EXPENSES", {
        expenses: publicTransportExpenses.map((expense) => ({
          title: expense.title,
          status: expense.status,
          details: expense.details,
        })),
      });

      // STEP 1.2: Extract transportation details.

      const selectedTransportJourneys = publicTransportExpenses.map((expense) => {
        const details = expense.details;

        return {
          title: expense.title,
          status: expense.status,
          mode: details.mode,
          from: details.from,
          to: details.to,
          travelDate: details.travelDate,
          departure: details.departure,
          arrival: details.arrival,
          duration: details.duration,
        };
      });

      logger.info("EXTRACTED PUBLIC TRANSPORT JOURNEYS", {
        journeys: selectedTransportJourneys,
      });

      // STEP 1.3: Understand the overall trip route.

      const tripRoute = [
        state.tripRequirements.source,
        ...state.tripRequirements.destinations.map((destination) => destination.name),
      ];

      logger.info("OVERALL TRIP ROUTE", {
        source: state.tripRequirements.source,
        destinations: state.tripRequirements.destinations,
        route: tripRoute,
      });

      logger.info("SELECTED TRANSPORTATION ROUTES", {
        journeys: selectedTransportJourneys.map((journey) => ({
          from: journey.from,
          to: journey.to,
          departure: journey.departure,
          arrival: journey.arrival,
          mode: journey.mode,
        })),
      });

      // STEP 1.3: Prepare trip requirements.
      const trip = {
        ...state.tripRequirements,

        totalDays:
          state.generationReason === "DURATION_CHANGE" && state.pendingDurationChange?.newTotalDays
            ? state.pendingDurationChange.newTotalDays
            : state.tripRequirements.totalDays,
      };

      console.log("TRIP REQUIREMENTS:", JSON.stringify(trip, null, 2));

      // STEP 2: Construct RAG search query

      console.log("\nSTEP 2: CONSTRUCTING ITINERARY SEARCH QUERY");

      const query = [
        trip.source ? `Starting location: ${trip.source}.` : null,

        trip.destinations.length > 0
          ? `Destinations: ${trip.destinations.map((destination) => destination.name).join(", ")}.`
          : null,

        trip.totalDays !== null ? `Total duration: ${trip.totalDays} days.` : null,

        trip.numberOfTravelers !== null ? `Number of travelers: ${trip.numberOfTravelers}.` : null,

        trip.budget !== null ? `Total trip budget: ${trip.budget}.` : null,

        trip.travelMode ? `Travel mode: ${trip.travelMode}.` : null,

        trip.tripType ? `Trip type: ${trip.tripType}.` : null,

        trip.preferences.length > 0 ? `Preferences: ${trip.preferences.join(", ")}.` : null,

        trip.mustVisitPlaces.length > 0
          ? `Must-visit places: ${trip.mustVisitPlaces.join(", ")}.`
          : null,

        trip.preferredActivities.length > 0
          ? `Preferred activities: ${trip.preferredActivities.join(", ")}.`
          : null,

        trip.excludedPlaces.length > 0
          ? `Excluded places: ${trip.excludedPlaces.join(", ")}.`
          : null,

        trip.excludedActivityTypes.length > 0
          ? `Excluded activity types: ${trip.excludedActivityTypes.join(", ")}.`
          : null,

        trip.additionalDetails.length > 0
          ? `Additional requirements: ${trip.additionalDetails.join(", ")}.`
          : null,
      ]
        .filter((part): part is string => part !== null)
        .join("\n");

      if (!query.trim()) {
        console.log("GENERATION STOPPED: Empty search query");

        return {
          itineraryGeneratedNow: false,
          response:
            "I couldn't find enough trip details to search for a suitable itinerary. Please provide your trip requirements.",
        };
      }

      console.log("ITINERARY SEARCH QUERY:\n", query);

      // STEP 3: Retrieve itinerary templates when appropriate

      let templates: Awaited<
        ReturnType<typeof itineraryTemplateRetrievalService.retrieveTemplates>
      > = [];

      const shouldRetrieveTemplates = state.generationReason === "NORMAL";

      if (shouldRetrieveTemplates) {
        console.log("\nSTEP 3: STARTING TEMPLATE RETRIEVAL");

        const retrievalStartTime = Date.now();

        templates = await itineraryTemplateRetrievalService.retrieveTemplates(query, 5);

        console.log("TEMPLATE RETRIEVAL COMPLETED");

        console.log("RETRIEVED TEMPLATE COUNT:", templates.length);

        console.log("TEMPLATE RETRIEVAL TIME:", Date.now() - retrievalStartTime, "ms");
      } else {
        console.log("SKIPPING TEMPLATE RETRIEVAL FOR:", state.generationReason);
      }

      // STEP 4: Validate retrieved templates

      console.log("\nSTEP 4: STARTING TEMPLATE VALIDATION");

      const validationResults = templates.map((template, index) => {
        console.log(`\nVALIDATING TEMPLATE ${index + 1}`);
        console.log("TEMPLATE TITLE:", template.title);

        const validation = itineraryGenerationService.validateItinerary(
          template.days,
          trip,
          template,
        );

        console.log(
          `TEMPLATE ${index + 1} VALIDATION RESULT:`,
          JSON.stringify(validation, null, 2),
        );

        return {
          template,
          validation,
        };
      });

      // Find the first valid template.

      const suitableTemplate = validationResults.find(
        (result) => result.validation.isValid,
      )?.template;

      console.log("\nSUITABLE TEMPLATE FOUND:", Boolean(suitableTemplate));

      // STEP 5: Reuse template or generate a fresh itinerary

      let generatedItinerary;
      let reusedExistingTemplate = false;

      if (suitableTemplate) {
        console.log("\nSTEP 5: REUSING VALIDATED TEMPLATE");

        generatedItinerary = {
          title: suitableTemplate.title,
          days: suitableTemplate.days,
        };

        reusedExistingTemplate = true;

        console.log("VALIDATED TEMPLATE SELECTED:", suitableTemplate.title);

        console.log("REUSED EXISTING TEMPLATE: true");
      } else {
        console.log("\nSTEP 5: NO SUITABLE TEMPLATE FOUND");

        console.log("STARTING FRESH ITINERARY GENERATION...");

        const generationStartTime = Date.now();

        try {
          generatedItinerary = await itineraryGenerationService.generateItinerary(trip, []);

          console.log("\nFRESH ITINERARY GENERATED SUCCESSFULLY");

          console.log("ITINERARY GENERATION TIME:", Date.now() - generationStartTime, "ms");

          console.log("REUSED EXISTING TEMPLATE: false");
        } catch (error) {
          console.error("\nFRESH ITINERARY GENERATION FAILED");

          console.error("GENERATION ERROR:", error);

          if (error instanceof Error) {
            console.error("ERROR NAME:", error.name);
            console.error("ERROR MESSAGE:", error.message);
            console.error("ERROR STACK:", error.stack);
          }

          throw error;
        }
      }

      // STEP 6: Schedule each day using travel times and operating hours

      console.log("\nSTEP 6: STARTING ITINERARY SCHEDULING");

      const scheduledDays = [];

      for (const day of generatedItinerary.days) {
        console.log(`\n========== SCHEDULING DAY ${day.dayNumber} ==========`);

        // Calculate the travel date for this itinerary day.

        let travelDate: string | undefined;

        if (trip.startDate) {
          const [year, month, date] = trip.startDate.split("-").map(Number);

          const dayDate = new Date(Date.UTC(year!, month! - 1, date!));

          dayDate.setUTCDate(dayDate.getUTCDate() + day.dayNumber - 1);

          travelDate = dayDate.toISOString().slice(0, 10);
        }

        console.log("TRAVEL DATE:", travelDate ?? "Not provided");

        // Retrieve travel-time and operating-hours information.

        const analysis = await itineraryScheduleService.analyzeDayWithTravel(
          day,
          trip.travelMode!,
          travelDate,
        );

        console.log("DAY SCHEDULE ANALYSIS:");
        console.log(JSON.stringify(analysis, null, 2));

        // Prepare the information for the existing rescheduleDay method.

        const scheduledDay = await itineraryGenerationService.rescheduleDay({
          day,
          travelMode: trip.travelMode!,
          tripType: trip.tripType!,
          preferences: trip.preferences,

          travelLegs: analysis.travelLegs.map((leg) => ({
            from: leg.from,
            to: leg.to,
            durationMinutes: leg.durationMinutes,
            status: leg.status,
          })),

          operatingHours: analysis.operatingHoursAnalysis.map((hours) => ({
            stopName: hours.stopName,
            status: hours.status,
            operatingHoursStatus: hours.operatingHoursStatus,
            openingTime: hours.openingTime,
            closingTime: hours.closingTime,
            lastEntryTime: hours.lastEntryTime,
            operatingPeriods: hours.operatingPeriods,
            issues: hours.issues,
          })),
        });

        scheduledDays.push(scheduledDay);

        console.log(`DAY ${day.dayNumber} SCHEDULED SUCCESSFULLY`);

        console.log(JSON.stringify(scheduledDay, null, 2));
      }

      // Replace the original days with scheduled days.

      generatedItinerary = {
        ...generatedItinerary,
        days: scheduledDays,
      };

      console.log("\nALL ITINERARY DAYS SCHEDULED SUCCESSFULLY");

      // STEP 7: Log final itinerary

      console.log("\nSTEP 7: FINAL GENERATED ITINERARY");

      console.log(JSON.stringify(generatedItinerary, null, 2));

      // STEP 8: Return generated itinerary to graph state

      console.log("\nSTEP 8: UPDATING GRAPH STATE");

      console.log("ITINERARY GENERATION COMPLETED SUCCESSFULLY");

      console.log("FINAL TEMPLATE REUSE STATUS:", reusedExistingTemplate);

      console.log("\n========== GENERATE ITINERARY NODE FINISHED ==========\n");

      return {
        generatedItinerary,
        itineraryGeneratedNow: true,
        reusedExistingTemplate,
        response: "Itinerary generated successfully.",
      };
    } catch (error) {
      console.error("\n========== GENERATE ITINERARY NODE FAILED ==========");

      console.error("ERROR DETAILS:", error);

      if (error instanceof Error) {
        console.error("ERROR NAME:", error.name);
        console.error("ERROR MESSAGE:", error.message);
        console.error("ERROR STACK:", error.stack);
      }

      console.error("========== END OF GENERATION ERROR ==========\n");

      // Allow LangGraph's error handling to handle the exception.

      throw error;
    }
  };
};
