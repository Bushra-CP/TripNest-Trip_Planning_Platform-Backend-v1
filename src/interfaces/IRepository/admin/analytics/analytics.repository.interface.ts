export type AnalyticsDateRange = "today" | "7d" | "30d" | "6m" | "1y";

export interface IAnalyticsRepository {
  getOverview(startDate: Date): Promise<{
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    totalTrips: number;
    totalItineraries: number;
    totalTripTales: number;
  }>;

  getUserRegistrationTrends(startDate: Date): Promise<
    {
      label: string;
      signups: number;
    }[]
  >;

  getTripTrends(startDate: Date): Promise<
    {
      label: string;
      trips: number;
    }[]
  >;

  getItineraryAnalytics(startDate: Date): Promise<{
    popularDestinations: {
      name: string;
      count: number;
    }[];
    travelModes: {
      name: string;
      count: number;
    }[];
    tripTypes: {
      name: string;
      count: number;
    }[];
  }>;

  getTripTalesAnalytics(startDate: Date): Promise<{
    totalPosts: number;
    publishedPosts: number;
    blockedPosts: number;
    totalLikes: number;
    totalComments: number;
    publicationTrends: {
      label: string;
      stories: number;
    }[];
  }>;

  getModerationAnalytics(startDate: Date): Promise<{
    totalReports: number;
    pendingReports: number;
    resolvedReports: number;
    rejectedReports: number;
    reportsByReason: {
      reason: string;
      count: number;
    }[];
    reportsOverTime: {
      label: string;
      reports: number;
    }[];
  }>;
}
