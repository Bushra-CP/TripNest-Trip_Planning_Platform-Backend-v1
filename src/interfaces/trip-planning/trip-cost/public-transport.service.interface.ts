import { IPublicTransportResponse } from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";
import { TransportationMode } from "@/langGraph/trip-graph.state";

export interface IPublicTransportService {
  getPublicTransportOptions(
    tripId: string,
    requestedModes?: TransportationMode[],
  ): Promise<IPublicTransportResponse>;
}
