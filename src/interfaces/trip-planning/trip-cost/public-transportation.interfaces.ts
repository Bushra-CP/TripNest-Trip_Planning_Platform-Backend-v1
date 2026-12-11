export type LocationSource = "USER_MESSAGE" | "TRIP_REQUIREMENTS" | null;

export interface TransportationSearchState {
  source: string | null;
  destination: string | null;
  travelDate: string | null;

  sourceOrigin: LocationSource;
  destinationOrigin: LocationSource;
  travelDateOrigin: LocationSource;

  status: "NOT_STARTED" | "READY" | "NEEDS_INPUT";
}
