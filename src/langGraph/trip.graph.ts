import { END, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";

import { tripGraphStateSchema } from "./trip-graph.state";

import { TripExtractionService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-extraction.service";
import { TripDateService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-date.service";
import { TripStateService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-state.service";
import { TripChangeDetectorService } from "@/services/user(traveler)/trip-planning/ai-planning/trip-change-detector.service";
import { RoutePlanningService } from "@/services/user(traveler)/trip-planning/ai-planning/route-planning.service";
import { KnowledgeVectorSearchService } from "@/services/user(traveler)/trip-planning/ai-planning/rag/knowledge-vector-search.service";
import { RouteRequestService } from "@/services/user(traveler)/trip-planning/ai-planning/route-request.service";
import { KnowledgeQueryClassifierService } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-query-classifier.service";
import { KnowledgeSourceService } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-source.service";
import { KnowledgeSufficiencyService } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-sufficiency.service";
import { KnowledgeAcquisitionService } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-acquisition.service";

import { ItineraryIntentService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-intent.service";
import { ItineraryTemplateRetrievalService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-template-retrieval.service";
import { ItineraryGenerationService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-generation.service";
import { ItineraryModificationValidationService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-modification-validation.service";
import { ItineraryModificationFeasibilityService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-modification-feasibility.service";
import { ItineraryModificationBuilderService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-modification-builder.service";

import type { IItineraryService } from "@/interfaces/IServices/user(traveler)/trip-planning/itinerary.service.interface";

import { createExtractRequirementsNode } from "./nodes/extract-requirements.node";
import { createResolveDateNode } from "./nodes/resolve-date.node";
import { createUpdateTripStateNode } from "./nodes/update-trip-state.node";
import { createCheckRouteChangeNode } from "./nodes/check-route-change.node";
import { createCalculateRouteNode } from "./nodes/calculate-route.node";
import { createGenerateResponseNode } from "./nodes/generate-response.node";
import { calculateTripStatus } from "./nodes/calculate-trip-status.node";
import { createDetectTransportationIntentNode } from "./nodes/detect-transportation-intent.node";

import { createRetrieveKnowledgeNode } from "./nodes/retrieve-knowledge.node";
import { createRouteRequestNode } from "./nodes/route-request.node";
import { createCheckKnowledgeSufficiencyNode } from "./nodes/check-knowledge-sufficiency.node";
import { createAcquireKnowledgeNode } from "./nodes/create-acquire-knowledge.node";

import { createDetectItineraryIntentNode } from "./nodes/detect-itinerary-intent.node";
import { createGenerateItineraryNode } from "./nodes/generate-itinerary.node";
import { createValidateItineraryModificationNode } from "./nodes/validate-itinerary-modification.node";
import { createCheckItineraryModificationFeasibilityNode } from "./nodes/check-itinerary-modification-feasibility.node";
import { createApplyItineraryModificationNode } from "./nodes/apply-itinerary-modification.node";
import { createAnswerModificationClarificationNode } from "./nodes/answer-modification-clarification.node";

import { createGenerateAttractionRecommendationsNode } from "./nodes/generate-attraction-recommendations.node";

import { routeDecision } from "./route-decision";
import { knowledgeRouteDecision } from "./knowledge-route-decision";
import { knowledgeSufficiencyDecision } from "./knowledge-sufficiency-decision";
import { itineraryGenerationDecision } from "./itinerary-generation-decision";

import { ItineraryScheduleService } from "@/services/user(traveler)/trip-planning/itinerary/itinerary-schedule.service";
import { createDeleteItineraryNode } from "./nodes/delete-itinerary.node";
import { TransportationIntentService } from "@/services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";
import { createResolveTransportationSearchNode } from "./nodes/resolve-transportation-search.node";
import { ITerminalDiscoveryService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/terminal-discovery.service.interface";
import { createDiscoverTerminalsNode } from "./nodes/discover-terminals.node";
import { selectTerminalsNode } from "./nodes/select-terminals.node";
import { ITripExpenseService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-expense.service.interface";
import { ILogger } from "@/shared/logger/ILogger";

const TripState = new StateSchema(tripGraphStateSchema);

export const createTripGraph = (
  logger: ILogger,

  tripExtractionService: TripExtractionService,
  tripDateService: TripDateService,
  tripStateService: TripStateService,
  tripChangeDetectorService: TripChangeDetectorService,
  routePlanningService: RoutePlanningService,
  knowledgeVectorSearchService: KnowledgeVectorSearchService,
  knowledgeQueryClassifierService: KnowledgeQueryClassifierService,
  knowledgeSourceService: KnowledgeSourceService,
  routeRequestService: RouteRequestService,
  knowledgeSufficiencyService: KnowledgeSufficiencyService,
  knowledgeAcquisitionService: KnowledgeAcquisitionService,

  // Itinerary services.
  itineraryIntentService: ItineraryIntentService,
  itineraryTemplateRetrievalService: ItineraryTemplateRetrievalService,
  itineraryGenerationService: ItineraryGenerationService,
  itineraryScheduleService: ItineraryScheduleService,
  itineraryModificationValidationService: ItineraryModificationValidationService,
  itineraryService: IItineraryService,
  itineraryModificationFeasibilityService: ItineraryModificationFeasibilityService,
  itineraryModificationBuilderService: ItineraryModificationBuilderService,

  // Transportation services.
  transportationIntentService: TransportationIntentService,
  terminalDiscoveryService: ITerminalDiscoveryService,

  // Trip expense service.
  tripExpenseService: ITripExpenseService,

  checkpointer: MongoDBSaver,
) => {
  // TRANSPORTATION INTENT NODE
  const detectTransportationIntent = createDetectTransportationIntentNode(
    transportationIntentService,
  );

  const resolveTransportationSearch = createResolveTransportationSearchNode(
    transportationIntentService,
    tripDateService,
    itineraryIntentService,
  );

  const discoverTerminals = createDiscoverTerminalsNode(terminalDiscoveryService);

  const selectTerminals = selectTerminalsNode;

  const extractRequirements = createExtractRequirementsNode(tripExtractionService, logger);

  const resolveDate = createResolveDateNode(tripDateService);

  const updateTripState = createUpdateTripStateNode(tripStateService);

  const checkRouteChange = createCheckRouteChangeNode(tripChangeDetectorService);

  const calculateRoute = createCalculateRouteNode(routePlanningService);

  const routeRequest = createRouteRequestNode(routeRequestService);

  const retrieveKnowledge = createRetrieveKnowledgeNode(
    knowledgeVectorSearchService,
    knowledgeQueryClassifierService,
    knowledgeSourceService,
  );

  const checkKnowledgeSufficiency = createCheckKnowledgeSufficiencyNode(
    knowledgeSufficiencyService,
  );

  const acquireKnowledge = createAcquireKnowledgeNode(knowledgeAcquisitionService);

  // ============================================================
  // ITINERARY NODES
  // ============================================================

  const detectItineraryIntent = createDetectItineraryIntentNode(itineraryIntentService);

  const generateItinerary = createGenerateItineraryNode(
    logger,
    itineraryTemplateRetrievalService,
    itineraryGenerationService,
    itineraryScheduleService,
    tripExpenseService,
  );

  const validateItineraryModification = createValidateItineraryModificationNode(
    itineraryModificationValidationService,
  );

  const checkItineraryModificationFeasibility = createCheckItineraryModificationFeasibilityNode(
    itineraryService,
    itineraryModificationFeasibilityService,
    itineraryModificationBuilderService,
  );

  const applyItineraryModification = createApplyItineraryModificationNode(
    itineraryService,
    itineraryModificationValidationService,
  );

  const deleteItinerary = createDeleteItineraryNode(itineraryService);

  const answerModificationClarification = createAnswerModificationClarificationNode();

  // ============================================================
  // ATTRACTION RECOMMENDATION NODE
  // ============================================================

  const generateAttractionRecommendations = createGenerateAttractionRecommendationsNode(
    itineraryService,
    itineraryGenerationService,
  );

  // ============================================================
  // RESPONSE NODE
  // ============================================================

  const generateResponse = createGenerateResponseNode();

  // ============================================================
  // BUILD THE WORKFLOW
  // ============================================================

  const graph = new StateGraph(TripState)

    // Transportation intent node.
    .addNode("detectTransportationIntent", detectTransportationIntent)

    .addNode("resolveTransportationSearch", resolveTransportationSearch)

    .addNode("discoverTerminals", discoverTerminals)
    .addNode("selectTerminals", selectTerminals)

    // Existing trip-planning nodes.
    .addNode("extractRequirements", extractRequirements)
    .addNode("resolveDate", resolveDate)
    .addNode("updateTripState", updateTripState)
    .addNode("calculateTripStatus", calculateTripStatus)

    // Itinerary nodes.
    .addNode("detectItineraryIntent", detectItineraryIntent)
    .addNode("generateItinerary", generateItinerary)
    .addNode("validateItineraryModification", validateItineraryModification)
    .addNode("checkItineraryModificationFeasibility", checkItineraryModificationFeasibility)
    .addNode("applyItineraryModification", applyItineraryModification)
    .addNode("deleteItinerary", deleteItinerary)
    .addNode("answerModificationClarification", answerModificationClarification)

    // Recommendation node.
    .addNode("generateAttractionRecommendations", generateAttractionRecommendations)

    // Route-planning nodes.
    .addNode("checkRouteChange", checkRouteChange)
    .addNode("routeRequest", routeRequest)
    .addNode("calculateRoute", calculateRoute)

    // Knowledge nodes.
    .addNode("retrieveKnowledge", retrieveKnowledge)
    .addNode("checkKnowledgeSufficiency", checkKnowledgeSufficiency)
    .addNode("acquireKnowledge", acquireKnowledge)

    // Response node.
    .addNode("generateResponse", generateResponse)

    // ============================================================
    // TRANSPORTATION INTENT ROUTING
    // ============================================================

    .addConditionalEdges(
      START,
      (state) => {
        if (state.skipPublicTransport) {
          console.log("[Trip Graph] Public transportation skip request detected.");
          return "skipPublicTransport";
        }

        if (state.publicTransportConfirmationMessage) {
          console.log("[Trip Graph] Public transportation confirmation detected.");
          return "publicTransportConfirmation";
        }

        return "normalPlanning";
      },
      {
        skipPublicTransport: "generateResponse",
        publicTransportConfirmation: "generateResponse",
        normalPlanning: "detectTransportationIntent",
      },
    )

    .addConditionalEdges(
      "detectTransportationIntent",
      (state) => {
        // Continue an existing transportation search
        // when the user is answering a missing-location question.
        if (state.transportationSearch.status === "NEEDS_INPUT") {
          console.log("[Trip Graph] Continuing pending transportation search.");

          return "transportationSearch";
        }

        if (state.transportationIntent?.intent === "SEARCH") {
          console.log("[Trip Graph] Transportation search detected.");

          return "transportationSearch";
        }

        console.log("[Trip Graph] Normal trip-planning request.");

        return "normalPlanning";
      },
      {
        transportationSearch: "resolveTransportationSearch",
        normalPlanning: "extractRequirements",
      },
    )

    .addConditionalEdges(
      "resolveTransportationSearch",
      (state) => {
        if (state.transportationSearch.status === "READY") {
          console.log("[Trip Graph] Locations resolved. Discovering terminals.");

          return "discoverTerminals";
        }

        console.log("[Trip Graph] Missing transportation locations.");

        return "end";
      },
      {
        discoverTerminals: "discoverTerminals",
        end: END,
      },
    )

    .addEdge("discoverTerminals", "selectTerminals")
    .addEdge("selectTerminals", END)

    // ============================================================
    // MAIN WORKFLOW
    // ============================================================

    .addEdge("extractRequirements", "resolveDate")
    .addEdge("resolveDate", "updateTripState")
    .addEdge("updateTripState", "calculateTripStatus")
    .addEdge("calculateTripStatus", "detectItineraryIntent")

    // ============================================================
    // ITINERARY ROUTING
    // ============================================================

    .addConditionalEdges("detectItineraryIntent", itineraryGenerationDecision, {
      generateItinerary: "generateItinerary",

      validateItineraryModification: "validateItineraryModification",

      applyItineraryModification: "applyItineraryModification",

      deleteItinerary: "deleteItinerary",

      answerModificationClarification: "answerModificationClarification",

      generateAttractionRecommendations: "generateAttractionRecommendations",

      continuePlanning: "checkRouteChange",

      end: END,
    })

    // ============================================================
    // MODIFICATION WORKFLOW
    // ============================================================

    .addConditionalEdges(
      "validateItineraryModification",
      (state) => {
        if (
          state.itineraryRequested &&
          state.itineraryAction === "MODIFY" &&
          state.pendingItineraryChange
        ) {
          console.log("ROUTING TO: checkItineraryModificationFeasibility");

          return "checkFeasibility";
        }

        console.log("NO MODIFICATION FLOW REQUIRED. CONTINUING NORMAL PLANNING.");

        return "continuePlanning";
      },
      {
        checkFeasibility: "checkItineraryModificationFeasibility",
        continuePlanning: "checkRouteChange",
      },
    )

    .addEdge("checkItineraryModificationFeasibility", END)

    .addEdge("applyItineraryModification", END)

    .addEdge("deleteItinerary", END)

    .addEdge("answerModificationClarification", END)

    // ============================================================
    // RECOMMENDATION WORKFLOW
    // ============================================================

    .addEdge("generateAttractionRecommendations", END)

    // ============================================================
    // ROUTE-PLANNING WORKFLOW
    // ============================================================

    .addConditionalEdges("checkRouteChange", routeDecision, {
      calculateRoute: "calculateRoute",
      generateResponse: "routeRequest",
    })

    .addEdge("calculateRoute", "routeRequest")

    // ============================================================
    // KNOWLEDGE RETRIEVAL WORKFLOW
    // ============================================================

    .addConditionalEdges("routeRequest", knowledgeRouteDecision, {
      retrieveKnowledge: "retrieveKnowledge",
      generateResponse: "generateResponse",
    })

    .addEdge("retrieveKnowledge", "checkKnowledgeSufficiency")

    .addConditionalEdges("checkKnowledgeSufficiency", knowledgeSufficiencyDecision, {
      generateResponse: "generateResponse",
      acquireKnowledge: "acquireKnowledge",
    })

    .addEdge("acquireKnowledge", "generateResponse")

    // ============================================================
    // FINAL EDGES
    // ============================================================

    .addEdge("generateItinerary", END)
    .addEdge("generateResponse", END);

  return graph.compile({ checkpointer });
};
