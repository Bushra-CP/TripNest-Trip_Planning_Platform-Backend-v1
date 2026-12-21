import {
  AnalyticsDateRange,
  IAnalyticsRepository,
} from "@/interfaces/IRepository/admin/analytics/analytics.repository.interface";

export type AnalyticsDashboardData = {
  overview: Awaited<ReturnType<IAnalyticsRepository["getOverview"]>>;

  userRegistrationTrends: Awaited<ReturnType<IAnalyticsRepository["getUserRegistrationTrends"]>>;

  tripTrends: Awaited<ReturnType<IAnalyticsRepository["getTripTrends"]>>;

  itineraryAnalytics: Awaited<ReturnType<IAnalyticsRepository["getItineraryAnalytics"]>>;

  tripTalesAnalytics: Awaited<ReturnType<IAnalyticsRepository["getTripTalesAnalytics"]>>;

  moderationAnalytics: Awaited<ReturnType<IAnalyticsRepository["getModerationAnalytics"]>>;
};

export interface IAnalyticsService {
  getAnalytics(range: AnalyticsDateRange): Promise<AnalyticsDashboardData>;
}
