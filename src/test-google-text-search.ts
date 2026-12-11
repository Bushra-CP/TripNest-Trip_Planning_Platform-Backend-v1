import { env } from "@/config/env";

const GEOCODING_URL = "https://maps.googleapis.com/maps/api/geocode/json";

const TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";

const SEARCH_RADIUS = 50000;
const MAX_RESULTS = 20;

const locations = [
  "Palakkad, Kerala, India",
  "Mumbai, Maharashtra, India",
  "Delhi, India",
  "Kochi, Kerala, India",
];

interface Coordinates {
  latitude: number;
  longitude: number;
}

interface GooglePlace {
  id: string;
  displayName?: {
    text: string;
  };
  formattedAddress?: string;
  location?: Coordinates;
  primaryType?: string;
  types?: string[];
}

interface GeocodingResponse {
  status: string;
  results?: Array<{
    geometry: {
      location: {
        lat: number;
        lng: number;
      };
    };
  }>;
  error_message?: string;
}

interface TextSearchResponse {
  places?: GooglePlace[];
  error?: {
    message: string;
    status: string;
  };
}

function calculateDistance(origin: Coordinates, destination: Coordinates): number {
  const earthRadius = 6371;

  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const latitudeDifference = toRadians(destination.latitude - origin.latitude);

  const longitudeDifference = toRadians(destination.longitude - origin.longitude);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(origin.latitude)) *
      Math.cos(toRadians(destination.latitude)) *
      Math.sin(longitudeDifference / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadius * c;
}

async function getCoordinates(address: string): Promise<Coordinates> {
  const params = new URLSearchParams({
    address,
    key: env.GOOGLE_MAPS_API_KEY!,
  });

  const response = await fetch(`${GEOCODING_URL}?${params.toString()}`);

  const data = (await response.json()) as GeocodingResponse;

  if (data.status !== "OK") {
    throw new Error(`Geocoding failed for ${address}: ${data.error_message ?? data.status}`);
  }

  const firstResult = data.results?.[0];

  if (!firstResult) {
    throw new Error(`No coordinates found for ${address}`);
  }

  const location = firstResult.geometry.location;

  return {
    latitude: location.lat,
    longitude: location.lng,
  };
}

async function searchPlaces(
  city: string,
  coordinates: Coordinates,
  searchType: "airport" | "train_station",
): Promise<GooglePlace[]> {
  const isAirport = searchType === "airport";

  const textQuery = isAirport
    ? `Commercial passenger airports near ${city}`
    : `Railway stations near ${city}`;

  const requestBody = {
    textQuery,
    includedType: searchType,
    strictTypeFiltering: true,
    maxResultCount: MAX_RESULTS,
    languageCode: "en",
    regionCode: "IN",
    locationBias: {
      circle: {
        center: coordinates,
        radius: SEARCH_RADIUS,
      },
    },
  };

  const response = await fetch(TEXT_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY!,
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.types",
    },
    body: JSON.stringify(requestBody),
  });

  const data = (await response.json()) as TextSearchResponse;

  if (!response.ok) {
    throw new Error(`Google Text Search failed: ${data.error?.message ?? response.statusText}`);
  }

  return data.places ?? [];
}

async function testLocation(city: string): Promise<void> {
  console.log("\n");
  console.log("==================================================");
  console.log(`LOCATION: ${city}`);
  console.log("==================================================");

  const coordinates = await getCoordinates(city);

  console.log("\nCity coordinates:", coordinates);

  for (const searchType of ["airport", "train_station"] as const) {
    const label = searchType === "airport" ? "AIRPORT RESULTS" : "RAILWAY STATION RESULTS";

    console.log("\n--------------------------------------------------");
    console.log(label);
    console.log("--------------------------------------------------");

    const places = await searchPlaces(city, coordinates, searchType);

    // Keep only results whose primary type matches
    // the requested terminal category.
    const filteredPlaces = places.filter((place) => {
      if (searchType === "airport") {
        return place.primaryType === "airport";
      }

      return place.primaryType === "train_station";
    });

    const results = filteredPlaces.map((place) => {
      const distance = place.location ? calculateDistance(coordinates, place.location) : null;

      return {
        name: place.displayName?.text ?? "Unknown",
        address: place.formattedAddress ?? "Unknown",
        primaryType: place.primaryType ?? "Unknown",
        distanceKm: distance !== null ? Number(distance.toFixed(2)) : "Unavailable",
        placeId: place.id,
      };
    });

    console.log(`Raw results: ${places.length}`);
    console.log(`Filtered results: ${results.length}`);

    if (results.length === 0) {
      console.log("No matching terminals found.");
      continue;
    }

    results.sort((a, b) => {
      if (typeof a.distanceKm !== "number" || typeof b.distanceKm !== "number") {
        return 0;
      }

      return a.distanceKm - b.distanceKm;
    });

    console.table(results);
  }
}

async function main(): Promise<void> {
  if (!env.GOOGLE_MAPS_API_KEY) {
    throw new Error("GOOGLE_MAPS_API_KEY is missing in your .env file.");
  }

  for (const city of locations) {
    try {
      await testLocation(city);
    } catch (error) {
      console.error(`Error testing ${city}:`, error);
    }
  }

  console.log("\nAll Google Text Search tests completed.");
}

main().catch(console.error);
