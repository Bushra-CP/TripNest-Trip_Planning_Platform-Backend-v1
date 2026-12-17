import { env } from "@/config/env";
import { TYPES } from "@/di/types";
import { GoogleGenAI } from "@google/genai";
import { inject, injectable } from "inversify";
import { z } from "zod";
import { ILogger } from "../../../../../shared/logger/ILogger";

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

interface PendingTransportationSearch {
  source: string | null;
  destination: string | null;
}

@injectable()
export class TransportationIntentService {
  private readonly _ai: GoogleGenAI;
  private readonly _ai2: GoogleGenAI;
  private readonly _model: string;

  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY = 1000;

  constructor(
    @inject(TYPES.Logger)
    private readonly logger: ILogger,
  ) {
    this._ai = new GoogleGenAI({
      apiKey: env.GOOGLE_API_KEY6,
    });

    this._ai2 = new GoogleGenAI({
      apiKey: env.GOOGLE_API_KEY7,
    });

    this._model = env.GEMINI_MODEL;
  }

  // ============================================
  // GEMINI RETRY HANDLER
  // ============================================

  private async generateWithRetry(ai: GoogleGenAI, prompt: string): Promise<string> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      try {
        console.log(
          `[Transportation Intent] Gemini request attempt ${attempt}/${this.MAX_RETRIES}`,
        );

        const response = await ai.models.generateContent({
          model: this._model,
          contents: prompt,
          config: {
            temperature: 0,
            responseMimeType: "application/json",
          },
        });

        const responseText = response.text?.trim();

        if (!responseText) {
          throw new Error("Empty Gemini response.");
        }

        return responseText;
      } catch (error) {
        lastError = error;

        console.error(
          `[Transportation Intent] Gemini request failed on attempt ${attempt}:`,
          error,
        );

        if (attempt === this.MAX_RETRIES || !this.isRetryableError(error)) {
          break;
        }

        const delay = this.RETRY_DELAY * Math.pow(2, attempt - 1);

        console.log(`[Transportation Intent] Retrying Gemini request in ${delay}ms...`);

        await this.delay(delay);
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Gemini request failed.");
  }

  private isRetryableError(error: unknown): boolean {
    if (!error || typeof error !== "object") {
      return false;
    }

    const apiError = error as {
      status?: number;
      message?: string;
    };

    const status = apiError.status;

    // Temporary server or rate-limit errors.
    if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
      return true;
    }

    return false;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // ============================================
  // TRANSPORTATION INTENT DETECTION
  // ============================================

  async detectIntent(userMessage: string): Promise<TransportationIntentResult> {
    const prompt = `
You are an intent classification system for TripNest,
an AI travel planning application.

Determine whether the user explicitly wants to SEARCH
for available public transportation options.

POSSIBLE INTENTS:

1. SEARCH

The user wants to search for, book, reserve, or find
public transportation for a journey.

Examples:
- Show me available trains to Delhi.
- Find flights from Kochi to Bangalore.
- I want to book a train from Mumbai to Palakkad.
- I want to book a return journey from Mumbai to Palakkad.
- I want to travel back to Kochi on 24th December.
- Book a return flight from Mumbai to Kochi.
- Find a bus from Palakkad to Bangalore.
- I want to know the transportation options for this trip.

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

- Identify only transportation modes explicitly mentioned
  in the current user message.

- If the user explicitly requests trains and flights,
  return both TRAIN and FLIGHT.

- If the user asks for transportation options generally
  without specifying a mode, return an empty modes array.

- Never automatically return all three transportation modes.

- Do not assume a transportation mode from previous messages,
  previous journeys, or trip requirements.

- Treat explicit booking and reservation requests as SEARCH.

- Treat return journey booking requests as SEARCH.

- Do not classify a simple travel preference as SEARCH.

- Do not classify a simple mention of a transportation mode as SEARCH.

- If the intent is NORMAL, return an empty modes array.

- Return valid JSON only.

REQUIRED JSON FORMAT:

{
  "intent": "SEARCH",
  "modes": []
}

The modes array must contain only explicitly requested modes.

USER MESSAGE:
${JSON.stringify(userMessage)}
`;

    try {
      const responseText = await this.generateWithRetry(this._ai, prompt);

      const parsed: unknown = JSON.parse(responseText);

      this.logger.info("[Transportation Intent] Gemini raw response", {
        userMessage,
        response: parsed,
      });

      const schema = z.object({
        intent: z.enum(["SEARCH", "NORMAL"]),
        modes: z.array(z.enum(["BUS", "TRAIN", "FLIGHT"])),
      });

      const validated = schema.safeParse(parsed);

      if (!validated.success) {
        this.logger.warn("[Transportation Intent] Invalid Gemini response. Using fallback.", {
          error: validated.error,
          userMessage,
        });

        return this.detectIntentFallback(userMessage);
      }

      if (validated.data.intent === "NORMAL") {
        const fallbackResult = this.detectIntentFallback(userMessage);

        if (fallbackResult.intent === "SEARCH") {
          this.logger.info("[Transportation Intent] Fallback identified SEARCH intent", {
            userMessage,
            result: fallbackResult,
          });

          return fallbackResult;
        }

        this.logger.info("[Transportation Intent] Final detected result", {
          userMessage,
          intent: "NORMAL",
          modes: [],
        });

        return this.getNormalResult();
      }

      // Identify modes explicitly mentioned in the current message.
      // Do not blindly trust Gemini's returned modes.

      const explicitModes: TransportationMode[] = [];

      if (/\b(bus|buses)\b/i.test(userMessage)) {
        explicitModes.push("BUS");
      }

      if (/\b(train|trains|railway|railways)\b/i.test(userMessage)) {
        explicitModes.push("TRAIN");
      }

      if (/\b(flight|flights|airline|airlines)\b/i.test(userMessage)) {
        explicitModes.push("FLIGHT");
      }

      const modes = [...new Set(explicitModes)];

      const result: TransportationIntentResult = {
        intent: "SEARCH",
        modes,
      };

      this.logger.info("[Transportation Intent] Final detected result", {
        userMessage,
        intent: result.intent,
        modes: result.modes,
      });

      return result;
    } catch (error) {
      this.logger.error(
        "[Transportation Intent] Gemini intent detection failed. Using rule-based fallback.",
        {
          userMessage,
          error,
        },
      );

      return this.detectIntentFallback(userMessage);
    }
  }

  // ============================================
  // RULE-BASED INTENT FALLBACK
  // ============================================

  private detectIntentFallback(userMessage: string): TransportationIntentResult {
    const message = userMessage.toLowerCase().trim();

    // Words and phrases indicating an explicit search request.
    // Phrases indicating an explicit transportation search or booking.
    const searchPatterns = [
      /\b(options?|option|availability|available)\b/i,
      /\b(show|find|search|check|explore|look\s+for)\b/i,
      /\b(what|which)\s+(flights?|trains?|buses?|transportation)\b/i,
      /\b(can|could|may)\s+i\s+(see|check|find|explore)\b/i,
      /\bi\s+want\s+to\s+(know|see|check|find|explore)\b/i,

      // Booking and reservation requests.
      /\b(book|booking|reserve|reservation|ticket|tickets)\b/i,

      // Return journey requests.
      /\b(return\s+journey|return\s+trip|journey\s+back|travel\s+back)\b/i,
    ];

    // Words indicating transportation context.
    const transportationPattern =
      /\b(flights?|airlines?|air\s+travel|trains?|railways?|buses?|public\s+transport|transportation|transport|travel\s+options?|journey)\b/i;
    const hasTransportation = transportationPattern.test(message);

    const hasSearchIntent = searchPatterns.some((pattern) => pattern.test(message));

    if (!hasTransportation || !hasSearchIntent) {
      console.log("[Transportation Intent] Fallback: NORMAL message.");

      return this.getNormalResult();
    }

    const modes: TransportationMode[] = [];

    if (/\b(bus|buses)\b/i.test(message)) {
      modes.push("BUS");
    }

    if (/\b(train|trains|railway|railways)\b/i.test(message)) {
      modes.push("TRAIN");
    }

    if (/\b(flight|flights|airline|airlines)\b/i.test(message)) {
      modes.push("FLIGHT");
    }

    // Keep modes empty when the user has not specified
    // a transportation mode. The system can ask the user.

    const result: TransportationIntentResult = {
      intent: "SEARCH",
      modes: [...new Set(modes)],
    };

    this.logger.info("[Transportation Intent] Fallback detected result", {
      userMessage,
      intent: result.intent,
      modes: result.modes,
    });

    return result;
  }

  // ============================================
  // LOCATION EXTRACTION
  // ============================================

  async extractLocations(
    userMessage: string,
    pendingSearch?: PendingTransportationSearch,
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
      const responseText = await this.generateWithRetry(this._ai2, prompt);

      const parsed: unknown = JSON.parse(responseText);

      const schema = z.object({
        source: z.string().nullable(),
        destination: z.string().nullable(),
        travelDate: z.string().nullable(),
      });

      const validated = schema.safeParse(parsed);

      if (!validated.success) {
        console.error(
          "[Transportation Intent] Invalid location extraction response:",
          validated.error,
        );

        return this.getLocationFallback(userMessage, pendingSearch);
      }

      return validated.data;
    } catch (error) {
      console.error("[Transportation Intent] Location extraction failed. Using fallback:", error);

      return this.getLocationFallback(userMessage, pendingSearch);
    }
  }

  // ============================================
  // RULE-BASED LOCATION FALLBACK
  // ============================================

  private getLocationFallback(
    userMessage: string,
    pendingSearch?: PendingTransportationSearch,
  ): TransportationLocationResult {
    let source = pendingSearch?.source ?? null;
    let destination = pendingSearch?.destination ?? null;

    const message = userMessage.trim();

    // Extract an explicitly provided route.
    const routePattern = /\bfrom\s+(.+?)\s+to\s+(.+?)(?=\s+(?:on|by|for|during)\b|[?.!,]|$)/i;

    const routeMatch = message.match(routePattern);

    if (routeMatch?.[1] && routeMatch?.[2]) {
      source = routeMatch[1].trim();
      destination = routeMatch[2].trim();
    } else if (pendingSearch) {
      // Do not treat general requests or dates as locations.
      const isGeneralRequest =
        /\b(options?|availability|transportation|transport|journey|trip|travel|booking|book|ticket|tickets|train|trains|bus|buses|flight|flights)\b/i.test(
          message,
        );

      const isDate =
        /\b(today|tomorrow|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}(?:st|nd|rd|th)?)\b/i.test(
          message,
        );

      if (!isGeneralRequest && !isDate) {
        const location = message.replace(/[?.!,]/g, "").trim();

        if (!pendingSearch.source && pendingSearch.destination) {
          source = location;
        } else if (pendingSearch.source && !pendingSearch.destination) {
          destination = location;
        }
      }
    }

    const result: TransportationLocationResult = {
      source,
      destination,
      travelDate: null,
    };

    console.log("[Transportation Intent] Location fallback result:", result);

    return result;
  }

  // ============================================
  // DEFAULT RESULTS
  // ============================================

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
