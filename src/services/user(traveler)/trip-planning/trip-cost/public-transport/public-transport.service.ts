import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";

import { ITripRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip.repository.interface";
import { ITripRequirementsRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip-requirements.repository.interface";

import { AppError } from "@/shared/errors/app.error";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

import { IPublicTransportService } from "@/interfaces/trip-planning/trip-cost/public-transport.service.interface";

import {
  IPublicTransportResponse,
  IPublicTransportSegment,
  IPublicTransportOption,
} from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";

import { IYaanmitraService } from "@/interfaces/trip-planning/trip-cost/yaanmitra.service.interface";
import { TransportationMode } from "./transportation-intent.service";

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
  ): Promise<IPublicTransportResponse> {
    // Check whether the trip exists.
    const trip = await this._tripRepository.findById(tripId);

    if (!trip) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_NOT_FOUND);
    }

    // Retrieve the saved trip requirements.
    const requirements = await this._tripRequirementsRepository.findByTripId(tripId);

    if (!requirements || !requirements.source || !requirements.destinations.length) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.TRIP_REQUIREMENTS_NOT_FOUND);
    }

    // Step 1: Prepare individual journey segments.
    const destinations = requirements.destinations;

    const segments = destinations.map((destination, index) => {
      const from = index === 0 ? requirements.source : destinations[index - 1]?.name;

      if (!from) {
        throw new AppError(STATUS_CODES.BAD_REQUEST, ErrorMessages.TRIP_REQUIREMENTS_NOT_FOUND);
      }

      return {
        from,
        to: destination.name,
      };
    });

    // Step 2: Determine which transport modes should be fetched.
    let selectedModes: string[];

    if (requestedModes !== undefined) {
      // Use the modes explicitly requested by the user.
      selectedModes = requestedModes.map((mode) => mode.toLowerCase());
    } else {
      // Preserve the existing behaviour using saved trip requirements.
      const savedMode = requirements.travelMode?.trim().toLowerCase();

      selectedModes = savedMode ? [savedMode] : [];
    }

    // Step 3: Resolve place IDs and fetch route options.
    const resolvedSegments = await Promise.all(
      segments.map(async (segment, index): Promise<IPublicTransportSegment> => {
        const [fromId, toId] = await Promise.all([
          this.resolvePlaceId(segment.from),
          this.resolvePlaceId(segment.to),
        ]);

        // If either place cannot be resolved, return an unavailable segment.
        if (!fromId || !toId) {
          return {
            from: segment.from,
            to: segment.to,
            travelDate: null,
            status: "UNAVAILABLE",
            options: [],
          };
        }

        // Always request fares for one passenger.
        const routeResponse = await this._yaanmitraService.searchRoutes({
          from: fromId,
          to: toId,
          date: index === 0 && requirements.startDate ? requirements.startDate : undefined,
          passengers: 1,
        });

        // Step 4: Keep only the requested transport modes.
        const publicTransportModes = routeResponse.modes.filter((mode) =>
          selectedModes.includes(mode.mode.trim().toLowerCase()),
        );

        // Step 5: Convert the retrieved options into our application DTO format.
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

              // Do not multiply by the extracted traveller count.
              price: option.price,

              // Preserve the single-passenger fare when available.
              pricePerTicket: isPerPerson ? option.price : null,

              // The API request is made for one passenger.
              passengerCount: isPerPerson ? 1 : null,

              // Preserve the original pricing basis from Yaanmitra.
              pricePer: option.pricePer,

              priceStatus: option.fare.toUpperCase() as "LISTED" | "ESTIMATED",

              priceNote: option.priceNote,

              source: option.source?.url ?? null,

              bookingLinks: option.bookingLinks.map((link) => link.url),
            };
          }),
        );

        // Step 6: Prepare the final segment.
        return {
          from: segment.from,
          to: segment.to,
          travelDate: routeResponse.date,
          status: options.length > 0 ? "AVAILABLE" : "UNAVAILABLE",
          options,
        };
      }),
    );

    return {
      tripId,
      segments: resolvedSegments,
    };
  }

  private async resolvePlaceId(placeName: string): Promise<string | null> {
    const places = await this._yaanmitraService.searchPlaces(placeName);

    // Find an exact name match.
    const matchingPlaces = places.filter(
      (place) => place.name.trim().toLowerCase() === placeName.trim().toLowerCase(),
    );

    // Avoid selecting an arbitrary result when the location is ambiguous.
    if (matchingPlaces.length !== 1) {
      return null;
    }

    return matchingPlaces[0]?.id ?? null;
  }
}
