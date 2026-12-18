import { ItineraryTemplateRetrievalService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-template-retrieval.service";

import type { TripGraphState } from "../trip-graph.state";

import {
  GeneratedItinerary,
  ItineraryGenerationService,
} from "@/services/user(traveler)/trip-planning/itinerary/itinerary-generation.service";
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

      // Convert optional expense detail values to strings safely.
      const getString = (value: unknown): string | undefined => {
        return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
      };

      // STEP 1.2: Extract transportation details.
      const selectedTransportJourneys = publicTransportExpenses.map((expense) => {
        const details = expense.details;

        return {
          title: expense.title,
          status: expense.status,

          // Original planned route
          plannedFrom: getString(details.plannedFrom),
          plannedTo: getString(details.plannedTo),

          // Actual transportation route
          mode: getString(details.mode) ?? "",
          from: getString(details.from) ?? "",
          to: getString(details.to) ?? "",

          // Journey timing
          travelDate: getString(details.travelDate),
          departure: getString(details.departure),
          arrival: getString(details.arrival),
          duration:
            typeof details.duration === "number"
              ? String(details.duration)
              : getString(details.duration),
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

      let generatedItinerary: GeneratedItinerary;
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

      // Identify the itinerary day for each selected transportation journey.

      // Parse a date-only value (YYYY-MM-DD) without local timezone shifting.
      const parseTravelDate = (value: string | null | undefined): Date | null => {
        if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return null;
        }

        const date = new Date(`${value}T00:00:00.000Z`);

        if (
          date.getUTCFullYear() !== Number(value.substring(0, 4)) ||
          date.getUTCMonth() + 1 !== Number(value.substring(5, 7)) ||
          date.getUTCDate() !== Number(value.substring(8, 10))
        ) {
          return null;
        }

        return date;
      };

      const parseJourneyDate = (value: string | null | undefined): Date | null => {
        if (!value || !/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(value)) {
          return null;
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime()) ? null : date;
      };

      // Use the trip start date when the user provided one.
      // Otherwise, use the earliest saved transportation travelDate.
      // Full departure datetime is a fallback for older expenses without travelDate.
      const journeyStartDates = selectedTransportJourneys
        .map(
          (journey) => parseTravelDate(journey.travelDate) ?? parseJourneyDate(journey.departure),
        )
        .filter((date): date is Date => date !== null)
        .sort((a, b) => a.getTime() - b.getTime());

      const itineraryStartDate =
        parseTravelDate(trip.startDate) ??
        parseJourneyDate(trip.startDate) ??
        journeyStartDates[0] ??
        null;

      // Compare calendar dates in UTC so timezone offsets do not shift itinerary days.
      const getDayNumber = (date: Date): number | null => {
        if (!itineraryStartDate) {
          return null;
        }

        const dateOnly = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

        const startDateOnly = Date.UTC(
          itineraryStartDate.getUTCFullYear(),
          itineraryStartDate.getUTCMonth(),
          itineraryStartDate.getUTCDate(),
        );

        const difference = Math.floor((dateOnly - startDateOnly) / (1000 * 60 * 60 * 24));

        return difference >= 0 ? difference + 1 : null;
      };

      const transportJourneysWithDay = selectedTransportJourneys.map((journey) => {
        // The saved travelDate is the primary source for the departure day.
        const departureDate =
          parseTravelDate(journey.travelDate) ?? parseJourneyDate(journey.departure);

        // Arrival must contain a full date/datetime to determine its calendar day.
        // A time-only value does not tell us whether the journey arrived overnight.
        const arrivalDate = parseJourneyDate(journey.arrival);

        const departureDayNumber = departureDate ? getDayNumber(departureDate) : null;

        const arrivalDayNumber = arrivalDate ? getDayNumber(arrivalDate) : null;

        const affectedDayNumbers: number[] = [];

        if (departureDayNumber !== null && arrivalDayNumber !== null) {
          if (arrivalDayNumber >= departureDayNumber) {
            for (let dayNumber = departureDayNumber; dayNumber <= arrivalDayNumber; dayNumber++) {
              affectedDayNumbers.push(dayNumber);
            }
          } else {
            // Keep the available dates so an invalid journey can be investigated.
            affectedDayNumbers.push(departureDayNumber, arrivalDayNumber);
          }
        } else if (departureDayNumber !== null) {
          affectedDayNumbers.push(departureDayNumber);
        } else if (arrivalDayNumber !== null) {
          affectedDayNumbers.push(arrivalDayNumber);
        }

        logger.info("JOURNEY DAY CALCULATION:", {
          departureDayNumber,
          arrivalDayNumber,
          affectedDayNumbers,
        });

        return {
          ...journey,
          departureDayNumber,
          arrivalDayNumber,
          affectedDayNumbers,
        };
      });

      logger.info("TRANSPORT JOURNEYS WITH ITINERARY DAYS", {
        itineraryStartDate: itineraryStartDate?.toISOString().slice(0, 10) ?? null,
        journeys: transportJourneysWithDay,
      });

      // STEP 6: Schedule each day using travel times and operating hours

      console.log("\nSTEP 6: STARTING ITINERARY SCHEDULING");

      const scheduledDays = [];

      for (const day of generatedItinerary.days) {
        console.log(`\n========== SCHEDULING DAY ${day.dayNumber} ==========`);

        // Calculate the travel date for this itinerary day.

        let travelDate: string | undefined;

        if (itineraryStartDate) {
          const dayDate = new Date(itineraryStartDate);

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

        // Get all saved transportation journeys affecting this day.
        const publicTransportJourneys = transportJourneysWithDay
          .filter((journey) => journey.affectedDayNumbers.includes(day.dayNumber))
          .map((journey) => {
            let dayRole: "DEPARTURE" | "ARRIVAL" | "IN_TRANSIT";

            if (journey.departureDayNumber === day.dayNumber) {
              dayRole = "DEPARTURE";
            } else if (journey.arrivalDayNumber === day.dayNumber) {
              dayRole = "ARRIVAL";
            } else {
              dayRole = "IN_TRANSIT";
            }

            return {
              from: journey.from,
              to: journey.to,
              mode: journey.mode,
              dayRole,
              ...(journey.departure ? { departure: journey.departure } : {}),
              ...(journey.arrival ? { arrival: journey.arrival } : {}),
              ...(journey.duration ? { duration: journey.duration } : {}),
            };
          });

        logger.info(`PUBLIC TRANSPORT JOURNEYS FOR DAY ${day.dayNumber}`, {
          journeys: publicTransportJourneys,
        });

        const scheduledDay = await itineraryGenerationService.rescheduleDay({
          day,
          travelMode: trip.travelMode!,
          tripType: trip.tripType!,
          preferences: trip.preferences,
          publicTransportJourneys,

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

      // Add the exact saved public transportation departure and arrival.
      const formatJourneyTime = (dateTime?: string): string | undefined => {
        if (!dateTime) return undefined;

        const match = dateTime.match(/T(\d{2}):(\d{2})/);

        if (!match) return undefined;

        let hours = Number(match[1]);
        const minutes = Number(match[2]);

        if (hours > 23 || minutes > 59) return undefined;

        const period = hours >= 12 ? "PM" : "AM";

        hours = hours % 12 || 12;

        return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${period}`;
      };

      generatedItinerary = {
        ...generatedItinerary,
        days: generatedItinerary.days.map((day) => {
          // Get ALL saved journeys affecting this day.
          const journeys = transportJourneysWithDay.filter((journey) =>
            journey.affectedDayNumbers.includes(day.dayNumber),
          );

          // No saved transportation booking exists for this day.
          if (journeys.length === 0) {
            const dayDetails = [
              day.title,
              day.description,
              ...day.stops.map((stop) => `${stop.name} ${stop.description} ${stop.location ?? ""}`),
            ]
              .join(" ")
              .toLowerCase();

            const routeEndpoints = [
              trip.source,
              ...trip.destinations.map((destination) => destination.name),
            ].filter(
              (place): place is string => typeof place === "string" && place.trim().length > 0,
            );

            const containsTripEndpoints =
              routeEndpoints.length >= 2 &&
              routeEndpoints.every((place) => dayDetails.includes(place.toLowerCase()));

            if (!containsTripEndpoints) return day;

            // Remove generated intercity transportation stops.
            const updatedStops = day.stops.filter((stop) => {
              const activityType = stop.activityType?.trim().toLowerCase() ?? "";

              return activityType !== "travel" && activityType !== "transportation";
            });

            return {
              ...day,
              stops: updatedStops,
            };
          }

          // Remove generated intercity transportation stops.
          const existingStops = day.stops.filter((stop) => {
            const activityType = stop.activityType?.trim().toLowerCase() ?? "";

            return activityType !== "travel" && activityType !== "transportation";
          });

          // Create transportation stops for every saved journey.
          const journeyStops = journeys.flatMap((journey) => {
            const stops = [];

            const isDepartureDay = journey.departureDayNumber === day.dayNumber;

            const isArrivalDay = journey.arrivalDayNumber === day.dayNumber;

            // Add departure stop.
            if (isDepartureDay) {
              const departureTime = formatJourneyTime(journey.departure);

              stops.push({
                name: `${journey.mode} departure: ${journey.from} to ${journey.to}`,
                description: `Board the ${journey.mode} transportation at ${journey.from} for the journey to ${journey.to}. This is based on your saved booking.`,
                activityType: "travel",
                location: journey.from,
                ...(departureTime ? { startTime: departureTime } : {}),
              });
            }

            // Add arrival stop.
            if (isArrivalDay) {
              const arrivalTime = formatJourneyTime(journey.arrival);

              stops.push({
                name: `${journey.mode} arrival: ${journey.from} to ${journey.to}`,
                description: `Arrive at ${journey.to} from ${journey.from} according to your saved booking.`,
                activityType: "travel",
                location: journey.to,
                ...(arrivalTime ? { startTime: arrivalTime } : {}),
              });
            }

            return stops;
          });

          const updatedStops = [...existingStops, ...journeyStops];

          // Sort all stops by their start times.
          const toMinutes = (time?: string): number => {
            if (!time) return Number.MAX_SAFE_INTEGER;

            const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

            if (!match) return Number.MAX_SAFE_INTEGER;

            let hours = Number(match[1]);
            const minutes = Number(match[2]);
            const period = match[3]!.toUpperCase();

            if (period === "AM" && hours === 12) hours = 0;
            if (period === "PM" && hours !== 12) hours += 12;

            return hours * 60 + minutes;
          };

          updatedStops.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

          return {
            ...day,
            stops: updatedStops,
          };
        }),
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
