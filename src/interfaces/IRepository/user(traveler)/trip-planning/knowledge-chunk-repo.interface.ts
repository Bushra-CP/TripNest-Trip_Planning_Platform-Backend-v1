import { IKnowledgeChunk } from "@/interfaces/IModel/knowledge-document.interfaces";
import { IBaseRepository } from "@/interfaces/IRepository/IBaseRepository";
import { KnowledgeMetadataFieldOrNull } from "@/services/user(traveler)/trip-planning/ai-planning/knowledge-query-classifier.service";
import { Types } from "mongoose";

export interface KnowledgeChunkSearchResult {
  id: string; // Unique ID of the individual chunk
  documentId: string;
  content: string;
  destination: string | null;
  places: string[];
  category: string;
  score: number;
}

export interface IKnowledgeChunkRepository extends IBaseRepository<IKnowledgeChunk> {
  //Dense search using vector embeddings.
  searchSimilarChunks(
    queryEmbedding: number[],
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit?: number,
  ): Promise<KnowledgeChunkSearchResult[]>;

  //Sparse search using text-based search.
  searchSparseChunks(
    query: string,
    destination: string | null,
    metadataField: KnowledgeMetadataFieldOrNull,
    limit?: number,
  ): Promise<KnowledgeChunkSearchResult[]>;

  findChunksByDocument(documentId: Types.ObjectId): Promise<IKnowledgeChunk[]>;

  deleteByDocumentId(documentId: Types.ObjectId): Promise<boolean>;

  setRetrievableByDocumentId(documentId: Types.ObjectId, isRetrievable: boolean): Promise<void>;
}
