import { IPublicTransportResponse } from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";
import { TransportationMode } from "@/langGraph/trip-graph.state";

export interface PublicTransportSearchRequest {
  // Original planned route
  plannedFrom: string | null;
  plannedTo: string | null;

  // Selected terminal route
  source: string;
  destination: string;

  travelDate: string | null;
}

export interface IPublicTransportService {
  getPublicTransportOptions(
    tripId: string,
    requestedModes?: TransportationMode[],
    searchRequest?: PublicTransportSearchRequest,
  ): Promise<IPublicTransportResponse>;
}
