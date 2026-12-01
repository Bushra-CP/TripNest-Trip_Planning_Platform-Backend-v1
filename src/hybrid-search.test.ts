import { TYPES } from "@/di/types";
import { KnowledgeVectorSearchService } from "@/services/user(traveler)/trip-planning/ai-planning/rag/knowledge-vector-search.service";
import { connectDB } from "@/config/db";
import mongoose from "mongoose";
import { container } from "./di";

const knowledgeVectorSearchService = container.get<KnowledgeVectorSearchService>(
  TYPES.KnowledgeVectorSearchService,
);

const queries = [
  "popular tourist attractions in Wayanad",
  "Edakkal Caves",
  "best time to visit Wayanad",
  "restaurants serving traditional Kerala food",
];

const printResults = (
  title: string,
  results: Awaited<ReturnType<KnowledgeVectorSearchService["search"]>>,
) => {
  console.log(`\n---------- ${title} ----------`);

  results.forEach((result, index) => {
    console.log(`\nRank: ${index + 1}`);
    console.log(`ID: ${result.id}`);
    console.log(`Score: ${result.score}`);
    console.log(`Category: ${result.category}`);
    console.log(`Destination: ${result.destination}`);
    console.log(`Places: ${result.places.join(", ")}`);
    console.log(`Content:\n${result.content}`);
    console.log("------------------------------------");
  });
};

const run = async () => {
  try {
    await connectDB();

    for (const query of queries) {
      console.log(`\n\n========== QUERY: ${query} ==========`);

      const [denseResults, sparseResults, hybridResults] = await Promise.all([
        knowledgeVectorSearchService.search(query, "Wayanad", null, 5),
        knowledgeVectorSearchService.searchSparse(query, "Wayanad", null, 5),
        knowledgeVectorSearchService.searchHybrid(query, "Wayanad", null, 5),
      ]);

      printResults("DENSE SEARCH", denseResults);
      printResults("SPARSE SEARCH", sparseResults);
      printResults("HYBRID SEARCH (RRF)", hybridResults);
    }
  } catch (error) {
    console.error("Hybrid Search Test Failed:", error);
  } finally {
    await mongoose.disconnect();
  }
};

run();
