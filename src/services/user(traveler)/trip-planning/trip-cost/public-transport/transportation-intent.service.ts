import { env } from "@/config/env";
import { GoogleGenAI } from "@google/genai";
import { injectable } from "inversify";
import { z } from "zod";

export type TransportationMode = "BUS" | "TRAIN" | "FLIGHT";

export type TransportationIntent = "SEARCH" | "NORMAL";

export interface TransportationIntentResult {
  intent: TransportationIntent;
  modes: TransportationMode[];
}

export interface TransportationLocationResult {
  source: string | null;
  destination: string | null;
  travelDate: string | null;
}

@injectable()
export class TransportationIntentService {
  private readonly _ai: GoogleGenAI;
  private readonly _model: string;

  constructor() {
    this._ai = new GoogleGenAI({
      apiKey: env.GOOGLE_API_KEY2,
    });

    this._model = env.GEMINI_MODEL;
  }

  async detectIntent(userMessage: string): Promise<TransportationIntentResult> {
    const prompt = `
You are an intent classification system for TripNest,
an AI travel planning application.

Determine whether the user explicitly wants to SEARCH
for available public transportation options.

Possible intents:

1. SEARCH
The user explicitly wants to see, find, check, or explore
available public transportation options.

Examples:
- Show me available trains to Delhi.
- Find flights from Kochi to Bangalore.
- I want to check bus options.
- Show me both trains and flights.
- What public transportation is available to Munnar?
- Can I see the available transportation options?

2. NORMAL
The user is providing travel requirements, answering a planning
question, or discussing transportation without explicitly
requesting available options.

Examples:
- We will travel by train.
- I prefer travelling by flight.
- We are planning to go by bus.
- I want to travel from Kochi to Delhi.
- How many days should I plan?
- My trip is for five days.

TRANSPORTATION MODES:

- BUS
- TRAIN
- FLIGHT

IMPORTANT RULES:

- Identify every transportation mode explicitly requested.
- A request for trains and flights must return both modes.
- If the user asks for public transportation generally,
  return BUS, TRAIN and FLIGHT.
- If the user does not specify a mode but clearly asks to
  explore available transportation, return all three modes.
- Do not classify a travel preference as SEARCH.
- Do not classify a simple mention of a transportation mode as SEARCH.
- Do not infer SEARCH merely because the conversation is about travel.
- If the intent is NORMAL, return an empty modes array.
- Return valid JSON only.

Required JSON format:

{
  "intent": "SEARCH" | "NORMAL",
  "modes": ["BUS", "TRAIN", "FLIGHT"]
}

User message:
${JSON.stringify(userMessage)}
`;

    try {
      const response = await this._ai.models.generateContent({
        model: this._model,
        contents: prompt,
        config: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      });

      const responseText = response.text?.trim();

      if (!responseText) {
        return this.getNormalResult();
      }

      const parsed: unknown = JSON.parse(responseText);

      const schema = z.object({
        intent: z.enum(["SEARCH", "NORMAL"]),
        modes: z.array(z.enum(["BUS", "TRAIN", "FLIGHT"])),
      });

      const validated = schema.safeParse(parsed);

      if (!validated.success) {
        return this.getNormalResult();
      }

      if (validated.data.intent === "NORMAL") {
        return this.getNormalResult();
      }

      const modes = [...new Set(validated.data.modes)];

      if (modes.length === 0) {
        return this.getNormalResult();
      }

      return {
        intent: "SEARCH",
        modes,
      };
    } catch (error) {
      console.error("[Transportation Intent] Failed to detect intent:", error);

      return this.getNormalResult();
    }
  }

  async extractLocations(
    userMessage: string,
    pendingSearch?: {
      source: string | null;
      destination: string | null;
    },
  ): Promise<TransportationLocationResult> {
    const pendingContext = pendingSearch
      ? `
PREVIOUS TRANSPORTATION SEARCH:

Source: ${pendingSearch.source ?? "Missing"}
Destination: ${pendingSearch.destination ?? "Missing"}

The user is answering a previous question about missing
transportation locations.

Interpret the user's latest message in this context.

IMPORTANT:
- If the source is missing, a newly mentioned location
  should be treated as the source.
- If the destination is missing, a newly mentioned location
  should be treated as the destination.
- Preserve the location that was already available.
- Do not replace an already available location unless
  the user explicitly corrects or changes it.
- If the user mentions a travel date, extract it.
- If the user does not mention a date, return null.
`
      : `
This is a new transportation search.

Extract only locations and travel dates explicitly
mentioned in the user's message.
`;

    const prompt = `
You are a transportation location extraction system
for TripNest, an AI travel planning application.

Extract the following information:

1. source: Departure city or location.
2. destination: Arrival city or location.
3. travelDate: Travel date, if explicitly mentioned.

${pendingContext}

IMPORTANT RULES:

- Extract locations based on the user's latest message
  and the provided conversation context.
- Do not use previously stored trip requirements.
- Do not guess missing locations.
- Do not invent a travel date.
- If a location is not provided or cannot be identified,
  return null.
- Do not interpret phrases like "my trip" as a location.
- Return valid JSON only.

Required JSON format:

{
  "source": string | null,
  "destination": string | null,
  "travelDate": string | null
}

User message:
${JSON.stringify(userMessage)}
`;

    try {
      const response = await this._ai.models.generateContent({
        model: this._model,
        contents: prompt,
        config: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      });

      const responseText = response.text?.trim();

      if (!responseText) {
        throw new Error("Empty location extraction response.");
      }

      const parsed: unknown = JSON.parse(responseText);

      const schema = z.object({
        source: z.string().nullable(),
        destination: z.string().nullable(),
        travelDate: z.string().nullable(),
      });

      const validated = schema.safeParse(parsed);

      if (!validated.success) {
        console.error("[Transportation Intent] Invalid extraction response:", validated.error);

        throw new Error("Invalid transportation location response.");
      }

      return validated.data;
    } catch (error) {
      console.error("[Transportation Intent] Failed to extract locations:", error);

      throw error;
    }
  }

  private getEmptyLocationResult(): TransportationLocationResult {
    return {
      source: null,
      destination: null,
      travelDate: null,
    };
  }

  private getNormalResult(): TransportationIntentResult {
    return {
      intent: "NORMAL",
      modes: [],
    };
  }
}
