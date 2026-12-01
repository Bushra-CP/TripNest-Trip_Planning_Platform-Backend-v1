import "reflect-metadata";

import mongoose from "mongoose";
import { connectDB } from "@/config/db";
import { TYPES } from "@/di/types";
import { KnowledgeVectorSearchService } from "@/services/user(traveler)/trip-planning/ai-planning/rag/knowledge-vector-search.service";
import { container } from "./di";

async function testDenseSearch() {
  try {
    await connectDB();

    const knowledgeVectorSearchService = container.get<KnowledgeVectorSearchService>(
      TYPES.KnowledgeVectorSearchService,
    );

    const testQueries = [
      {
        query: "popular tourist attractions in Wayanad",
        destination: "Wayanad",
        metadataField: "attractions",
      },
      {
        query: "Edakkal Caves",
        destination: "Wayanad",
        metadataField: "places",
      },
      {
        query: "best time to visit Wayanad",
        destination: "Wayanad",
        metadataField: "bestTimeToVisit",
      },
      {
        query: "restaurants serving traditional Kerala food",
        destination: "Wayanad",
        metadataField: "restaurants",
      },
    ] as const;

    for (const testCase of testQueries) {
      console.log(`\n========== ${testCase.query} ==========`);

      const results = await knowledgeVectorSearchService.search(
        testCase.query,
        testCase.destination,
        testCase.metadataField,
        5,
      );

      console.dir(results, { depth: null });
    }
  } catch (error) {
    console.error("Dense Search test failed:", error);
    throw error;
  } finally {
    await mongoose.disconnect();
  }
}

testDenseSearch();
