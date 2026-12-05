import { IPublicTransportResponse } from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";

export interface IPublicTransportService {
  getPublicTransportOptions(tripId: string): Promise<IPublicTransportResponse>;
}
