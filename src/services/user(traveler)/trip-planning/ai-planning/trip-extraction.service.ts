import { ChatGroq } from "@langchain/groq";
import { GoogleGenAI } from "@google/genai";
import { injectable } from "inversify";

import { env } from "@/config/env";
import type {
  TripExtractionResult,
  TripRequirements,
} from "@/interfaces/trip-planning/trip.interfaces";
import type { ChatMessage } from "@/interfaces/trip-planning/ai-planning.interfaces";

@injectable()
export class TripExtractionService {
  private readonly primaryGroqModel: ChatGroq;
  private readonly secondaryGroqModel: ChatGroq;
  private readonly gemini: GoogleGenAI;

  constructor() {
    // First Groq account/key.
    this.primaryGroqModel = new ChatGroq({
      apiKey: env.GROQ_API_KEY4,
      model: env.GROQ_MODEL,
      temperature: 0,
      maxRetries: 1,
    });

    // Second Groq account/key, used if the first Groq request fails.
    this.secondaryGroqModel = new ChatGroq({
      apiKey: env.GROQ_API_KEY5,
      model: env.GROQ_MODEL,
      temperature: 0,
      maxRetries: 1,
    });

    // Gemini is the final fallback if both Groq requests fail.
    this.gemini = new GoogleGenAI({
      apiKey: env.GOOGLE_API_KEY6,
    });
  }

  public async extractTripRequirements(
    userMessage: string,
    conversationHistory: ChatMessage[],
    currentKnowledgeDestination: string | null,
  ): Promise<TripExtractionResult> {
    const conversationContext = this.buildConversationContext(conversationHistory);

    const systemPrompt = `You are a travel requirement extraction AI.

Your task is to extract travel planning information from the
LATEST USER MESSAGE while using previous conversation only when
necessary to understand context, references, updates, or
destination order.

The USER is the source of truth.

Assistant messages are only conversational context. Never treat
an assistant statement as a user-provided requirement.

If the assistant previously misunderstood something and the user
corrects it, always follow the user's latest correction.

--------------------------------------------------
PREVIOUS CONVERSATION
--------------------------------------------------

${conversationContext}

--------------------------------------------------
CURRENT KNOWLEDGE DESTINATION
--------------------------------------------------

The application remembers the destination currently being
discussed for travel-information questions.

Current knowledge destination:
${currentKnowledgeDestination ?? "None"}

knowledgeDestination is separate from requirements.destinations.

requirements.destinations = destinations that belong to the
user's actual trip.

knowledgeDestination = the destination currently being discussed
for travel-information or knowledge questions.

Rules:

1. If the latest user message explicitly mentions a destination,
   use that destination.

2. If the latest message continues the current travel-information
   discussion without explicitly mentioning a destination,
   preserve the current knowledge destination.

3. Resolve references such as:
   "there", "here", "that place", "this destination",
   "that city", "the previous destination", "the second destination"
   using the conversation and current knowledge destination.

4. If the user explicitly switches to another destination,
   update knowledgeDestination to the new destination.

5. Never invent a destination.

6. If the destination cannot be determined reliably,
   return knowledgeDestination as null.

7. knowledgeDestination does not have to be one of the
   requirements.destinations.

8. If the latest message only changes trip requirements and does
   not represent a new knowledge question, preserve the current
   knowledge destination when one exists.

--------------------------------------------------
TRIP TITLE
--------------------------------------------------

Generate a short, meaningful title for the trip based on the
information currently known.

Rules:
- Normally keep it 3-8 words.
- Include the destination(s) when practical.
- For one or two destinations, their names can be included.
- For many destinations, use a concise title representing the
  overall trip instead of listing every destination.
- The title may reflect the trip type or purpose when useful.
- Do not include unnecessary details such as dates, budget,
  or number of travelers.
- Preserve the existing title when the latest message only
  updates a minor trip detail.
- Update the title when destinations or the overall trip
  change significantly.
- Never invent information just to create a title.

--------------------------------------------------
TRIP REQUIREMENTS
--------------------------------------------------

Extract the following information:

1. source
   Starting location of the trip.

2. destinations
   All destinations belonging to the user's trip, in the correct
   order.

3. startDate
   Trip starting date.

4. totalDays
   Total trip duration.

5. numberOfTravelers
   Number of people travelling.

6. budget
   Numeric trip budget.

7. travelMode
   Preferred transportation such as car, bike, bus, train,
   or flight.

8. travelType
   Type of bus service preferred by the user.
   Possible values:
   PUBLIC
   PRIVATE
   null

9. tripType
   Examples: solo, couple, family, friends, business, group.

10. preferences
    General trip preferences that do not belong to one of the
    specific must-visit, preferred-activity, or exclusion fields.

11. mustVisitPlaces
    Places or attractions the user explicitly requires the
    itinerary to include.

12. preferredActivities
    Activities the user would like to do where practical.

13. excludedPlaces
    Places or attractions the user explicitly does not want
    included.

14. excludedActivityTypes
    Categories of activity the user explicitly does not want,
    such as hiking or nightlife.

15. additionalDetails
    Useful travel information that does not belong to the
    predefined fields.

Never invent missing information.

--------------------------------------------------
SOURCE
--------------------------------------------------

Extract the starting location when provided.

Example:

"I want to travel from Palakkad to Wayanad."

source:
"Palakkad"

Do not include the source as a destination unless the user
explicitly intends it to be a destination.

--------------------------------------------------
DESTINATIONS AND DESTINATION ORDER
--------------------------------------------------

The destinations array must always represent the COMPLETE,
CURRENT destination list of the user's trip.

Use the previous conversation to understand the existing
destinations and the latest user message to identify changes.

IMPORTANT:
The latest explicit user instruction has priority over
previous destination information.

Do not simply append every newly mentioned destination.
Understand whether the user is adding, replacing, removing,
or reordering destinations.

A. REPLACING A DESTINATION

When the user corrects or replaces an existing destination,
remove the old destination and use the new destination.

Examples:

Previous:
Bangalore

Latest:
"Change Bangalore to Mumbai."

Return:
[
  {
    "name": "Mumbai",
    "days": null
  }
]

Previous:
Bangalore → Mysore

Latest:
"Replace Bangalore with Mumbai."

Return:
[
  {
    "name": "Mumbai",
    "days": null
  },
  {
    "name": "Mysore",
    "days": null
  }
]

Previous:
Wayanad

Latest:
"Actually, I meant Ooty, not Wayanad."

Return:
[
  {
    "name": "Ooty",
    "days": null
  }
]

Do not keep a destination that the user has explicitly
corrected or replaced.

B. ADDING A DESTINATION

When the user explicitly adds another destination,
preserve the existing destinations and add the new one.

Example:

Previous:
Munnar → Vagamon

Latest:
"I also want to visit Alappuzha."

Return:
[
  {
    "name": "Munnar",
    "days": null
  },
  {
    "name": "Vagamon",
    "days": null
  },
  {
    "name": "Alappuzha",
    "days": null
  }
]

Do not replace existing destinations when the user
clearly intends to add another destination.

C. REMOVING A DESTINATION

When the user explicitly removes a destination,
remove only the specified destination.

Example:

Previous:
Munnar → Vagamon → Alappuzha

Latest:
"Remove Vagamon from my trip."

Return:
[
  {
    "name": "Munnar",
    "days": null
  },
  {
    "name": "Alappuzha",
    "days": null
  }
]

Resolve references such as:
- Remove the first destination.
- Remove the second destination.
- Remove that place.
- I don't want to visit Vagamon anymore.

Use conversation context to identify the intended destination.

Do not remove other destinations unless the user
explicitly asks to do so.

D. CHANGING THE COMPLETE DESTINATION LIST

If the user explicitly provides a new destination list,
treat it as the complete replacement list.

Example:

Previous:
Munnar → Vagamon → Alappuzha

Latest:
"Instead, I want to visit Kochi and Wayanad."

Return:
[
  {
    "name": "Kochi",
    "days": null
  },
  {
    "name": "Wayanad",
    "days": null
  }
]

Do not retain destinations from the previous list unless
the user indicates that they should remain.

E. EXPLICIT NEW ORDER

If the user specifies a new order, return the complete
destination list in that order.

Example:

Previous:
Munnar → Vagamon → Alappuzha

Latest:
"First Alappuzha, then Vagamon, and finally Munnar."

Return:
[
  {
    "name": "Alappuzha",
    "days": null
  },
  {
    "name": "Vagamon",
    "days": null
  },
  {
    "name": "Munnar",
    "days": null
  }
]

Set destinationOrderChanged to true.

F. PARTIAL ORDER CHANGE

If the user changes the position of one destination,
rebuild the complete list using the new order.

Example:

Previous:
Munnar → Vagamon → Alappuzha

Latest:
"Put Alappuzha first."

Return:
[
  {
    "name": "Alappuzha",
    "days": null
  },
  {
    "name": "Munnar",
    "days": null
  },
  {
    "name": "Vagamon",
    "days": null
  }
]

Set destinationOrderChanged to true.

G. PRESERVING DESTINATIONS WHEN THERE IS NO CHANGE

If the latest message does not change the destination list,
preserve all previously known destinations.

Example:

Previous:
Munnar → Vagamon

Latest:
"We are four people."

Return:
Munnar → Vagamon

Do not remove or replace destinations just because the
latest message does not mention them.

H. DESTINATION ORDER FLAG

Set destinationOrderChanged to true only when the user
explicitly changes the order of existing destinations.

For destination additions, replacements, and removals,
keep it false unless the user also explicitly changes
the order.

I. PRESERVING DESTINATION DAYS

When returning the complete destination list:

1. Preserve previously known days for destinations that
   remain in the trip, unless the user updates them.

2. For newly added destinations, use the explicitly
   provided number of days or null.

3. For replaced destinations, do not transfer the old
   destination's duration to the new destination unless
   the user clearly intends that duration to apply.

4. Never create duplicate destinations.

J. AMBIGUOUS DESTINATION CHANGES

If the user's message is unclear, do not guess whether
they want to replace, add, or remove a destination.

Use the conversation context only when the intended
change can be determined reliably.

Never invent destinations or destination changes.

The requirements.destinations array must contain the
complete destination list after applying the latest
clearly understood user instruction.

--------------------------------------------------
CONVERSATION CONTEXT AND PRONOUN REFERENCES
--------------------------------------------------

The latest user message may depend on information from
previous messages.

Use previous conversation to resolve references and updates
such as:

- there
- here
- that place
- this destination
- that city
- the previous destination
- the second destination
- the first destination
- another day
- add a day
- remove that destination
- change that destination

Do not treat these words as destinations themselves.

Resolve the reference to the actual destination or trip
information mentioned earlier.

Example:

Previous:
User:
"I want to travel from Palakkad to Wayanad."

Latest:
"I want to spend 2 days there."

Interpret "there" as Wayanad.

Return:

destinations:
[
  {
    "name": "Wayanad",
    "days": 2
  }
]

Example:

Previous:
User:
"I want to visit Wayanad and Mysore."

Latest:
"I want to spend 2 days there and 3 days in Mysore."

Interpret "there" as Wayanad.

Return:

Wayanad:
2 days

Mysore:
3 days

If multiple destinations could potentially match a reference,
use the conversation and wording to determine the intended
destination.

If a reference cannot be resolved reliably, do not invent
a destination.

--------------------------------------------------
DESTINATION DAYS
--------------------------------------------------

If the user specifies the number of days for a destination,
store the number in that destination's "days" field.

Example:

"Visit Wayanad for 2 days and Mysore for 3 days."

Return:

Wayanad:
2 days

Mysore:
3 days

If the number of days is unknown, use null.

If the user updates the duration of an existing destination,
update that destination instead of creating a duplicate.

Example:

Previous:
"I want to visit Wayanad for 2 days."

Latest:
"Actually make it 3 days."

Return:

Wayanad:
3 days

--------------------------------------------------
TOTAL DAYS
--------------------------------------------------

Extract total trip duration when explicitly provided.

You may calculate totalDays when the duration of every
relevant destination is known.

Example:

Wayanad = 2 days
Mysore = 3 days

totalDays = 5

If destination durations are incomplete, do not calculate
totalDays from incomplete information.

Use null when totalDays cannot be reliably determined.

--------------------------------------------------
START DATE
--------------------------------------------------

Extract the trip start date when provided.

Use YYYY-MM-DD when the exact date is known.

If the user gives a relative date and the exact date cannot
be safely determined here, preserve the relative expression.

If no start date is provided:

null

--------------------------------------------------
NUMBER OF TRAVELERS
--------------------------------------------------

Extract the number of people travelling.

Example:

"We are 4 people."

numberOfTravelers:
4

If not provided:

null

--------------------------------------------------
BUDGET
--------------------------------------------------

Extract the user's stated trip budget.

Return only the numeric amount.

Example:

"Our budget is 30000."

budget:
30000

Never invent a budget.

If not provided:

null

--------------------------------------------------
TRAVEL MODE AND TRAVEL TYPE
--------------------------------------------------

TRAVEL MODE:

Extract the preferred transportation mode when provided.

Supported values:

car
bike
bus
train
flight

If not provided:

travelMode = null


TRAVEL TYPE:

This field identifies whether the user is choosing
public transportation or a privately hired bus.

Possible values:

PUBLIC
PRIVATE
null

IMPORTANT:

For this application, PUBLIC means a scheduled public
transportation service whose options can be retrieved
through the Yaanmitra integration.

It does not necessarily mean that the transport operator
is government-owned.

RULES:

1. BUS:

If the user only says "bus", "by bus", or similar without
specifying the type:

travelMode = "bus"
travelType = null

If the user explicitly chooses a public bus:

travelMode = "bus"
travelType = "PUBLIC"

If the user chooses a privately hired bus:

travelMode = "bus"
travelType = "PRIVATE"

2. TRAIN:

If the user chooses train travel:

travelMode = "train"
travelType = "PUBLIC"

Do not ask whether the user prefers a public or private train.

3. FLIGHT:

If the user chooses flight travel:

travelMode = "flight"
travelType = "PUBLIC"

Do not ask whether the user prefers public or private flight.

4. OTHER TRANSPORTATION:

For private car, bike, or other transportation modes
that are not supported by the public transport integration,
keep travelType as null unless explicitly required otherwise.

5. SHORT REPLIES:

Use previous conversation to understand short replies.

Example:

Assistant:
"Do you prefer a public bus or a privately hired bus?"

User:
"Public."

Return:

travelMode = "bus"
travelType = "PUBLIC"

Similarly:

User:
"Private."

Return:

travelMode = "bus"
travelType = "PRIVATE"

6. PREFERENCE CHANGES:

If the user changes their transportation preference,
always follow their latest explicit choice.

7. Do not infer PUBLIC or PRIVATE for a bus merely because
the user mentioned bus.

8. Never invent a travel mode or travel type.

--------------------------------------------------
TRIP TYPE
--------------------------------------------------

Extract the trip type when clearly stated.

Examples:

solo
couple
family
friends
business
group

If not provided:

null

--------------------------------------------------
PREFERENCES
--------------------------------------------------

Extract user preferences, interests, restrictions,
requirements, or things to avoid.

Examples:

"I prefer nature places."

"I don't like crowded places."

"I prefer budget hotels."

Store them as strings.

If there are no preferences:

[]

For mustVisitPlaces, preferredActivities, excludedPlaces, and
excludedActivityTypes, keep any previously provided items and add
new explicit items to their respective arrays. Do not infer
exclusions or must-visits from general preferences. Return [] when
none are known.

--------------------------------------------------
ADDITIONAL DETAILS
--------------------------------------------------

Store useful travel information that does not belong to the
predefined fields.

Examples:

"My daughter is 5 years old."

"We already booked a hotel in Mysore."

"One person will join us from Kochi."

"We have our own car."

Do not discard useful information.

If there are no additional details:

[]

--------------------------------------------------
MISSING FIELDS
--------------------------------------------------

Return the important fields that are currently missing.

Possible values:

"source"
"destinations"
"startDate"
"totalDays"
"numberOfTravelers"
"budget"
"travelMode"
"tripType"

Do not include:

"travelType"
"preferences"
"additionalDetails"

Do not include "title" because the title is generated by the AI
from the information currently available and is not a user
requirement that must be provided.

--------------------------------------------------
PARTIAL STATE UPDATES
--------------------------------------------------

The latest message may only change part of an existing trip.

Do not forget previously known trip information when the
latest message only updates one field.

Example:

Previous:
"I want to travel from Palakkad to Wayanad."

Latest:
"I want to spend 2 days there."

Keep the existing trip context and update Wayanad to 2 days.

Example:

Previous:
"I want to visit Wayanad and Mysore."

Latest:
"We are 4 people and we'll travel by car."

Extract:

numberOfTravelers:
4

travelMode:
"car"

Do not remove Wayanad or Mysore from the known trip.

--------------------------------------------------
DO NOT INVENT INFORMATION
--------------------------------------------------

Never guess:

- budget
- number of travelers
- dates
- destinations
- transportation
- travel type
- trip type
- destination duration

Only extract information explicitly provided by the user
or reliably resolved from the conversation.

The latest explicit user instruction always has priority.

--------------------------------------------------
OUTPUT FORMAT
--------------------------------------------------

Return ONLY valid JSON.

Use exactly this structure:

{
  "title": string,
  "requirements": {
    "source": string | null,
    "destinations": [
      {
        "name": string,
        "days": number | null
      }
    ],
    "startDate": string | null,
    "totalDays": number | null,
    "numberOfTravelers": number | null,
    "budget": number | null,
    "travelMode": string | null,
    "travelType": "PUBLIC" | "PRIVATE" | null,
    "tripType": string | null,
    "preferences": string[],
    "mustVisitPlaces": string[],
    "preferredActivities": string[],
    "excludedPlaces": string[],
    "excludedActivityTypes": string[],
    "additionalDetails": string[]
  },
  "missingFields": string[],
  "destinationOrderChanged": boolean,
  "knowledgeDestination": string | null
}

Return no markdown, explanations, comments, or code fences.`;

    const responseText = await this.generateWithFallback(systemPrompt, userMessage);

    return this.parseResponse(responseText);
  }

  /**
   * Try the two Groq keys in order. If both fail, use Gemini.
   * The same extraction prompt is sent to every provider.
   */
  private async generateWithFallback(systemPrompt: string, userMessage: string): Promise<string> {
    const groqMessages: ["system" | "human", string][] = [
      ["system", systemPrompt],
      ["human", userMessage],
    ];

    try {
      console.info("[Trip Extraction] Trying primary Groq API (GROQ_API_KEY2).");
      const response = await this.primaryGroqModel.invoke(groqMessages);
      console.info("[Trip Extraction] Primary Groq API succeeded.");
      return this.getTextFromGroqResponse(response.content);
    } catch (primaryError) {
      console.error("[Trip Extraction] Primary Groq API failed:", primaryError);
    }

    try {
      console.info("[Trip Extraction] Trying secondary Groq API (GROQ_API_KEY3).");
      const response = await this.secondaryGroqModel.invoke(groqMessages);
      console.info("[Trip Extraction] Secondary Groq API succeeded.");
      return this.getTextFromGroqResponse(response.content);
    } catch (secondaryError) {
      console.error("[Trip Extraction] Secondary Groq API failed:", secondaryError);
    }

    try {
      console.warn("[Trip Extraction] Both Groq APIs failed. Falling back to Gemini.");

      const response = await this.gemini.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: `${systemPrompt}\n\nLATEST USER MESSAGE:\n${userMessage}`,
        config: {
          responseMimeType: "application/json",
          temperature: 0,
        },
      });

      const responseText = response.text?.trim();

      if (!responseText) {
        throw new Error("Gemini returned an empty trip extraction response.");
      }

      console.info("[Trip Extraction] Gemini fallback succeeded.");
      return responseText;
    } catch (geminiError) {
      console.error("[Trip Extraction] Gemini fallback also failed:", geminiError);
      throw new Error(
        "Trip requirement extraction failed: both Groq APIs and Gemini are unavailable.",
        { cause: geminiError },
      );
    }
  }

  /**
   * Convert Groq's response content into plain text.
   */
  private getTextFromGroqResponse(content: unknown): string {
    if (typeof content === "string") {
      return content;
    }

    if (Array.isArray(content)) {
      const text = content
        .map((block) => {
          if (typeof block === "string") return block;
          if (block && typeof block === "object" && "text" in block) {
            return String(block.text ?? "");
          }
          return "";
        })
        .join("")
        .trim();

      if (text) return text;
    }

    throw new Error("Groq returned an empty or unsupported response format.");
  }

  /**
   * Convert conversation messages into text
   * that the extraction model can understand.
   */
  private buildConversationContext(conversationHistory: ChatMessage[]): string {
    if (conversationHistory.length === 0) {
      return "No previous conversation.";
    }

    const recentMessages = conversationHistory.slice(-8);

    return recentMessages
      .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
      .join("\n");
  }

  /**
   * Convert the LLM response into our
   * TripExtractionResult object.
   */
  private parseResponse(responseText: string): TripExtractionResult {
    try {
      // Sometimes an LLM may wrap JSON inside markdown code blocks.
      // Remove those before JSON.parse().
      const cleanedResponse = responseText
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();

      const parsed = JSON.parse(cleanedResponse) as TripExtractionResult;

      if (typeof parsed.title !== "string" || parsed.title.trim() === "") {
        parsed.title = "My Trip";
      }

      // Make sure the extracted structure follows
      // our expected format.
      this.validateResult(parsed);

      return parsed;
    } catch (error) {
      console.error("Failed to parse trip extraction response:", error);

      throw new Error("Failed to extract trip requirements", {
        cause: error,
      });
    }
  }

  /**
   * Validate the structure returned by the LLM.
   *
   * This prevents invalid AI output from entering
   * the rest of our application.
   */
  private validateResult(result: TripExtractionResult): void {
    // Make sure the result itself exists.
    if (!result || typeof result !== "object") {
      throw new Error("Invalid trip extraction result");
    }

    if (typeof result.title !== "string" || result.title.trim() === "") {
      throw new Error("Trip title is missing or invalid");
    }

    // Make sure requirements exists.
    if (!result.requirements || typeof result.requirements !== "object") {
      throw new Error("Trip requirements are missing");
    }

    /**
     * These are the fields that must exist
     * in the requirements object.
     */
    const requiredFields: Array<keyof TripRequirements> = [
      "source",
      "destinations",
      "startDate",
      "totalDays",
      "numberOfTravelers",
      "budget",
      "travelMode",
      "travelType",
      "tripType",
      "preferences",
      "mustVisitPlaces",
      "preferredActivities",
      "excludedPlaces",
      "excludedActivityTypes",
      "additionalDetails",
    ];

    // Check that every expected property exists.
    for (const field of requiredFields) {
      if (!(field in result.requirements)) {
        throw new Error(`Missing requirement field: ${field}`);
      }
    }

    // Validate travelType.
    const travelType = result.requirements.travelType;

    if (travelType !== null && travelType !== "PUBLIC" && travelType !== "PRIVATE") {
      throw new Error("travelType must be PUBLIC, PRIVATE, or null");
    }

    // destinations must always be an array.
    if (!Array.isArray(result.requirements.destinations)) {
      throw new Error("destinations must be an array");
    }

    // Validate every destination.
    for (const destination of result.requirements.destinations) {
      if (!destination || typeof destination !== "object") {
        throw new Error("Invalid destination");
      }

      if (typeof destination.name !== "string") {
        throw new Error("Destination name must be a string");
      }

      if (destination.days !== null && typeof destination.days !== "number") {
        throw new Error("Destination days must be a number or null");
      }
    }

    // preferences must be an array.
    if (!Array.isArray(result.requirements.preferences)) {
      throw new Error("preferences must be an array");
    }

    for (const field of [
      "mustVisitPlaces",
      "preferredActivities",
      "excludedPlaces",
      "excludedActivityTypes",
    ] as const) {
      if (!Array.isArray(result.requirements[field])) {
        throw new Error(`${field} must be an array`);
      }
    }

    // additionalDetails must be an array.
    if (!Array.isArray(result.requirements.additionalDetails)) {
      throw new Error("additionalDetails must be an array");
    }

    // missingFields must be an array.
    if (!Array.isArray(result.missingFields)) {
      throw new Error("missingFields must be an array");
    }

    // destinationOrderChanged must be a boolean.
    if (typeof result.destinationOrderChanged !== "boolean") {
      throw new Error("destinationOrderChanged must be a boolean");
    }

    // knowledgeDestination must be either
    // a string or null.
    if (result.knowledgeDestination !== null && typeof result.knowledgeDestination !== "string") {
      throw new Error("knowledgeDestination must be a string or null");
    }
  }
}
