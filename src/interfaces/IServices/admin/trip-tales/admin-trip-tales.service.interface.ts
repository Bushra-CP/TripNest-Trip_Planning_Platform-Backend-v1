import type {
  AdminTripTalesPostDto,
  AdminTripTalesQueryDto,
  AdminTripTalesStatsDto,
  ExportAdminTripTalesQueryDto,
  PaginatedAdminTripTalesResponseDto,
} from "@/dtos/admin/trip-tales/admin-trip-tales.dto";

export interface IAdminTripTalesService {
  getPosts(query: AdminTripTalesQueryDto): Promise<PaginatedAdminTripTalesResponseDto>;

  getPostById(postId: string): Promise<AdminTripTalesPostDto | null>;

  getStats(): Promise<AdminTripTalesStatsDto>;

  blockPost(postId: string): Promise<void>;

  unblockPost(postId: string): Promise<void>;

  exportPostsCSV(query: ExportAdminTripTalesQueryDto): Promise<string>;

  exportPostsPDF(query: ExportAdminTripTalesQueryDto): Promise<Buffer>;
}
