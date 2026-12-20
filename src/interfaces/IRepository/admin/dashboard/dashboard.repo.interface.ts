export interface IDashboardRepository {
  getUserStats(): Promise<{
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
  }>;

  getTripStats(): Promise<{
    totalTrips: number;
    planningTrips: number;
    readyTrips: number;
    completedTrips: number;
    cancelledTrips: number;
  }>;

  getRecentRegistrations(): Promise<
    {
      id: string;
      fullName: string;
      email: string;
      createdAt: Date;
      isActive: boolean;
    }[]
  >;

  getTripTalesStats(): Promise<{
    totalPosts: number;
    publishedPosts: number;
    blockedPosts: number;
  }>;

  getRecentTripTales(): Promise<
    {
      id: string;
      title: string;
      destination: string;
      author: string;
      profileImageUrl: string;
      status: string;
      likesCount: number;
      commentsCount: number;
      createdAt: Date;
    }[]
  >;
}
