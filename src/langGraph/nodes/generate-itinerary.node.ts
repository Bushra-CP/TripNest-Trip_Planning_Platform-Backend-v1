import { ItineraryTemplateRetrievalService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-template-retrieval.service";

import type { TripGraphState } from "../trip-graph.state";

import { ItineraryGenerationService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-generation.service";

import type { GeneratedItinerary } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-generation.service";

import { ItineraryScheduleService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-schedule.service";

import type { ITripExpenseService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";

import type { ILogger } from "@/shared/logger/ILogger";
import { IItineraryDay } from "@/interfaces/IModel/trip-planning/itinerary.model.interfaces";

type JourneyType = "OUTBOUND" | "INTERMEDIATE" | "RETURN" | "UNCLASSIFIED";

type JourneyDayRole = "DEPARTURE" | "ARRIVAL" | "IN_TRANSIT";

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
      // --------------------------------------------------
      // STEP 1: CHECK GENERATION CONDITIONS
      // --------------------------------------------------

      console.log("STEP 1: CHECKING GENERATION CONDITIONS");

      logger.info("GENERATION STATE", {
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
        logger.info("GENERATION CANCELLED: Confirmation conditions not satisfied");

        return {
          itineraryGeneratedNow: false,
          response: "Please confirm your itinerary request before proceeding.",
        };
      }

      // --------------------------------------------------
      // STEP 1.1: RETRIEVE SAVED PUBLIC TRANSPORT EXPENSES
      // --------------------------------------------------

      logger.info("STEP 1.1: RETRIEVING PUBLIC TRANSPORT EXPENSES");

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

      // --------------------------------------------------
      // STEP 1.2: HELPER FUNCTIONS
      // --------------------------------------------------

      const getString = (value: unknown): string | undefined => {
        if (typeof value !== "string" || value.trim().length === 0) {
          return undefined;
        }

        return value.trim();
      };

      // Extract YYYY-MM-DD without timezone conversion.

      const getCalendarDate = (value: string | null | undefined): Date | null => {
        if (!value) {
          return null;
        }

        const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);

        if (!match) {
          return null;
        }

        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);

        const date = new Date(Date.UTC(year, month - 1, day));

        if (
          date.getUTCFullYear() !== year ||
          date.getUTCMonth() !== month - 1 ||
          date.getUTCDate() !== day
        ) {
          return null;
        }

        return date;
      };

      // Parse date-only values without timezone shifting.

      const parseTravelDate = (value: string | null | undefined): Date | null => {
        if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return null;
        }

        return getCalendarDate(value);
      };

      // Parse full date or datetime values.

      const parseJourneyDate = (value: string | null | undefined): Date | null => {
        if (!value || !/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(value)) {
          return null;
        }

        return getCalendarDate(value);
      };

      // --------------------------------------------------
      // STEP 1.3: UNDERSTAND THE ORIGINAL TRIP ROUTE
      // --------------------------------------------------

      const tripRoute = [
        state.tripRequirements.source,
        ...state.tripRequirements.destinations.map((destination) => destination.name),
      ];

      const normalizePlace = (place: string | null | undefined): string => {
        const normalized = place?.trim().toLowerCase() ?? "";

        const aliases: Record<string, string> = {
          bangalore: "bangalore",
          bengaluru: "bangalore",
        };

        return aliases[normalized] ?? normalized;
      };

      // Identify the journey type using the original route.

      const identifyJourneyType = (
        plannedFrom: string | undefined,
        plannedTo: string | undefined,
      ): JourneyType => {
        const fromIndex = tripRoute.findIndex(
          (place) => normalizePlace(place) === normalizePlace(plannedFrom),
        );

        const toIndex = tripRoute.findIndex(
          (place) => normalizePlace(place) === normalizePlace(plannedTo),
        );

        if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
          return "UNCLASSIFIED";
        }

        // Starting from the original trip source.

        if (fromIndex === 0 && toIndex > 0) {
          return "OUTBOUND";
        }

        // Travelling forward between destinations.

        if (fromIndex > 0 && toIndex > fromIndex) {
          return "INTERMEDIATE";
        }

        // Travelling backwards along the planned route.

        if (fromIndex > toIndex) {
          return "RETURN";
        }

        return "UNCLASSIFIED";
      };

      logger.info("OVERALL TRIP ROUTE", {
        source: state.tripRequirements.source,
        destinations: state.tripRequirements.destinations,
        route: tripRoute,
      });

      // --------------------------------------------------
      // STEP 1.4: EXTRACT SAVED TRANSPORTATION DETAILS
      // --------------------------------------------------

      const selectedTransportJourneys = publicTransportExpenses.map((expense) => {
        const details = expense.details;

        const plannedFrom = getString(details.plannedFrom);

        const plannedTo = getString(details.plannedTo);

        return {
          title: expense.title,
          status: expense.status,

          // Original planned route.

          plannedFrom,
          plannedTo,

          journeyType: identifyJourneyType(plannedFrom, plannedTo),

          // Actual booked route.

          mode: getString(details.mode) ?? "",
          from: getString(details.from) ?? "",
          to: getString(details.to) ?? "",

          // Journey dates and times.

          travelDate: getString(details.travelDate),
          departure: getString(details.departure),
          arrival: getString(details.arrival),

          duration:
            typeof details.duration === "number"
              ? String(details.duration)
              : getString(details.duration),
        };
      });

      logger.info("CLASSIFIED TRANSPORTATION JOURNEYS", {
        journeys: selectedTransportJourneys.map((journey) => ({
          plannedFrom: journey.plannedFrom,
          plannedTo: journey.plannedTo,
          actualFrom: journey.from,
          actualTo: journey.to,
          journeyType: journey.journeyType,
        })),
      });

      // --------------------------------------------------
      // STEP 1.5: CALCULATE EFFECTIVE TRIP DURATION
      // --------------------------------------------------

      const requestedTotalDays =
        state.generationReason === "DURATION_CHANGE" && state.pendingDurationChange?.newTotalDays
          ? state.pendingDurationChange.newTotalDays
          : state.tripRequirements.totalDays;

      // Find the earliest saved journey date.

      const journeyStartDates = selectedTransportJourneys
        .map((journey) => getCalendarDate(journey.travelDate) ?? getCalendarDate(journey.departure))
        .filter((date): date is Date => date !== null)
        .sort((a, b) => a.getTime() - b.getTime());

      // Find all return journeys.

      const returnJourneys = selectedTransportJourneys.filter(
        (journey) => journey.journeyType === "RETURN",
      );

      // Find the latest return journey date.

      const returnJourneyDates = returnJourneys
        .map(
          (journey) =>
            getCalendarDate(journey.arrival) ??
            getCalendarDate(journey.departure) ??
            getCalendarDate(journey.travelDate),
        )
        .filter((date): date is Date => date !== null)
        .sort((a, b) => b.getTime() - a.getTime());

      const bookedReturnDate = returnJourneyDates[0] ?? null;

      // Use the explicitly provided start date whenever available.

      let effectiveStartDate =
        getCalendarDate(state.tripRequirements.startDate) ?? journeyStartDates[0] ?? null;

      // If only the return journey is booked and no start date is provided,
      // calculate the start date backwards using the requested duration.

      if (
        !state.tripRequirements.startDate &&
        bookedReturnDate &&
        typeof requestedTotalDays === "number" &&
        Number.isFinite(requestedTotalDays) &&
        requestedTotalDays > 0 &&
        selectedTransportJourneys.length > 0 &&
        selectedTransportJourneys.every((journey) => journey.journeyType === "RETURN")
      ) {
        effectiveStartDate = new Date(bookedReturnDate);

        effectiveStartDate.setUTCDate(effectiveStartDate.getUTCDate() - (requestedTotalDays - 1));
      }

      // Use the latest return arrival date.

      const returnArrivalDates = returnJourneys
        .map((journey) => getCalendarDate(journey.arrival))
        .filter((date): date is Date => date !== null)
        .sort((a, b) => b.getTime() - a.getTime());

      const actualReturnDate = returnArrivalDates[0] ?? null;

      // Calculate the effective duration.

      let effectiveTotalDays = requestedTotalDays;

      if (
        effectiveStartDate &&
        actualReturnDate &&
        typeof requestedTotalDays === "number" &&
        Number.isFinite(requestedTotalDays) &&
        requestedTotalDays > 0
      ) {
        const difference = actualReturnDate.getTime() - effectiveStartDate.getTime();

        if (difference >= 0) {
          effectiveTotalDays = Math.floor(difference / (1000 * 60 * 60 * 24)) + 1;
        }
      }

      logger.info("TRIP DURATION CALCULATION", {
        requestedTotalDays,
        effectiveTotalDays,

        effectiveStartDate: effectiveStartDate?.toISOString().slice(0, 10) ?? null,

        actualReturnDate: actualReturnDate?.toISOString().slice(0, 10) ?? null,

        durationAdjusted: requestedTotalDays !== effectiveTotalDays,
      });

      // Prepare the explanation for the user.

      let durationAdjustmentMessage = "";

      if (
        typeof requestedTotalDays === "number" &&
        typeof effectiveTotalDays === "number" &&
        effectiveTotalDays !== requestedTotalDays &&
        actualReturnDate
      ) {
        const actualReturnDateText = actualReturnDate.toISOString().slice(0, 10);

        if (effectiveTotalDays > requestedTotalDays) {
          durationAdjustmentMessage =
            `Your requested trip duration was ${requestedTotalDays} days, ` +
            `but your saved return booking arrives on ${actualReturnDateText}. ` +
            `I've extended your itinerary to ${effectiveTotalDays} days ` +
            `to include your complete journey.`;
        } else {
          durationAdjustmentMessage =
            `You requested a ${requestedTotalDays}-day trip, ` +
            `but your saved return booking arrives on ${actualReturnDateText}. ` +
            `I've adjusted your itinerary to ${effectiveTotalDays} days ` +
            `to match your booked travel dates.`;
        }
      }

      // Preserve original trip requirements.

      const trip = {
        ...state.tripRequirements,
        totalDays: effectiveTotalDays,
      };

      logger.info("TRIP REQUIREMENTS", {
        requestedTotalDays,
        effectiveTotalDays,
        trip,
      });

      // --------------------------------------------------
      // STEP 2: CONSTRUCT RAG SEARCH QUERY
      // --------------------------------------------------

      console.log("\nSTEP 2: CONSTRUCTING ITINERARY SEARCH QUERY");

      const query = [
        trip.source ? `Starting location: ${trip.source}.` : null,

        trip.destinations.length > 0
          ? `Destinations: ${trip.destinations.map((destination) => destination.name).join(", ")}.`
          : null,

        trip.totalDays !== null && trip.totalDays !== undefined
          ? `Total duration: ${trip.totalDays} days.`
          : null,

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
        return {
          itineraryGeneratedNow: false,
          response:
            "I couldn't find enough trip details to search for a suitable itinerary. Please provide your trip requirements.",
        };
      }

      logger.info("ITINERARY SEARCH QUERY", {
        query,
      });

      // --------------------------------------------------
      // STEP 3: RETRIEVE ITINERARY TEMPLATES
      // --------------------------------------------------

      let templates: Awaited<
        ReturnType<typeof itineraryTemplateRetrievalService.retrieveTemplates>
      > = [];

      const shouldRetrieveTemplates = state.generationReason === "NORMAL";

      if (shouldRetrieveTemplates) {
        logger.info("STARTING TEMPLATE RETRIEVAL");

        const retrievalStartTime = Date.now();

        templates = await itineraryTemplateRetrievalService.retrieveTemplates(query, 5);

        logger.info("TEMPLATE RETRIEVAL COMPLETED", {
          count: templates.length,
          durationMs: Date.now() - retrievalStartTime,
        });
      } else {
        logger.info("SKIPPING TEMPLATE RETRIEVAL", {
          generationReason: state.generationReason,
        });
      }

      // --------------------------------------------------
      // STEP 4: VALIDATE RETRIEVED TEMPLATES
      // --------------------------------------------------

      logger.info("STARTING TEMPLATE VALIDATION");

      const validationResults = templates.map((template, index) => {
        logger.info(`VALIDATING TEMPLATE ${index + 1}`, {
          title: template.title,
        });

        const validation = itineraryGenerationService.validateItinerary(
          template.days,
          trip,
          template,
        );

        logger.info(`TEMPLATE ${index + 1} VALIDATION RESULT`, {
          validation,
        });

        return {
          template,
          validation,
        };
      });

      const suitableTemplate = validationResults.find(
        (result) => result.validation.isValid,
      )?.template;

      // --------------------------------------------------
      // STEP 5: REUSE TEMPLATE OR GENERATE NEW ITINERARY
      // --------------------------------------------------

      let generatedItinerary: GeneratedItinerary;

      let reusedExistingTemplate = false;

      if (suitableTemplate && selectedTransportJourneys.length === 0) {
        logger.info("REUSING VALIDATED TEMPLATE", {
          title: suitableTemplate.title,
        });

        generatedItinerary = {
          title: suitableTemplate.title,
          days: suitableTemplate.days,
        };

        reusedExistingTemplate = true;
      } else {
        logger.info("GENERATING NEW ITINERARY WITH AI");

        const generationStartTime = Date.now();

        try {
          generatedItinerary = await itineraryGenerationService.generateItinerary(
            trip,
            suitableTemplate ? [suitableTemplate] : [],
            selectedTransportJourneys,
          );

          logger.info("FRESH ITINERARY GENERATED SUCCESSFULLY", {
            durationMs: Date.now() - generationStartTime,
          });
        } catch (error) {
          logger.error("FRESH ITINERARY GENERATION FAILED", {
            error,
          });

          throw error;
        }
      }

      // --------------------------------------------------
      // STEP 5.1: VERIFY GENERATED ITINERARY DURATION
      // --------------------------------------------------

      logger.info("GENERATED ITINERARY DURATION CHECK", {
        requestedTotalDays,
        effectiveTotalDays,
        actualGeneratedDays: generatedItinerary.days.length,

        dayNumbers: generatedItinerary.days.map((day) => day.dayNumber),
      });

      if (
        typeof effectiveTotalDays === "number" &&
        generatedItinerary.days.length !== effectiveTotalDays
      ) {
        throw new Error(
          `Expected ${effectiveTotalDays} itinerary days, ` +
            `but generated ${generatedItinerary.days.length}.`,
        );
      }

      // --------------------------------------------------
      // STEP 6: DETERMINE ITINERARY START DATE
      // --------------------------------------------------

      const itineraryStartDate = effectiveStartDate;

      // Convert a date into an itinerary day number.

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

      // --------------------------------------------------
      // STEP 6.1: MAP TRANSPORT JOURNEYS TO ITINERARY DAYS
      // --------------------------------------------------

      const transportJourneysWithDay = selectedTransportJourneys.map((journey) => {
        const departureDate =
          parseTravelDate(journey.travelDate) ?? parseJourneyDate(journey.departure);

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
            logger.warn("INVALID TRANSPORT JOURNEY DATE ORDER", {
              from: journey.from,
              to: journey.to,
              departureDayNumber,
              arrivalDayNumber,
            });

            affectedDayNumbers.push(departureDayNumber);
          }
        } else if (departureDayNumber !== null) {
          affectedDayNumbers.push(departureDayNumber);
        } else if (arrivalDayNumber !== null) {
          affectedDayNumbers.push(arrivalDayNumber);
        }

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

      // --------------------------------------------------
      // STEP 6.2: LOG DAY MAPPING SUMMARY
      // --------------------------------------------------

      logger.info("ITINERARY DAY MAPPING SUMMARY", {
        itineraryStartDate: itineraryStartDate?.toISOString().slice(0, 10) ?? null,

        effectiveTotalDays,

        days: Array.from(
          {
            length: typeof effectiveTotalDays === "number" ? effectiveTotalDays : 0,
          },
          (_, index) => {
            const dayNumber = index + 1;

            const journeys = transportJourneysWithDay
              .filter((journey) => journey.affectedDayNumbers.includes(dayNumber))
              .map((journey) => ({
                from: journey.from,
                to: journey.to,
                journeyType: journey.journeyType,
                departureDay: journey.departureDayNumber,
                arrivalDay: journey.arrivalDayNumber,
              }));

            return {
              dayNumber,
              journeys,
            };
          },
        ),
      });

      // --------------------------------------------------
      // STEP 7: SCHEDULE EACH ITINERARY DAY
      // --------------------------------------------------

      logger.info("STARTING ITINERARY SCHEDULING");

      const scheduledDays: GeneratedItinerary["days"] = [];

      for (const day of generatedItinerary.days) {
        logger.info(`SCHEDULING DAY ${day.dayNumber}`);

        // Find saved transportation journeys affecting this day.

        const publicTransportJourneys = transportJourneysWithDay
          .filter((journey) => journey.affectedDayNumbers.includes(day.dayNumber))
          .map((journey) => {
            let dayRole: JourneyDayRole;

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
              journeyType: journey.journeyType,
              dayRole,

              ...(journey.departure
                ? {
                    departure: journey.departure,
                  }
                : {}),

              ...(journey.arrival
                ? {
                    arrival: journey.arrival,
                  }
                : {}),

              ...(journey.duration
                ? {
                    duration: journey.duration,
                  }
                : {}),
            };
          });

        logger.info(`PUBLIC TRANSPORT JOURNEYS FOR DAY ${day.dayNumber}`, {
          journeys: publicTransportJourneys,
        });

        // Check whether destination sightseeing should be skipped.

        const shouldSkipDestinationActivities = publicTransportJourneys.some(
          (journey) =>
            (journey.journeyType === "OUTBOUND" && journey.dayRole === "DEPARTURE") ||
            (journey.journeyType === "RETURN" && journey.dayRole === "ARRIVAL"),
        );

        // Prepare the day for scheduling.

        const dayForScheduling: IItineraryDay = {
          ...day,
          stops: shouldSkipDestinationActivities
            ? []
            : day.stops.filter((stop) => {
                const activityType = stop.activityType?.trim().toLowerCase() ?? "";

                return activityType !== "travel" && activityType !== "transportation";
              }),
        };

        // Calculate the actual calendar date of this day.

        let travelDate: string | undefined;

        if (itineraryStartDate) {
          const dayDate = new Date(itineraryStartDate);

          dayDate.setUTCDate(dayDate.getUTCDate() + day.dayNumber - 1);

          travelDate = dayDate.toISOString().slice(0, 10);
        }

        // Analyze travel times and operating hours.

        const analysis = await itineraryScheduleService.analyzeDayWithTravel(
          dayForScheduling,
          trip.travelMode!,
          travelDate,
        );

        // Reschedule the day's activities.

        const scheduledDay = await itineraryGenerationService.rescheduleDay({
          day: dayForScheduling,
          destination: day.destination,
          travelDate,
          mustVisitPlaces: trip.mustVisitPlaces,
          excludedPlaces: trip.excludedPlaces,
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

          // Recalculate both route travel times and operating hours whenever
          // a closed attraction is replaced with a new candidate.

          refreshAnalysis: async (updatedDay) => {
            const refreshedAnalysis = await itineraryScheduleService.analyzeDayWithTravel(
              updatedDay,
              trip.travelMode!,
              travelDate,
            );

            return {
              travelLegs: refreshedAnalysis.travelLegs.map((leg) => ({
                from: leg.from,
                to: leg.to,
                durationMinutes: leg.durationMinutes,
                status: leg.status,
              })),
              operatingHours: refreshedAnalysis.operatingHoursAnalysis.map((hours) => ({
                stopName: hours.stopName,
                status: hours.status,
                operatingHoursStatus: hours.operatingHoursStatus,
                openingTime: hours.openingTime,
                closingTime: hours.closingTime,
                lastEntryTime: hours.lastEntryTime,
                operatingPeriods: hours.operatingPeriods,
                issues: hours.issues,
              })),
            };
          },
        });

        scheduledDays.push(scheduledDay);

        logger.info(`DAY ${day.dayNumber} SCHEDULED SUCCESSFULLY`);
      }

      // Replace original days with scheduled days.

      generatedItinerary = {
        ...generatedItinerary,
        days: scheduledDays,
      };

      // --------------------------------------------------
      // STEP 8: FORMAT SAVED TRANSPORTATION TIMES
      // --------------------------------------------------

      const formatJourneyTime = (dateTime?: string): string | undefined => {
        if (!dateTime) {
          return undefined;
        }

        const match = dateTime.match(/T(\d{2}):(\d{2})/);

        if (!match) {
          return undefined;
        }

        let hours = Number(match[1]);

        const minutes = Number(match[2]);

        if (hours > 23 || minutes > 59) {
          return undefined;
        }

        const period = hours >= 12 ? "PM" : "AM";

        hours = hours % 12 || 12;

        return (
          `${String(hours).padStart(2, "0")}:` + `${String(minutes).padStart(2, "0")} ` + period
        );
      };

      // --------------------------------------------------
      // STEP 8.1: INSERT SAVED TRANSPORTATION STOPS
      // --------------------------------------------------

      generatedItinerary = {
        ...generatedItinerary,

        days: generatedItinerary.days.map((day) => {
          const journeys = transportJourneysWithDay.filter((journey) =>
            journey.affectedDayNumbers.includes(day.dayNumber),
          );

          // No saved transportation booking affects this day.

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

            if (!containsTripEndpoints) {
              return day;
            }

            // Remove generated intercity transport stops.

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

          // Create stops based on saved journeys.

          const journeyStops = journeys.flatMap((journey) => {
            const stops: typeof existingStops = [];

            const isDepartureDay = journey.departureDayNumber === day.dayNumber;

            const isArrivalDay = journey.arrivalDayNumber === day.dayNumber;

            // Departure stop.

            if (isDepartureDay && journey.from && journey.to) {
              const departureTime = formatJourneyTime(journey.departure);

              stops.push({
                name: `${journey.mode} departure: ` + `${journey.from} to ${journey.to}`,

                description:
                  `Board the ${journey.mode} transportation ` +
                  `at ${journey.from} for the journey to ` +
                  `${journey.to}. This is based on your saved booking.`,

                activityType: "travel",

                location: journey.from,

                ...(departureTime
                  ? {
                      startTime: departureTime,
                    }
                  : {}),
              });
            }

            // Arrival stop.

            if (isArrivalDay && journey.from && journey.to) {
              const arrivalTime = formatJourneyTime(journey.arrival);

              stops.push({
                name: `${journey.mode} arrival: ` + `${journey.from} to ${journey.to}`,

                description:
                  `Arrive at ${journey.to} from ` +
                  `${journey.from} according to your saved booking.`,

                activityType: "travel",

                location: journey.to,

                ...(arrivalTime
                  ? {
                      startTime: arrivalTime,
                    }
                  : {}),
              });
            }

            return stops;
          });

          const updatedStops = [...existingStops, ...journeyStops];

          // Sort stops by their start times.

          const toMinutes = (time?: string): number => {
            if (!time) {
              return Number.MAX_SAFE_INTEGER;
            }

            const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

            if (!match) {
              return Number.MAX_SAFE_INTEGER;
            }

            let hours = Number(match[1]);

            const minutes = Number(match[2]);

            const period = match[3]!.toUpperCase();

            if (period === "AM" && hours === 12) {
              hours = 0;
            }

            if (period === "PM" && hours !== 12) {
              hours += 12;
            }

            return hours * 60 + minutes;
          };

          updatedStops.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

          // Get the actual sightseeing activities for this day.
          const sightseeingStops = updatedStops.filter((stop) => {
            const activityType = stop.activityType?.trim().toLowerCase() ?? "";

            return activityType !== "travel" && activityType !== "transportation";
          });

          // Get the first departure and last arrival affecting this day.
          const departureJourney = journeys.find(
            (journey) => journey.departureDayNumber === day.dayNumber,
          );

          const arrivalJourney = [...journeys]
            .reverse()
            .find((journey) => journey.arrivalDayNumber === day.dayNumber);

          let updatedTitle = day.title;
          let updatedDescription = day.description;

          const activityNames = sightseeingStops.map((stop) => stop.name);

          const activitySummary =
            activityNames.length > 0 ? `You can also explore ${activityNames.join(", ")}.` : "";

          // Handle departure days.
          if (departureJourney) {
            const { from, to, journeyType, departure, arrival } = departureJourney;

            if (journeyType === "OUTBOUND") {
              const isOvernightJourney =
                departure && arrival && departure.slice(0, 10) !== arrival.slice(0, 10);

              updatedTitle = isOvernightJourney
                ? `Overnight Journey to ${to}`
                : `Departure for ${to}`;

              updatedDescription =
                `Depart from ${from} on your scheduled journey to ${to}. ` +
                (isOvernightJourney
                  ? "Spend the night travelling and arrive at your destination the following day."
                  : "Your journey is based on your saved transportation booking.");
            } else if (journeyType === "RETURN") {
              updatedTitle = "Final Sightseeing and Return Journey";

              updatedDescription =
                (activitySummary ? `${activitySummary} ` : "") +
                `Complete your sightseeing and depart from ${from} for your return journey to ${to} according to your saved booking.`;
            } else {
              updatedTitle = `Journey from ${from} to ${to}`;

              updatedDescription =
                (activitySummary ? `${activitySummary} ` : "") +
                `Depart from ${from} and travel to ${to} according to your saved booking.`;
            }
          }

          // Handle arrival days.
          if (arrivalJourney) {
            const { from, to, journeyType, arrival } = arrivalJourney;

            if (journeyType === "RETURN") {
              updatedTitle = `Arrival in ${to}`;

              updatedDescription =
                `Arrive in ${to} from ${from}` +
                (arrival ? ` at ${formatJourneyTime(arrival)}` : "") +
                " according to your saved transportation booking. Your trip comes to an end.";
            } else {
              updatedTitle =
                activityNames.length > 0 ? `Arrival in ${to} and Sightseeing` : `Arrival in ${to}`;

              updatedDescription =
                `Arrive in ${to} from ${from}` +
                (arrival ? ` at ${formatJourneyTime(arrival)}` : "") +
                " according to your saved transportation booking. " +
                (activitySummary || "Take some time to settle in and rest after your journey.");
            }
          }

          return {
            ...day,
            title: updatedTitle,
            description: updatedDescription,
            stops: updatedStops,
          };
        }),
      };

      // --------------------------------------------------
      // STEP 9: FINAL ITINERARY
      // --------------------------------------------------

      logger.info("ALL ITINERARY DAYS SCHEDULED SUCCESSFULLY");

      logger.info("FINAL GENERATED ITINERARY", {
        itinerary: generatedItinerary,
      });

      // --------------------------------------------------
      // STEP 10: UPDATE GRAPH STATE
      // --------------------------------------------------

      logger.info("ITINERARY GENERATION COMPLETED SUCCESSFULLY");

      logger.info("FINAL TEMPLATE REUSE STATUS", {
        reusedExistingTemplate,
      });

      console.log("\n========== GENERATE ITINERARY NODE FINISHED ==========\n");

      return {
        generatedItinerary,
        itineraryGeneratedNow: true,
        reusedExistingTemplate,

        response: durationAdjustmentMessage
          ? `${durationAdjustmentMessage}\n\n` + "Your itinerary has been generated successfully."
          : "Your itinerary has been generated successfully.",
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

      throw error;
    }
  };
};
