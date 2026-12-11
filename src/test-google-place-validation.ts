import { env } from "./config/env";

interface Terminal {
  name: string;
  city: string;
  state: string;
  type: "AIRPORT" | "RAILWAY_STATION";
}

const terminals: Terminal[] = [
  // Airports
  {
    name: "Coimbatore International Airport",
    city: "Coimbatore",
    state: "Tamil Nadu",
    type: "AIRPORT",
  },
  {
    name: "Calicut International Airport",
    city: "Kozhikode",
    state: "Kerala",
    type: "AIRPORT",
  },
  {
    name: "Cochin International Airport",
    city: "Kochi",
    state: "Kerala",
    type: "AIRPORT",
  },

  // Railway stations
  {
    name: "Palakkad Junction",
    city: "Palakkad",
    state: "Kerala",
    type: "RAILWAY_STATION",
  },
  {
    name: "Palakkad Town",
    city: "Palakkad",
    state: "Kerala",
    type: "RAILWAY_STATION",
  },
  {
    name: "Palakkad Manapadam",
    city: "Palakkad",
    state: "Kerala",
    type: "RAILWAY_STATION",
  },
  {
    name: "Shoranur Junction",
    city: "Shoranur",
    state: "Kerala",
    type: "RAILWAY_STATION",
  },
  {
    name: "Ottapalam",
    city: "Ottapalam",
    state: "Kerala",
    type: "RAILWAY_STATION",
  },
  {
    name: "Podanur Junction",
    city: "Coimbatore",
    state: "Tamil Nadu",
    type: "RAILWAY_STATION",
  },
  {
    name: "Coimbatore Junction",
    city: "Coimbatore",
    state: "Tamil Nadu",
    type: "RAILWAY_STATION",
  },
  {
    name: "Pollachi Junction",
    city: "Pollachi",
    state: "Tamil Nadu",
    type: "RAILWAY_STATION",
  },
];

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
  googleMapsUri?: string;
}

interface GooglePlacesResponse {
  places?: GooglePlace[];
}

async function validateTerminal(terminal: Terminal) {
  const query =
    terminal.type === "AIRPORT"
      ? `${terminal.name}, ${terminal.city}, ${terminal.state}, India`
      : `${terminal.name} railway station, ${terminal.city}, ${terminal.state}, India`;

  console.log("\n==================================");
  console.log(`Searching: ${query}`);
  console.log("==================================");

  try {
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": [
          "places.id",
          "places.displayName",
          "places.formattedAddress",
          "places.location",
          "places.primaryType",
          "places.types",
          "places.googleMapsUri",
        ].join(","),
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 5,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(error);
    }

    const data = (await response.json()) as GooglePlacesResponse;

    if (!data.places || data.places.length === 0) {
      console.log("No matching place found.");
      return;
    }

    const results = data.places.map((place) => {
      const isAirport =
        terminal.type === "AIRPORT" &&
        ["airport", "international_airport"].includes(place.primaryType ?? "");

      const isRailwayStation =
        terminal.type === "RAILWAY_STATION" &&
        (place.primaryType === "train_station" || place.types?.includes("train_station") === true);

      return {
        requestedName: terminal.name,
        requestedType: terminal.type,

        googlePlaceId: place.id,
        googleName: place.displayName?.text,
        address: place.formattedAddress,

        coordinates: place.location
          ? {
              latitude: place.location.latitude,
              longitude: place.location.longitude,
            }
          : null,

        primaryType: place.primaryType,
        types: place.types,

        validationStatus: isAirport || isRailwayStation ? "VALID_MATCH" : "REQUIRES_REVIEW",

        googleMapsUri: place.googleMapsUri,
      };
    });

    console.log("\nGOOGLE PLACES RESULTS:");
    console.log(JSON.stringify(results, null, 2));
  } catch (error) {
    console.error(`Failed to validate ${terminal.name}:`, error);
  }
}

async function main() {
  for (const terminal of terminals) {
    await validateTerminal(terminal);
  }
}

main();
