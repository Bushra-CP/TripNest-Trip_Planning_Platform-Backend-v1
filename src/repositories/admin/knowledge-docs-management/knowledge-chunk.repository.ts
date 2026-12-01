import { injectable } from "inversify";
import { PipelineStage, Types } from "mongoose";

import { IKnowledgeChunk } from "@/interfaces/IModel/knowledge-document.interfaces";
import { BaseRepository } from "@/repositories/base.repository";
import { KnowledgeChunkModel } from "@/models/admin/knowledge-chunk.model";

import {
  IKnowledgeChunkRepository,
  KnowledgeChunkSearchResult,
} from "@/interfaces/IRepository/user(traveler)/trip-planning/knowledge-chunk-repo.interface";
import { KnowledgeMetadataFieldOrNull } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-query-classifier.service";

@injectable()
export class KnowledgeChunkRepository
  extends BaseRepository<IKnowledgeChunk>
  implements IKnowledgeChunkRepository
{
  constructor() {
    super(KnowledgeChunkModel);
  }

  // Dense search using vector embeddings.
  public async searchSimilarChunks(
    queryEmbedding: number[],
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit: number = 5,
  ): Promise<KnowledgeChunkSearchResult[]> {
    const candidateLimit = Math.max(limit * 10, 50);

    const pipeline: PipelineStage[] = [
      {
        $vectorSearch: {
          index: "TripNest-knowledge_chunks_vector_index",
          path: "embedding",
          queryVector: queryEmbedding,
          numCandidates: 100,
          limit: candidateLimit,
          filter: {
            isRetrievable: true,
          },
        },
      },
    ];

    // Filter destination after vector search.
    if (destination) {
      pipeline.push({
        $match: {
          destination: {
            $regex: destination,
            $options: "i",
          },
        },
      });
    }

    // Filter using the selected metadata field.
    if (metadataField) {
      pipeline.push({
        $match: {
          [`${metadataField}.0`]: {
            $exists: true,
          },
        },
      });
    }

    pipeline.push({
      $project: {
        id: { $toString: "$_id" },
        documentId: 1,
        content: 1,
        destination: 1,
        places: 1,
        category: 1,
        score: {
          $meta: "vectorSearchScore",
        },
      },
    });

    const results = await this.model.aggregate<KnowledgeChunkSearchResult>(pipeline);

    return results.slice(0, limit);
  }

  // Sparse search using text-based search.
  public async searchSparseChunks(
    query: string,
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit = 5,
  ): Promise<KnowledgeChunkSearchResult[]> {
    const pipeline: PipelineStage[] = [
      {
        $search: {
          index: "TripNest-knowledge_chunks_sparse_index",
          text: {
            query,
            path: "content",
          },
        },
      },
      {
        $match: {
          isRetrievable: true,
        },
      },
    ];

    // Filter destination after Search.
    if (destination) {
      pipeline.push({
        $match: {
          destination: {
            $regex: destination,
            $options: "i",
          },
        },
      });
    }

    // Filter using the selected metadata field.
    if (metadataField) {
      pipeline.push({
        $match: {
          [`${metadataField}.0`]: {
            $exists: true,
          },
        },
      });
    }

    pipeline.push(
      {
        $limit: limit,
      },
      {
        $project: {
          id: { $toString: "$_id" },
          documentId: 1,
          content: 1,
          destination: 1,
          places: 1,
          category: 1,
          score: {
            $meta: "searchScore",
          },
        },
      },
    );

    const results = await this.model.aggregate<KnowledgeChunkSearchResult>(pipeline);

    return results;
  }

  public async findChunksByDocument(documentId: Types.ObjectId): Promise<IKnowledgeChunk[]> {
    return this.find({
      documentId,
    });
  }

  public async deleteByDocumentId(documentId: Types.ObjectId): Promise<boolean> {
    const result = await this.model
      .deleteMany({
        documentId,
      })
      .exec();

    return result.deletedCount > 0;
  }

  public async setRetrievableByDocumentId(
    documentId: Types.ObjectId,
    isRetrievable: boolean,
  ): Promise<void> {
    await this.model
      .updateMany(
        {
          documentId,
        },
        {
          $set: {
            isRetrievable,
          },
        },
      )
      .exec();
  }
}
