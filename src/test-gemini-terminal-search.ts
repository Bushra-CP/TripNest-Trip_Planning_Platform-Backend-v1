import { GoogleGenAI } from "@google/genai";
import { env } from "./config/env";

const ai = new GoogleGenAI({
  apiKey: env.GOOGLE_API_KEY5,
});

interface Terminal {
  name: string;
  city: string;
  state: string;
  type: "AIRPORT" | "RAILWAY_STATION";
  address: string;
  operationalStatus: string;
  locationCategory: "SAME_CITY" | "NEARBY_CITY";
  approximateDistanceKm: number | null;
  isMajorPassengerTerminal: boolean;
  sourceUrl: string | null;
}

async function searchTerminals(
  city: string,
  state: string,
  searchType: "AIRPORT" | "RAILWAY_STATION",
): Promise<void> {
  console.log("\n==================================");
  console.log(`CITY: ${city}, ${state}`);
  console.log(`SEARCH TYPE: ${searchType}`);
  console.log("==================================");

  const prompt = `
Find major passenger ${searchType === "AIRPORT" ? "airports" : "railway stations"}
serving ${city}, ${state}, India.

Requirements:
1. Include terminals located within the requested city first.
2. Include relevant terminals in nearby cities after that.
3. Include only genuine passenger terminals.
4. For airports, include operational commercial passenger airports.
5. For railway stations, prioritize stations used for long-distance passenger trains.
6. Do not include cargo-only airports, helipads, private airstrips,
   closed stations, or non-operational passenger terminals.
7. Do not invent terminal names, addresses, distances, or source URLs.
8. If information is unavailable, use null.
9. Do not include upcoming airports as operational terminals.
10. Return a maximum of 10 relevant terminals.

Return the result in this JSON structure:

{
  "requestedCity": "${city}",
  "searchType": "${searchType}",
  "terminals": [
    {
      "name": "Terminal name",
      "city": "City",
      "state": "State",
      "type": "${searchType}",
      "address": "Full address or null",
      "operationalStatus": "OPERATIONAL or UNKNOWN",
      "locationCategory": "SAME_CITY or NEARBY_CITY",
      "approximateDistanceKm": 0,
      "isMajorPassengerTerminal": true,
      "sourceUrl": "Source URL or null"
    }
  ]
}

Return valid JSON only. Do not include markdown or explanations.
`;

  try {
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;

    if (!responseText) {
      console.log("Empty response from Gemini.");
      return;
    }

    const parsedResponse = JSON.parse(responseText) as {
      requestedCity: string;
      searchType: string;
      terminals: Terminal[];
    };

    console.log("\nSTRUCTURED RESPONSE:");
    console.log(JSON.stringify(parsedResponse, null, 2));

    console.log("\nTERMINALS SUMMARY:");

    for (const terminal of parsedResponse.terminals) {
      console.log({
        name: terminal.name,
        city: terminal.city,
        type: terminal.type,
        category: terminal.locationCategory,
        distanceKm: terminal.approximateDistanceKm,
        status: terminal.operationalStatus,
      });
    }
  } catch (error) {
    console.error("Terminal search failed:", error);
  }
}

async function main() {
  await searchTerminals("Palakkad", "Kerala", "AIRPORT");

  await searchTerminals("Palakkad", "Kerala", "RAILWAY_STATION");
}

main();
