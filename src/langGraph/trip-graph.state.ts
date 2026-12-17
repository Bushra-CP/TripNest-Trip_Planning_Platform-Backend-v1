import { z } from "zod";

import type { TripRequirements } from "@/interfaces/trip-planning/trip.interfaces";
import type { RoutePlanningResult } from "@/interfaces/trip-planning/route.interfaces";
import type { ChatMessage, RagSource } from "@/interfaces/trip-planning/ai-planning.interfaces";

import { KnowledgeChunkSearchResult } from "@/interfaces/IRepository/user(traveler)/trip-planning/knowledge-chunk-repo.interface";

import {
  KNOWLEDGE_METADATA_FIELDS,
  KnowledgeMetadataFieldOrNull,
} from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-query-classifier.service";

import { AcquiredKnowledge } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-acquisition.service";

import {
  ConfirmationStatus,
  ItineraryAction,
  ItineraryGenerationReason,
  PendingDurationChange,
  PendingItineraryChange,
} from "@/interfaces/trip-planning/itinerary/itinerary.interfaces";

import { IItineraryDay } from "@/interfaces/IModel/trip-planning/itinerary.model.interfaces";

import { ModificationFeasibilityResult } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-modification-feasibility.service";
import { ITerminal } from "@/dtos/user(traveler)/travel-planning/fuel-cost/terminal.dto";
import { TransportationSearchState } from "@/interfaces/trip-planning/trip-cost/public-transportation.interfaces";

/* ---------------------------------------------------------
   Transportation types
--------------------------------------------------------- */

export type TransportationMode = "BUS" | "TRAIN" | "FLIGHT";

export type TransportationIntent = "SEARCH" | "NORMAL";

export type JourneyDirection = "OUTBOUND" | "RETURN";

export interface OutboundBooking {
  source: string;
  destination: string;

  selectedSourceTerminal: ITerminal;
  selectedDestinationTerminal: ITerminal;

  modes: TransportationMode[];

  travelDate: string | null;
}

export interface TransportationIntentResult {
  intent: TransportationIntent;
  modes: TransportationMode[];
}

/* ---------------------------------------------------------
   Trip Graph State
--------------------------------------------------------- */

export interface TripGraphState {
  // User message
  userMessage: string;

  // Transportation intent
  transportationIntent: TransportationIntentResult;

  // Current journey direction
  journeyDirection: JourneyDirection;

  // Confirmed outbound booking
  outboundBooking: OutboundBooking | null;

  // Indicates whether the user skipped public transportation options.
  skipPublicTransport: boolean;

  terminalSelection: {
    sourceTerminals: ITerminal[];
    destinationTerminals: ITerminal[];

    selectedSourceTerminal: ITerminal | null;
    selectedDestinationTerminal: ITerminal | null;

    status: "NOT_STARTED" | "PENDING" | "COMPLETED";
  };

  transportationSearch: TransportationSearchState;

  returnRouteConfirmation: {
    status: "PENDING" | "CONFIRMED" | "REJECTED";
    source: string;
    destination: string;
  } | null;

  // Confirmation message for a saved public transportation expense.
  publicTransportConfirmationMessage: string | null;

  // Trip title
  title: string | null;

  // Previous and current requirements
  previousTripRequirements: TripRequirements;
  tripRequirements: TripRequirements;

  // Trip requirement change confirmation
  hasExistingItinerary: boolean;
  pendingTripRequirements: TripRequirements | null;

  // Conversation
  conversationHistory: ChatMessage[];

  // Route
  route: RoutePlanningResult | null;

  // Trip status
  missingFields: string[];
  isComplete: boolean;
  canGenerateDraft: boolean;

  // Route change
  routeChanged: boolean;
  destinationOrderChanged: boolean;

  // Knowledge
  currentKnowledgeDestination: string | null;
  ragContext: KnowledgeChunkSearchResult[];
  ragSources: RagSource[];

  knowledgeMetadataField: KnowledgeMetadataFieldOrNull;
  knowledgeSufficient: boolean;

  acquiredKnowledge: AcquiredKnowledge | null;

  requestRoute: "knowledge" | "none";

  // Itinerary state
  itineraryRequested: boolean;
  itineraryAction: ItineraryAction;
  confirmationStatus: ConfirmationStatus;

  // Generation reason
  generationReason: ItineraryGenerationReason | null;

  pendingItineraryChange: PendingItineraryChange | null;

  modificationFeasibility: ModificationFeasibilityResult | null;

  // Duration change state
  pendingDurationChange: PendingDurationChange | null;

  // Tracks clarification questions about a pending modification.
  modificationClarificationRequested: boolean;

  // Proposed itinerary modification
  proposedItineraryDays: IItineraryDay[];
  affectedDayNumbers: number[];

  // Generated itinerary
  generatedItinerary: {
    title: string;
    days: IItineraryDay[];
  } | null;

  // Indicates whether a new itinerary was generated in this invocation
  itineraryGeneratedNow: boolean;
  reusedExistingTemplate: boolean;

  response: string;

  threadId: string;
  tripId: string;

  // Attraction recommendation state
  recommendationRequested: boolean;

  recommendationDayNumber: number | null;

  recommendedAttractions: {
    name: string;
    reason: string;
  }[];
}

/* ---------------------------------------------------------
   Trip Requirements Schema
--------------------------------------------------------- */

export const tripRequirementsSchema = z.object({
  source: z.string().nullable(),

  destinations: z.array(
    z.object({
      name: z.string(),
      days: z.number().nullable(),
    }),
  ),

  startDate: z.string().nullable(),
  totalDays: z.number().nullable(),
  numberOfTravelers: z.number().nullable(),
  budget: z.number().nullable(),
  travelMode: z.string().nullable(),
  travelType: z.enum(["PUBLIC", "PRIVATE"]).nullable(),
  tripType: z.string().nullable(),

  preferences: z.array(z.string()),
  mustVisitPlaces: z.array(z.string()).default([]),
  preferredActivities: z.array(z.string()).default([]),
  excludedPlaces: z.array(z.string()).default([]),
  excludedActivityTypes: z.array(z.string()).default([]),
  additionalDetails: z.array(z.string()),
});

/* ---------------------------------------------------------
   Itinerary Schemas
--------------------------------------------------------- */

const itineraryStopSchema = z.object({
  name: z.string(),
  description: z.string(),
  activityType: z.string().optional(),
  location: z.string().optional(),
  startTime: z.string().optional(),
  durationMinutes: z.number().optional(),
});

const itineraryDaySchema = z.object({
  dayNumber: z.number(),
  destination: z.string().optional(),
  title: z.string(),
  description: z.string(),
  stops: z.array(itineraryStopSchema),
});

/* ---------------------------------------------------------
   Empty Trip Requirements
--------------------------------------------------------- */

const emptyTripRequirements = {
  title: null,
  source: null,
  destinations: [],
  startDate: null,
  totalDays: null,
  numberOfTravelers: null,
  budget: null,
  travelMode: null,
  travelType: null,
  tripType: null,
  preferences: [],
  mustVisitPlaces: [],
  preferredActivities: [],
  excludedPlaces: [],
  excludedActivityTypes: [],
  additionalDetails: [],
};

/* ---------------------------------------------------------
   LangGraph State Schema
--------------------------------------------------------- */

export const tripGraphStateSchema = {
  userMessage: z.string(),

  // Transportation intent
  transportationIntent: z
    .object({
      intent: z.enum(["SEARCH", "NORMAL"]),
      modes: z.array(z.enum(["BUS", "TRAIN", "FLIGHT"])),
    })
    .default({
      intent: "NORMAL",
      modes: [],
    }),

  // Current journey direction
  journeyDirection: z.enum(["OUTBOUND", "RETURN"]).default("OUTBOUND"),

  // Confirmed outbound booking
  outboundBooking: z
    .object({
      source: z.string(),
      destination: z.string(),

      selectedSourceTerminal: z.any(),
      selectedDestinationTerminal: z.any(),

      modes: z.array(z.enum(["BUS", "TRAIN", "FLIGHT"])),

      travelDate: z.string().nullable(),
    })
    .nullable()
    .default(null),

  skipPublicTransport: z.boolean().default(false),

  terminalSelection: z
    .object({
      sourceTerminals: z.array(z.any()).default([]),
      destinationTerminals: z.array(z.any()).default([]),

      selectedSourceTerminal: z.any().nullable().default(null),
      selectedDestinationTerminal: z.any().nullable().default(null),

      status: z.enum(["NOT_STARTED", "PENDING", "COMPLETED"]).default("NOT_STARTED"),
    })
    .default({
      sourceTerminals: [],
      destinationTerminals: [],
      selectedSourceTerminal: null,
      selectedDestinationTerminal: null,
      status: "NOT_STARTED",
    }),

  transportationSearch: z
    .object({
      plannedFrom: z.string().nullable().default(null),
      plannedTo: z.string().nullable().default(null),

      source: z.string().nullable().default(null),
      destination: z.string().nullable().default(null),

      travelDate: z.string().nullable().default(null),

      sourceOrigin: z.enum(["USER_MESSAGE", "TRIP_REQUIREMENTS"]).nullable().default(null),

      destinationOrigin: z.enum(["USER_MESSAGE", "TRIP_REQUIREMENTS"]).nullable().default(null),

      travelDateOrigin: z.enum(["USER_MESSAGE", "TRIP_REQUIREMENTS"]).nullable().default(null),

      status: z.enum(["NOT_STARTED", "READY", "NEEDS_INPUT"]).default("NOT_STARTED"),
    })
    .default({
      plannedFrom: null,
      plannedTo: null,

      source: null,
      destination: null,

      travelDate: null,

      sourceOrigin: null,
      destinationOrigin: null,
      travelDateOrigin: null,

      status: "NOT_STARTED",
    }),

  returnRouteConfirmation: z
    .object({
      status: z.enum(["PENDING", "CONFIRMED", "REJECTED"]),
      source: z.string(),
      destination: z.string(),
    })
    .nullable()
    .default(null),

  publicTransportConfirmationMessage: z.string().nullable().default(null),

  title: z.string().nullable().default(null),

  previousTripRequirements: tripRequirementsSchema.default(emptyTripRequirements),

  tripRequirements: tripRequirementsSchema.default(emptyTripRequirements),

  // Indicates whether a saved itinerary exists.
  hasExistingItinerary: z.boolean().default(false),

  // Stores proposed requirements until the user confirms regeneration.
  pendingTripRequirements: tripRequirementsSchema.nullable().default(null),

  conversationHistory: z.array(z.any()).default([]),

  route: z.any().nullable().default(null),

  missingFields: z.array(z.string()).default([]),

  isComplete: z.boolean().default(false),

  canGenerateDraft: z.boolean().default(false),

  routeChanged: z.boolean().default(false),

  destinationOrderChanged: z.boolean().default(false),

  currentKnowledgeDestination: z.string().nullable().default(null),

  ragContext: z.array(z.any()).default([]),

  ragSources: z.array(z.any()).default([]),

  knowledgeMetadataField: z.enum(KNOWLEDGE_METADATA_FIELDS).nullable().default(null),

  knowledgeSufficient: z.boolean().default(false),

  acquiredKnowledge: z
    .object({
      title: z.string(),
      destination: z.string().nullable(),
      category: z.string(),
      content: z.string(),
      documentId: z.string(),
    })
    .nullable()
    .default(null),

  requestRoute: z.enum(["knowledge", "none"]).default("none"),

  itineraryRequested: z.boolean().default(false),

  itineraryAction: z.enum(["CREATE", "MODIFY", "DELETE"]).nullable().default(null),

  confirmationStatus: z.enum(["PENDING", "CONFIRMED", "REJECTED"]).nullable().default(null),

  generationReason: z.enum(["NORMAL", "REGENERATE", "DURATION_CHANGE"]).nullable().default(null),

  pendingItineraryChange: z
    .object({
      removePlaces: z.array(
        z.object({
          name: z.string(),
          dayNumber: z.number().int().positive().optional(),
        }),
      ),

      addPlaces: z.array(
        z.object({
          name: z.string().min(1),
          dayNumber: z.number().int().positive().optional(),
          insertBefore: z.string().min(1).optional(),
          insertAfter: z.string().min(1).optional(),
          preferredTime: z.string().min(1).optional(),
        }),
      ),

      replacePlaces: z.array(
        z.object({
          remove: z.string().min(1),
          add: z.string().min(1),
          dayNumber: z.number().int().positive().optional(),
          preferredTime: z.string().min(1).optional(),
        }),
      ),

      movePlaces: z.array(
        z.object({
          name: z.string().min(1),
          fromDayNumber: z.number().int().positive(),
          toDayNumber: z.number().int().positive(),
          insertBefore: z.string().min(1).optional(),
          insertAfter: z.string().min(1).optional(),
        }),
      ),

      description: z.string(),
    })
    .nullable()
    .default(null),

  modificationFeasibility: z
    .object({
      status: z.enum(["FEASIBLE", "NEEDS_CONFIRMATION", "NOT_FEASIBLE"]),
      summary: z.string(),
      concerns: z.array(z.string()),
      proposedChanges: z.array(z.string()),
      requiresAdditionalDays: z.boolean(),
    })
    .nullable()
    .default(null),

  pendingDurationChange: z
    .object({
      newTotalDays: z.number().int().positive(),
    })
    .nullable()
    .default(null),

  modificationClarificationRequested: z.boolean().default(false),

  proposedItineraryDays: z.array(itineraryDaySchema).default([]),

  affectedDayNumbers: z.array(z.number().int().positive()).default([]),

  generatedItinerary: z
    .object({
      title: z.string(),
      days: z.array(itineraryDaySchema),
    })
    .nullable()
    .default(null),

  itineraryGeneratedNow: z.boolean().default(false),

  reusedExistingTemplate: z.boolean().default(false),

  response: z.string().default(""),

  threadId: z.string().default(""),

  tripId: z.string(),

  recommendationRequested: z.boolean().default(false),

  recommendationDayNumber: z.number().int().positive().nullable().default(null),

  recommendedAttractions: z
    .array(
      z.object({
        name: z.string(),
        reason: z.string(),
      }),
    )
    .default([]),
};
