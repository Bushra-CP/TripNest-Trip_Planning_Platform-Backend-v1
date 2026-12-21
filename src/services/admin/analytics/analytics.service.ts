import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";

import { IAnalyticsRepository } from "@/interfaces/IRepository/admin/analytics/analytics.repository.interface";

import {
  AnalyticsDashboardData,
  IAnalyticsService,
} from "@/interfaces/IServices/admin/analytics/analytics.service.interface";

import { AnalyticsDateRange } from "@/interfaces/IRepository/admin/analytics/analytics.repository.interface";

@injectable()
export class AnalyticsService implements IAnalyticsService {
  constructor(
    @inject(TYPES.AnalyticsRepository)
    private readonly _analyticsRepository: IAnalyticsRepository,
  ) {}

  private getStartDate(range: AnalyticsDateRange): Date {
    const startDate = new Date();

    switch (range) {
      case "today":
        startDate.setHours(0, 0, 0, 0);
        break;

      case "7d":
        startDate.setDate(startDate.getDate() - 7);
        break;

      case "30d":
        startDate.setDate(startDate.getDate() - 30);
        break;

      case "6m":
        startDate.setMonth(startDate.getMonth() - 6);
        break;

      case "1y":
        startDate.setFullYear(startDate.getFullYear() - 1);
        break;
    }

    return startDate;
  }

  async getAnalytics(range: AnalyticsDateRange): Promise<AnalyticsDashboardData> {
    const startDate = this.getStartDate(range);

    const [
      overview,
      userRegistrationTrends,
      tripTrends,
      itineraryAnalytics,
      tripTalesAnalytics,
      moderationAnalytics,
    ] = await Promise.all([
      this._analyticsRepository.getOverview(startDate),
      this._analyticsRepository.getUserRegistrationTrends(startDate),
      this._analyticsRepository.getTripTrends(startDate),
      this._analyticsRepository.getItineraryAnalytics(startDate),
      this._analyticsRepository.getTripTalesAnalytics(startDate),
      this._analyticsRepository.getModerationAnalytics(startDate),
    ]);

    return {
      overview,
      userRegistrationTrends,
      tripTrends,
      itineraryAnalytics,
      tripTalesAnalytics,
      moderationAnalytics,
    };
  }
}
