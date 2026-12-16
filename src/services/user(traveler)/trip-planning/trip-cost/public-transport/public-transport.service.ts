import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";

import { ITripRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip.repository.interface";
import { ITripRequirementsRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-requirements.repository.interface";

import { AppError } from "@/shared/errors/app.error";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

import {
  IPublicTransportService,
  PublicTransportSearchRequest,
} from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/public-transport.service.interface";

import {
  IPublicTransportResponse,
  IPublicTransportSegment,
  IPublicTransportOption,
} from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";

import { IYaanmitraService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/yaanmitra.service.interface";

import { TransportationMode } from "./transportation-intent.service";

interface TransportationSegment {
  // Original planned route
  plannedFrom: string | null;
  plannedTo: string | null;

  // Actual route used for transportation search
  from: string;
  to: string;
}

@injectable()
export class PublicTransportService implements IPublicTransportService {
  constructor(
    @inject(TYPES.TripRepository)
    private readonly _tripRepository: ITripRepository,

    @inject(TYPES.TripRequirementsRepository)
    private readonly _tripRequirementsRepository: ITripRequirementsRepository,

    @inject(TYPES.YaanmitraService)
    private readonly _yaanmitraService: IYaanmitraService,
  ) {}

  async getPublicTransportOptions(
    tripId: string,
    requestedModes?: TransportationMode[],
    searchRequest?: PublicTransportSearchRequest,
  ): Promise<IPublicTransportResponse> {
    // ============================================================
    // STEP 1: VALIDATE TRIP
    // ============================================================

    const trip = await this._tripRepository.findById(tripId);

    if (!trip) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_NOT_FOUND);
    }

    // Retrieve saved trip requirements.
    // Independent transportation searches do not require saved requirements.
    const requirements = await this._tripRequirementsRepository.findByTripId(tripId);

    if (!requirements && !searchRequest) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_REQUIREMENTS_NOT_FOUND);
    }

    // ============================================================
    // STEP 2: PREPARE JOURNEY SEGMENTS
    // ============================================================

    let segments: TransportationSegment[];

    if (searchRequest) {
      // Independent transportation search.
      //
      // plannedFrom and plannedTo represent the original trip route.
      // from and to represent the selected terminal cities.

      segments = [
        {
          plannedFrom: searchRequest.plannedFrom,
          plannedTo: searchRequest.plannedTo,

          from: searchRequest.source,
          to: searchRequest.destination,
        },
      ];
    } else {
      // Preserve existing saved-trip behavior.

      if (!requirements?.source || !requirements.destinations.length) {
        throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_REQUIREMENTS_NOT_FOUND);
      }

      const destinations = requirements.destinations;

      segments = destinations.map((destination, index) => {
        const from = index === 0 ? requirements.source : destinations[index - 1]?.name;

        if (!from) {
          throw new AppError(STATUS_CODES.BAD_REQUEST, ErrorMessages.TRIP_REQUIREMENTS_NOT_FOUND);
        }

        return {
          plannedFrom: from,
          plannedTo: destination.name,

          from,
          to: destination.name,
        };
      });
    }

    // ============================================================
    // STEP 3: DETERMINE TRANSPORT MODES
    // ============================================================

    let selectedModes: string[];

    if (requestedModes !== undefined) {
      selectedModes = requestedModes.map((mode) => mode.toLowerCase());
    } else {
      const savedMode = requirements?.travelMode?.trim().toLowerCase();

      selectedModes = savedMode ? [savedMode] : [];
    }

    // ============================================================
    // STEP 4: RESOLVE PLACE IDS AND FETCH ROUTES
    // ============================================================

    console.log("[Public Transport] Starting transportation search");

    console.log("[Public Transport] Segments:", segments);

    console.log("[Public Transport] Requested modes:", selectedModes);

    console.log("[Public Transport] Search request:", searchRequest);

    const resolvedSegments = await Promise.all(
      segments.map(async (segment, index): Promise<IPublicTransportSegment> => {
        try {
          console.log(`[Public Transport] Processing segment ${index + 1}:`, segment);

          // ----------------------------------------------------
          // RESOLVE DEPARTURE AND ARRIVAL PLACE IDS
          // ----------------------------------------------------

          console.log("[Public Transport] Resolving place IDs...");

          const [fromId, toId] = await Promise.all([
            this.resolvePlaceId(segment.from),
            this.resolvePlaceId(segment.to),
          ]);

          console.log("[Public Transport] Resolved place IDs:", {
            from: segment.from,
            fromId,
            to: segment.to,
            toId,
          });

          // ----------------------------------------------------
          // HANDLE PLACE ID RESOLUTION FAILURE
          // ----------------------------------------------------

          if (!fromId || !toId) {
            console.log("[Public Transport] Place ID resolution failed.");

            return {
              plannedFrom: segment.plannedFrom,
              plannedTo: segment.plannedTo,

              from: segment.from,
              to: segment.to,

              travelDate: searchRequest
                ? searchRequest.travelDate
                : index === 0
                  ? (requirements?.startDate ?? null)
                  : null,

              status: "UNAVAILABLE",
              options: [],
            };
          }

          // ----------------------------------------------------
          // DETERMINE TRAVEL DATE
          // ----------------------------------------------------

          const travelDate = searchRequest
            ? (searchRequest.travelDate ?? undefined)
            : index === 0 && requirements?.startDate
              ? requirements.startDate
              : undefined;

          console.log("[Public Transport] Calling Yaanmitra searchRoutes:", {
            fromId,
            toId,
            travelDate,
            passengers: 1,
          });

          // ----------------------------------------------------
          // FETCH ROUTE OPTIONS FROM YAANMITRA
          // ----------------------------------------------------

          const routeResponse = await this._yaanmitraService.searchRoutes({
            from: fromId,
            to: toId,
            date: travelDate,
            passengers: 1,
          });

          console.log("[Public Transport] Yaanmitra route response:", routeResponse);

          console.log(
            "[Public Transport] Detailed Yaanmitra modes:",
            JSON.stringify(routeResponse.modes, null, 2),
          );

          // ----------------------------------------------------
          // FILTER REQUESTED TRANSPORT MODES
          // ----------------------------------------------------

          const publicTransportModes = routeResponse.modes.filter((mode) =>
            selectedModes.includes(mode.mode.trim().toLowerCase()),
          );

          console.log("[Public Transport] Filtered transportation modes:", {
            requestedModes: selectedModes,
            availableModes: routeResponse.modes.map((mode) => mode.mode),
            matchedModes: publicTransportModes.map((mode) => mode.mode),
          });

          // ----------------------------------------------------
          // MAP TRANSPORT OPTIONS
          // ----------------------------------------------------

          const options: IPublicTransportOption[] = publicTransportModes.flatMap((mode) =>
            mode.options.map((option) => {
              const isPerPerson = option.pricePer === "person";

              return {
                mode: option.mode.toUpperCase() as IPublicTransportOption["mode"],

                title: option.title,

                operator: option.operator,

                departure: option.depart,

                arrival: option.arrive,

                duration: option.durationMin,

                price: option.price,

                pricePerTicket: isPerPerson ? option.price : null,

                passengerCount: isPerPerson ? 1 : null,

                pricePer: option.pricePer,

                priceStatus: option.fare.toUpperCase() as "LISTED" | "ESTIMATED",

                priceNote: option.priceNote,

                classes: (option.classes ?? []).map((item) => ({
                  name: item.name,
                  price: item.price,
                })),

                source: option.source?.url ?? null,

                bookingLinks: option.bookingLinks.map((link) => link.url),
              };
            }),
          );

          console.log("[Public Transport] Final options count:", options.length);

          // ----------------------------------------------------
          // RETURN SEGMENT
          // ----------------------------------------------------

          return {
            // Original planned route
            plannedFrom: segment.plannedFrom,
            plannedTo: segment.plannedTo,

            // Actual selected terminal route
            from: segment.from,
            to: segment.to,

            travelDate: travelDate ?? null,

            status: options.length > 0 ? "AVAILABLE" : "UNAVAILABLE",

            options,
          };
        } catch (error) {
          console.error(`[Public Transport] Error processing segment ${index + 1}:`, error);

          throw error;
        }
      }),
    );

    // ============================================================
    // STEP 5: RETURN TRANSPORTATION RESPONSE
    // ============================================================

    console.log("[Public Transport] Transportation search completed:", resolvedSegments);

    return {
      tripId,
      segments: resolvedSegments,
    };
  }

  // ==============================================================
  // RESOLVE YAANMITRA PLACE ID
  // ==============================================================

  private async resolvePlaceId(placeName: string): Promise<string | null> {
    console.log(`[Public Transport] Searching Yaanmitra place: ${placeName}`);

    const places = await this._yaanmitraService.searchPlaces(placeName);

    console.log(`[Public Transport] Places returned for ${placeName}:`, places);

    const matchingPlaces = places.filter(
      (place) => place.name.trim().toLowerCase() === placeName.trim().toLowerCase(),
    );

    console.log(`[Public Transport] Exact matches for ${placeName}:`, matchingPlaces);

    if (matchingPlaces.length !== 1) {
      console.log(
        `[Public Transport] Expected exactly one match for ${placeName}, found ${matchingPlaces.length}`,
      );

      return null;
    }

    return matchingPlaces[0]?.id ?? null;
  }
}
