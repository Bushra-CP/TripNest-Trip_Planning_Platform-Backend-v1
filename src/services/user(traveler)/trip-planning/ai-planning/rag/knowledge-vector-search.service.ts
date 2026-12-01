import { TYPES } from "@/di/types";
import {
  IKnowledgeChunkRepository,
  KnowledgeChunkSearchResult,
} from "@/interfaces/IRepository/user(traveler)/trip-planning/knowledge-chunk-repo.interface";
import { DocumentEmbeddingService } from "@/services/admin/ai/rag/doc-chunk-processing/document-embedding.service";
import { inject, injectable } from "inversify";
import { KnowledgeMetadataFieldOrNull } from "../knowledge-query-classifier.service";
import { RankedResult, reciprocalRankFusion } from "@/shared/utils/reciprocal-rank-fusion.util";

/**
 * Convert the user's question into an embedding and search for similar chunks
 *
 * @export
 * @class KnowledgeVectorSearchService
 */
@injectable()
export class KnowledgeVectorSearchService {
  //Minimum semantic similarity score.
  private readonly minimumScore = 0.8;

  constructor(
    @inject(TYPES.DocumentEmbeddingService)
    private readonly _documentEmbeddingService: DocumentEmbeddingService,

    @inject(TYPES.KnowledgeChunkRepository)
    private readonly _knowledgeChunkRepository: IKnowledgeChunkRepository,
  ) {}

  /**
   * Dense search using vector embeddings.
   *
   * @param {string} query
   * @param {(string | null)} destination
   * @param {KnowledgeMetadataFieldOrNull} metadataField
   * @param {number} [limit=5]
   * @return {*}  {Promise<KnowledgeChunkSearchResult[]>}
   * @memberof KnowledgeVectorSearchService
   */
  public async search(
    query: string,
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit: number = 5,
  ): Promise<KnowledgeChunkSearchResult[]> {
    if (!query.trim()) {
      throw new Error("Search query cannot be empty");
    }

    //Generate an embedding using the "query"
    const queryEmbedding = await this._documentEmbeddingService.generateQueryEmbedding(query);

    // Retrieve destination-aware candidates.
    const results = await this._knowledgeChunkRepository.searchSimilarChunks(
      queryEmbedding,
      destination,
      metadataField,
      limit,
    );

    // Remove results that are below the minimum semantic similarity score.
    return results.filter((result) => result.score >= this.minimumScore);
  }

  /**
   * Sparse search using text-based search.
   *
   * @param {string} query
   * @param {(string | null)} destination
   * @param {KnowledgeMetadataFieldOrNull} metadataField
   * @param {number} [limit=5]
   * @return {*}  {Promise<KnowledgeChunkSearchResult[]>}
   * @memberof KnowledgeVectorSearchService
   */
  public async searchSparse(
    query: string,
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit: number = 5,
  ): Promise<KnowledgeChunkSearchResult[]> {
    if (!query.trim()) {
      throw new Error("Search query cannot be empty");
    }

    return this._knowledgeChunkRepository.searchSparseChunks(
      query,
      destination,
      metadataField,
      limit,
    );
  }

  /**
   * Hybrid search combining Dense and Sparse search using RRF.
   *
   * @param {string} query
   * @param {(string | null)} destination
   * @param {KnowledgeMetadataFieldOrNull} metadataField
   * @param {number} [limit=5]
   * @return {*}  {Promise<KnowledgeChunkSearchResult[]>}
   * @memberof KnowledgeVectorSearchService
   */
  public async searchHybrid(
    query: string,
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit: number = 5,
  ): Promise<KnowledgeChunkSearchResult[]> {
    if (!query.trim()) {
      throw new Error("Search query cannot be empty");
    }

    // Execute Dense and Sparse search simultaneously.
    const [denseResults, sparseResults] = await Promise.all([
      this.search(query, destination, metadataField, limit),
      this.searchSparse(query, destination, metadataField, limit),
    ]);

    // Convert Dense results into ranked lists for RRF.
    const denseRankedResults: RankedResult[] = denseResults.map((result, index) => ({
      id: result.id,
      rank: index + 1,
    }));

    // Convert Sparse results into ranked lists for RRF.
    const sparseRankedResults: RankedResult[] = sparseResults.map((result, index) => ({
      id: result.id,
      rank: index + 1,
    }));

    // Combine both rankings using Reciprocal Rank Fusion.
    const fusedResults = reciprocalRankFusion([denseRankedResults, sparseRankedResults]);

    // Map the fused ranking back to the original search results.
    const resultMap = new Map<string, KnowledgeChunkSearchResult>();

    for (const result of [...denseResults, ...sparseResults]) {
      resultMap.set(result.id, result);
    }

    return fusedResults.slice(0, limit).map((result) => {
      const originalResult = resultMap.get(result.id)!;

      return {
        ...originalResult,
        score: result.score,
      };
    });
  }
}
