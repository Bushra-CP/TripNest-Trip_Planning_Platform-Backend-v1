import { IPublicTransportResponse } from "@/dtos/user(traveler)/travel-planning/fuel-cost/public-transport.dto";
import { IItineraryDay } from "../IModel/trip-planning/itinerary.model.interfaces";
import { RoutePlanningResult } from "./route.interfaces";
import { TripRequirements } from "./trip.interfaces";
import { ITerminal } from "@/dtos/user(traveler)/travel-planning/fuel-cost/terminal.dto";

export type MessageRole = "user" | "assistant";

export type ConversationMessageType = "NORMAL" | "TRANSPORTATION";

export interface PublicTransportMessageSegment {
  plannedFrom: string | null;
  plannedTo: string | null;
  from: string;
  to: string;
  travelDate: string | null;
  modes: ("BUS" | "TRAIN" | "FLIGHT")[];
}

export interface PublicTransportMessageContext {
  segments: PublicTransportMessageSegment[];
}

export interface TerminalSelectionResponse {
  status: "PENDING" | "COMPLETED";

  source: {
    city: string | null;
    terminals: ITerminal[];
    selectedTerminal: ITerminal | null;
  };

  destination: {
    city: string | null;
    terminals: ITerminal[];
    selectedTerminal: ITerminal | null;
  };
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;

  type?: ConversationMessageType;

  ragSources?: RagSource[];

  publicTransportContext?: PublicTransportMessageContext;
}

export interface AIChatResult {
  reply: string; //response shown to the user.
  title: string | null;
  requirements: TripRequirements;
  missingFields: string[];
  isComplete: boolean;
  canGenerateDraft: boolean;
  routeChanged: boolean;

  // Route information generated from the current trip state.
  route: RoutePlanningResult | null;

  publicTransport: IPublicTransportResponse | null;

  terminalSelection?: TerminalSelectionResponse | null;

  // Sources used to generate the AI response.
  ragSources: RagSource[];

  conversationHistory: ChatMessage[];

  threadId: string;

  tripId: string;

  generatedItinerary: {
    title: string;
    days: IItineraryDay[];
  } | null;
}

//To show source of rag knowledge sources
export interface RagSourceMedia {
  type: "image" | "video";
  url: string;
}

export interface RagSource {
  documentId: string;
  postId: string;
  title: string;
  destination: string;
  media: RagSourceMedia[];
}
