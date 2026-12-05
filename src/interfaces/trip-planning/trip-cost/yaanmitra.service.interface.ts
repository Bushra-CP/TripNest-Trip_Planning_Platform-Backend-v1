export interface IYaanmitraStation {
  code: string;
  name: string;
}

export interface IYaanmitraPlace {
  id: string;
  name: string;
  state: string;
  hasAirport: boolean;
  airport: unknown | null;
  hasStation: boolean;
  stations: IYaanmitraStation[];
}

export interface IYaanmitraPlacesResponse {
  query: string;
  places: IYaanmitraPlace[];
}

export interface IYaanmitraSearchParams {
  from: string;
  to: string;
  date?: string | undefined;
  passengers: number;
}

export interface IYaanmitraRoutePlace {
  id: string;
  name: string;
  state: string;
}

export interface IYaanmitraSource {
  name: string;
  url: string;
}

export interface IYaanmitraBookingLink {
  label: string;
  url: string;
}

export interface IYaanmitraClass {
  name: string;
  price: number;
}

export interface IYaanmitraOption {
  mode: string;
  title: string;
  operator: string | null;
  subtitle: string | null;
  depart: string;
  arrive: string;
  flexibleTime: boolean;
  durationMin: number;
  stops: number;
  price: number | null;
  pricePer: "person" | "vehicle";
  fare: "listed" | "estimated";
  priceNote: string | null;
  classes: IYaanmitraClass[];
  source: IYaanmitraSource;
  readAt: string;
  bookingLinks: IYaanmitraBookingLink[];
}

export interface IYaanmitraMode {
  mode: string;
  count: number;
  shown: number;
  priceFrom: number | null;
  pricePer: "person" | "vehicle";
  cheapest: IYaanmitraOption | null;
  fastest: IYaanmitraOption | null;
  sources: IYaanmitraSource[];
  options: IYaanmitraOption[];
}

export interface IYaanmitraLinks {
  plan: string;
  page: string;
}

export interface IYaanmitraResponse {
  from: IYaanmitraRoutePlace;
  to: IYaanmitraRoutePlace;
  date: string;
  passengers: number;
  roadKm: number;
  airKm: number;
  data: string;
  readAt: string;
  cheapest: IYaanmitraOption | null;
  fastest: IYaanmitraOption | null;
  modes: IYaanmitraMode[];
  notes: string[];
  links: IYaanmitraLinks;
  attribution: string;
}

export interface IYaanmitraService {
  searchPlaces(query: string): Promise<IYaanmitraPlace[]>;

  searchRoutes(params: IYaanmitraSearchParams): Promise<IYaanmitraResponse>;
}
