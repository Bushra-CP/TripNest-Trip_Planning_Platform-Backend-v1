export type LocationSource = "USER_MESSAGE" | "TRIP_REQUIREMENTS" | null;

export interface TransportationSearchState {
  // Original planned route
  plannedFrom: string | null;
  plannedTo: string | null;

  // Route used for transportation search
  source: string | null;
  destination: string | null;

  travelDate: string | null;

  sourceOrigin: LocationSource;
  destinationOrigin: LocationSource;
  travelDateOrigin: LocationSource;

  status: "NOT_STARTED" | "READY" | "NEEDS_INPUT";
}
