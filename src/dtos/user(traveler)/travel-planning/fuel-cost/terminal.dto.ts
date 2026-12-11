export type TerminalType = "AIRPORT" | "RAILWAY_STATION" | "BUS_STATION";

export type TerminalOperationalStatus = "OPERATIONAL" | "UNKNOWN";

export interface ITerminal {
  googlePlaceId: string;
  name: string;

  city: string;
  state: string;

  type: TerminalType;

  address: string | null;

  location: {
    latitude: number;
    longitude: number;
  };

  googleMapsUri: string | null;

  locationCategory: "SAME_CITY" | "NEARBY_CITY";

  approximateDistanceKm: number | null;

  isMajorPassengerTerminal: boolean;

  operationalStatus: TerminalOperationalStatus;
}

export interface ITerminalDiscoveryRequest {
  source: string;
  destination: string;
  modes: ("BUS" | "TRAIN" | "FLIGHT")[];
}

export interface ITerminalDiscoveryResponse {
  source: {
    city: string;
    terminals: ITerminal[];
  };

  destination: {
    city: string;
    terminals: ITerminal[];
  };
}
