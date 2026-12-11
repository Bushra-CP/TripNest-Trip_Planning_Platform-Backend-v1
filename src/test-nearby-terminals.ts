import { env } from "@/config/env";

interface GeocodingResponse {
  results: {
    geometry: {
      location: {
        lat: number;
        lng: number;
      };
    };
  }[];
  status: string;
  error_message?: string;
}

interface GooglePlace {
  id: string;
  displayName?: {
    text: string;
  };
  formattedAddress?: string;
  location?: {
    latitude: number;
    longitude: number;
  };
  primaryType?: string;
  types?: string[];
}

interface NearbySearchResponse {
  places?: GooglePlace[];
}

const GEOCODING_URL = "https://maps.googleapis.com/maps/api/geocode/json";

const PLACES_URL = "https://places.googleapis.com/v1/places:searchNearby";

const SEARCH_RADIUS = 50000;

const locations = [
  "Palakkad, Kerala, India",
  "Mumbai, Maharashtra, India",
  "Delhi, India",
  "Kochi, Kerala, India",
];

async function getCoordinates(location: string): Promise<{ latitude: number; longitude: number }> {
  const url = new URL(GEOCODING_URL);

  url.searchParams.set("address", location);
  url.searchParams.set("key", env.GOOGLE_MAPS_API_KEY!);

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Geocoding failed: ${response.status}`);
  }

  const data = (await response.json()) as GeocodingResponse;

  if (data.status !== "OK" || !data.results.length) {
    throw new Error(`Could not find coordinates for ${location}: ${data.status}`);
  }

  const coordinates = data.results[0]!.geometry.location;

  return {
    latitude: coordinates.lat,
    longitude: coordinates.lng,
  };
}

async function searchNearbyTerminals(
  latitude: number,
  longitude: number,
  terminalType: "airport" | "train_station",
): Promise<GooglePlace[]> {
  const isAirport = terminalType === "airport";

  const response = await fetch(PLACES_URL, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY!,
      "X-Goog-FieldMask": [
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.location",
        "places.primaryType",
        "places.types",
      ].join(","),
    },

    body: JSON.stringify({
      includedTypes: [isAirport ? "international_airport" : "train_station"],

      maxResultCount: 20,

      rankPreference: "DISTANCE",

      locationRestriction: {
        circle: {
          center: {
            latitude,
            longitude,
          },

          radius: SEARCH_RADIUS,
        },
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();

    throw new Error(`Nearby search failed (${terminalType}): ${response.status} ${error}`);
  }

  const data = (await response.json()) as NearbySearchResponse;

  return data.places ?? [];
}

function calculateStraightLineDistance(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
): number {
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

async function testLocation(location: string): Promise<void> {
  console.log("\n==============================================");
  console.log(`LOCATION: ${location}`);
  console.log("==============================================");

  try {
    const coordinates = await getCoordinates(location);

    console.log("\nCITY COORDINATES:");
    console.log(coordinates);

    const terminalTypes = [
      {
        label: "AIRPORTS",
        type: "airport" as const,
      },
      {
        label: "RAILWAY STATIONS",
        type: "train_station" as const,
      },
    ];

    for (const terminalType of terminalTypes) {
      console.log(`\n---------- ${terminalType.label} ----------`);

      const places = await searchNearbyTerminals(
        coordinates.latitude,
        coordinates.longitude,
        terminalType.type,
      );

      if (places.length === 0) {
        console.log("No nearby terminals found.");
        continue;
      }

      const results = places.map((place) => {
        const distance = place.location
          ? calculateStraightLineDistance(coordinates, {
              latitude: place.location.latitude,
              longitude: place.location.longitude,
            })
          : null;

        return {
          name: place.displayName?.text ?? "Unknown",
          address: place.formattedAddress ?? "Address unavailable",
          primaryType: place.primaryType ?? "Unknown",
          types: place.types?.join(", ") ?? "Unknown",
          distanceKm: distance !== null ? Number(distance.toFixed(2)) : null,
          placeId: place.id,
        };
      });

      console.table(results);
    }
  } catch (error) {
    console.error(`Failed to test ${location}:`, error);
  }
}

async function main(): Promise<void> {
  if (!env.GOOGLE_MAPS_API_KEY) {
    throw new Error("GOOGLE_MAPS_API_KEY is missing from .env");
  }

  for (const location of locations) {
    await testLocation(location);
  }
}

main().catch(console.error);
