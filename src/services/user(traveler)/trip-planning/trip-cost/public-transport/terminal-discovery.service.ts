import { GoogleGenAI } from "@google/genai";
import { injectable } from "inversify";
import { ChatGroq } from "@langchain/groq";

import { env } from "@/config/env";

import type {
  ITerminal,
  ITerminalDiscoveryRequest,
  ITerminalDiscoveryResponse,
  TerminalType,
} from "@/dtos/user(traveler)/travel-planning/fuel-cost/terminal.dto";

import type { ITerminalDiscoveryService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/terminal-discovery.service.interface";

// ---------------------------------------------------------
// Gemini configuration
// ---------------------------------------------------------

const ai = new GoogleGenAI({
  apiKey: env.GOOGLE_API_KEY6,
});

// ---------------------------------------------------------
// Gemini response interfaces
// ---------------------------------------------------------

interface GeminiTerminalCandidate {
  name: string;
  city: string;
  state: string;
  type: TerminalType;
  address: string | null;
  operationalStatus: "OPERATIONAL" | "UNKNOWN";
  locationCategory: "SAME_CITY" | "NEARBY_CITY";
  approximateDistanceKm: number | null;
  isMajorPassengerTerminal: boolean;
}

interface GeminiTerminalResponse {
  requestedCity: string;
  terminals: GeminiTerminalCandidate[];
}

// ---------------------------------------------------------
// Google Places interfaces
// ---------------------------------------------------------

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

// ---------------------------------------------------------
// Service
// ---------------------------------------------------------

@injectable()
export class TerminalDiscoveryService implements ITerminalDiscoveryService {
  // =======================================================
  // DISCOVER TERMINALS
  // =======================================================

  async discoverTerminals(request: ITerminalDiscoveryRequest): Promise<ITerminalDiscoveryResponse> {
    // Step 1: Discover departure terminals using Gemini.

    const departureCandidates = await this.discoverCandidatesWithGemini(
      request.source,
      request.modes,
    );

    // console.log("[Terminal Discovery] Departure candidates:", departureCandidates);

    // Step 2: Discover arrival terminals using Gemini.

    const arrivalCandidates = await this.discoverCandidatesWithGemini(
      request.destination,
      request.modes,
    );

    // console.log("[Terminal Discovery] Arrival candidates:", arrivalCandidates);

    // Step 3: Retrieve Google Places details.

    const departureResults = await Promise.all(
      departureCandidates.map((candidate) => this.getGooglePlaceDetails(candidate)),
    );

    const arrivalResults = await Promise.all(
      arrivalCandidates.map((candidate) => this.getGooglePlaceDetails(candidate)),
    );

    // Step 4: Remove unsuccessful results.

    const departureTerminals = departureResults.filter(
      (terminal): terminal is ITerminal => terminal !== null,
    );

    const arrivalTerminals = arrivalResults.filter(
      (terminal): terminal is ITerminal => terminal !== null,
    );

    // Step 5: Remove duplicate terminals.

    const uniqueDepartureTerminals = this.removeDuplicates(departureTerminals);

    const uniqueArrivalTerminals = this.removeDuplicates(arrivalTerminals);

    // Step 6: Prioritize same-city terminals.

    this.sortTerminals(uniqueDepartureTerminals);

    this.sortTerminals(uniqueArrivalTerminals);

    // Step 7: Return source and destination separately.

    return {
      source: {
        city: request.source,
        terminals: uniqueDepartureTerminals,
      },

      destination: {
        city: request.destination,
        terminals: uniqueArrivalTerminals,
      },
    };
  }

  // =======================================================
  // GEMINI REQUEST WITH RETRY
  // =======================================================

  private async generateGeminiContentWithRetry(
    prompt: string,
    maxRetries = 3,
  ): Promise<{ text: string }> {
    let geminiError: unknown;

    // STEP 1: Try Gemini with retries.
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: env.GEMINI_MODEL,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
          },
        });

        const responseText = response.text?.trim();

        if (!responseText) {
          throw new Error("Gemini returned an empty response.");
        }

        console.log("[Terminal Discovery] Gemini succeeded.");

        return { text: responseText };
      } catch (error: any) {
        geminiError = error;

        const status = error?.status;
        const isTemporaryError = [429, 500, 502, 503, 504].includes(status);

        if (isTemporaryError && attempt < maxRetries) {
          const delay = attempt * 3000;

          console.warn(
            `[Terminal Discovery] Gemini returned ${status}. ` +
              `Retrying attempt ${attempt + 1}/${maxRetries} ` +
              `after ${delay / 1000} seconds.`,
          );

          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        console.error("[Terminal Discovery] Gemini failed. Switching to Groq fallback.", error);

        break;
      }
    }

    // STEP 2: Try Groq API 2, then Groq API 3.
    const groqConfigurations = [
      {
        name: "Groq API 2",
        apiKey: env.GROQ_API_KEY4,
      },
      {
        name: "Groq API 3",
        apiKey: env.GROQ_API_KEY5,
      },
    ];

    for (const configuration of groqConfigurations) {
      if (!configuration.apiKey) {
        console.warn(`[Terminal Discovery] ${configuration.name} API key is missing. Skipping.`);
        continue;
      }

      try {
        console.log(`[Terminal Discovery] Trying ${configuration.name}...`);

        const groq = new ChatGroq({
          apiKey: configuration.apiKey,
          model: env.GROQ_MODEL,
          temperature: 0,
          maxRetries: 1,
        });

        // Ask for JSON in the prompt. This avoids modelKwargs, which is not
        // supported by the installed ChatGroqInput type in this project.
        const response = await groq.invoke(prompt);

        let responseText = "";

        if (typeof response.content === "string") {
          responseText = response.content;
        } else if (Array.isArray(response.content)) {
          responseText = response.content
            .map((part) => {
              if (typeof part === "string") {
                return part;
              }

              if (typeof part === "object" && part !== null && "text" in part) {
                return String(part.text);
              }

              return "";
            })
            .join("");
        }

        responseText = responseText.trim();

        if (!responseText) {
          throw new Error(`${configuration.name} returned an empty response.`);
        }

        console.log(`[Terminal Discovery] ${configuration.name} succeeded.`);

        return { text: responseText };
      } catch (error) {
        console.error(`[Terminal Discovery] ${configuration.name} failed:`, error);
      }
    }

    // STEP 3: All providers failed.
    console.error("[Terminal Discovery] Gemini and both Groq APIs failed.");

    throw new Error(
      "Terminal discovery failed. Gemini and Groq fallback providers are unavailable.",
      { cause: geminiError },
    );
  }

  // =======================================================
  // GEMINI TERMINAL DISCOVERY
  // =======================================================

  private async discoverCandidatesWithGemini(
    city: string,
    modes: ("BUS" | "TRAIN" | "FLIGHT")[],
  ): Promise<GeminiTerminalCandidate[]> {
    const terminalTypes = this.getTerminalTypes(modes);

    const candidates: GeminiTerminalCandidate[] = [];

    for (const type of terminalTypes) {
      // console.log(`[Terminal Discovery] Searching ${type} terminals for ${city}`);

      const prompt = this.buildGeminiPrompt(city, type);

      try {
        const response = await this.generateGeminiContentWithRetry(prompt);

        if (!response.text) {
          // console.warn(`[Terminal Discovery] Empty Gemini response for ${city}.`);

          continue;
        }

        let parsed: GeminiTerminalResponse;

        try {
          parsed = JSON.parse(response.text) as GeminiTerminalResponse;
        } catch {
          // console.error(`[Terminal Discovery] Invalid Gemini JSON for ${city}, ${type}.`);

          continue;
        }

        if (!parsed || !Array.isArray(parsed.terminals)) {
          // console.warn(`[Terminal Discovery] Invalid terminal list for ${city}, ${type}.`);

          continue;
        }

        // Validate the structure of Gemini candidates.

        const validCandidates = parsed.terminals.filter((candidate) =>
          this.isValidCandidate(candidate, type),
        );

        candidates.push(...validCandidates);
      } catch (error) {
        console.error(`[Terminal Discovery] Gemini discovery failed for ${city}, ${type}:`, error);

        throw error;
      }
    }

    return candidates;
  }

  // =======================================================
  // GET TERMINAL TYPES FROM TRANSPORT MODES
  // =======================================================

  private getTerminalTypes(modes: ("BUS" | "TRAIN" | "FLIGHT")[]): TerminalType[] {
    const types: TerminalType[] = [];

    if (modes.includes("FLIGHT")) {
      types.push("AIRPORT");
    }

    if (modes.includes("TRAIN")) {
      types.push("RAILWAY_STATION");
    }

    if (modes.includes("BUS")) {
      types.push("BUS_STATION");
    }

    return types;
  }

  // =======================================================
  // GEMINI PROMPT
  // =======================================================

  private buildGeminiPrompt(city: string, type: TerminalType): string {
    const terminalDescription: Record<TerminalType, string> = {
      AIRPORT: "commercial passenger airports",

      RAILWAY_STATION: "major passenger railway stations",

      BUS_STATION: "major passenger bus terminals and bus stations",
    };

    return `
Find major passenger ${terminalDescription[type]}
serving ${city}, India.

Requirements:

1. Include terminals located within the requested city first.
2. Include relevant terminals in nearby cities after that.
3. Include only genuine passenger terminals.
4. For airports, include commercial passenger airports.
5. For railway stations, prioritize stations serving passenger trains.
6. For bus stations, include major passenger bus terminals.
7. Do not include cargo-only, private, closed or upcoming terminals.
8. Do not invent terminal names, addresses or distances.
9. Use null when information is unavailable.
10. Do not mark upcoming terminals as operational.
11. Return a maximum of 10 relevant terminals.
12. For airports, return the airport itself rather than separate terminal buildings.
13. Return valid JSON only, without markdown code fences or explanations.

Return valid JSON only:

{
  "requestedCity": "${city}",
  "terminals": [
    {
      "name": "Terminal name",
      "city": "City",
      "state": "State",
      "type": "${type}",
      "address": null,
      "operationalStatus": "OPERATIONAL",
      "locationCategory": "SAME_CITY",
      "approximateDistanceKm": null,
      "isMajorPassengerTerminal": true
    }
  ]
}

Return no explanations or markdown.
`;
  }

  // =======================================================
  // VALIDATE GEMINI CANDIDATE STRUCTURE
  // =======================================================

  private isValidCandidate(
    candidate: GeminiTerminalCandidate,
    expectedType: TerminalType,
  ): boolean {
    if (!candidate || typeof candidate !== "object") {
      return false;
    }

    if (typeof candidate.name !== "string" || !candidate.name.trim()) {
      return false;
    }

    if (typeof candidate.city !== "string" || !candidate.city.trim()) {
      return false;
    }

    if (typeof candidate.state !== "string" || !candidate.state.trim()) {
      return false;
    }

    if (candidate.type !== expectedType) {
      return false;
    }

    if (
      candidate.locationCategory !== "SAME_CITY" &&
      candidate.locationCategory !== "NEARBY_CITY"
    ) {
      return false;
    }

    if (
      candidate.operationalStatus !== "OPERATIONAL" &&
      candidate.operationalStatus !== "UNKNOWN"
    ) {
      return false;
    }

    if (
      candidate.approximateDistanceKm !== null &&
      (typeof candidate.approximateDistanceKm !== "number" || candidate.approximateDistanceKm < 0)
    ) {
      return false;
    }

    return typeof candidate.isMajorPassengerTerminal === "boolean";
  }

  // =======================================================
  // GOOGLE PLACES LOOKUP
  // =======================================================

  private async getGooglePlaceDetails(
    candidate: GeminiTerminalCandidate,
  ): Promise<ITerminal | null> {
    const query = `${candidate.name}, ${candidate.city}, ${candidate.state}, India`;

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

        console.error(`[Terminal Discovery] Google Places error for ${candidate.name}:`, error);

        return null;
      }

      const data = (await response.json()) as GooglePlacesResponse;

      console.log(
        `[Terminal Discovery] Google Places results for ${candidate.name}:`,
        data.places?.map((place) => ({
          id: place.id,
          name: place.displayName?.text,
          primaryType: place.primaryType,
          types: place.types,
        })),
      );

      if (!data.places?.length) {
        console.warn(`[Terminal Discovery] No Google Places results for ${candidate.name}.`);

        return null;
      }

      // Find the best matching Google Place.

      const matchingPlace = this.findMatchingGooglePlace(data.places, candidate);

      if (!matchingPlace) {
        console.warn(`[Terminal Discovery] No matching Google Place found for ${candidate.name}.`);

        return null;
      }

      // Coordinates are necessary for displaying the terminal on a map.

      if (
        !matchingPlace.id ||
        !matchingPlace.location ||
        typeof matchingPlace.location.latitude !== "number" ||
        typeof matchingPlace.location.longitude !== "number"
      ) {
        console.warn(`[Terminal Discovery] Missing location details for ${candidate.name}.`);

        return null;
      }

      return {
        googlePlaceId: matchingPlace.id,

        name: matchingPlace.displayName!.text,

        city: candidate.city,

        state: candidate.state,

        type: candidate.type,

        address: matchingPlace.formattedAddress ?? null,

        location: {
          latitude: matchingPlace.location.latitude,

          longitude: matchingPlace.location.longitude,
        },

        googleMapsUri: matchingPlace.googleMapsUri ?? null,

        locationCategory: candidate.locationCategory,

        approximateDistanceKm: candidate.approximateDistanceKm,

        isMajorPassengerTerminal: candidate.isMajorPassengerTerminal,

        operationalStatus: candidate.operationalStatus,
      };
    } catch (error) {
      console.error(
        `[Terminal Discovery] Google Places lookup failed for ${candidate.name}:`,
        error,
      );

      return null;
    }
  }

  // =======================================================
  // FIND MATCHING GOOGLE PLACE
  // =======================================================

  private findMatchingGooglePlace(
    places: GooglePlace[],
    candidate: GeminiTerminalCandidate,
  ): GooglePlace | null {
    const matchingPlaces = places.filter((place) => {
      if (!place.displayName?.text) {
        return false;
      }

      return this.isMatchingTerminalName(candidate.name, place.displayName.text);
    });

    if (matchingPlaces.length === 0) {
      return null;
    }

    // Prefer a Google Place whose type matches the expected terminal type.
    // Type mismatch alone will not reject a matching place.

    const preferredPlace = matchingPlaces.find((place) =>
      this.isPreferredTerminalType(place, candidate.type),
    );

    return preferredPlace ?? matchingPlaces[0] ?? null;
  }

  // =======================================================
  // TERMINAL TYPE PREFERENCE
  // =======================================================

  private isPreferredTerminalType(place: GooglePlace, type: TerminalType): boolean {
    const placeTypes = [place.primaryType, ...(place.types ?? [])];

    if (type === "AIRPORT") {
      return placeTypes.some((placeType) =>
        ["airport", "international_airport", "domestic_airport"].includes(placeType ?? ""),
      );
    }

    if (type === "RAILWAY_STATION") {
      return placeTypes.includes("train_station");
    }

    if (type === "BUS_STATION") {
      return placeTypes.includes("bus_station");
    }

    return false;
  }

  // =======================================================
  // TERMINAL NAME MATCHING
  // =======================================================

  private isMatchingTerminalName(candidateName: string, googleName: string): boolean {
    const normalize = (name: string): string => {
      return name
        .toLowerCase()
        .replace(/\b(jn|jct)\b/g, "junction")
        .replace(/\bterminal\s*[12]\b/g, "")
        .replace(/\brailway station\b/g, "")
        .replace(/\brailway\b/g, "")
        .replace(/\bbus stand\b/g, "bus station")
        .replace(/\bstation\b/g, "")
        .replace(/[^a-z0-9]/g, "");
    };

    const normalizedCandidate = normalize(candidateName);
    const normalizedGoogle = normalize(googleName);

    return (
      normalizedCandidate === normalizedGoogle || normalizedGoogle.startsWith(normalizedCandidate)
    );
  }

  // =======================================================
  // REMOVE DUPLICATE TERMINALS
  // =======================================================

  private removeDuplicates(terminals: ITerminal[]): ITerminal[] {
    const uniqueTerminals = new Map<string, ITerminal>();

    for (const terminal of terminals) {
      if (!uniqueTerminals.has(terminal.googlePlaceId)) {
        uniqueTerminals.set(terminal.googlePlaceId, terminal);
      }
    }

    return Array.from(uniqueTerminals.values());
  }

  // =======================================================
  // SORT TERMINALS
  // =======================================================

  private sortTerminals(terminals: ITerminal[]): void {
    terminals.sort((a, b) => {
      // Same-city terminals first.

      const categoryDifference =
        (a.locationCategory === "SAME_CITY" ? 0 : 1) - (b.locationCategory === "SAME_CITY" ? 0 : 1);

      if (categoryDifference !== 0) {
        return categoryDifference;
      }

      // Prioritize nearer terminals.

      const distanceA = a.approximateDistanceKm ?? Infinity;

      const distanceB = b.approximateDistanceKm ?? Infinity;

      return distanceA - distanceB;
    });
  }
}
