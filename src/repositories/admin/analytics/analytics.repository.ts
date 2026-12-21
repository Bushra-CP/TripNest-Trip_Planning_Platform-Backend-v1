import { injectable } from "inversify";
import type { PipelineStage } from "mongoose";

import { UserModel } from "@/models/auth/user.model";
import { TripModel } from "@/models/user(traveler)/trip-planning/trip.model";
import { ItineraryModel } from "@/models/user(traveler)/trip-planning/itinerary/itinerary.model";

import { PostModel } from "@/models/user(traveler)/trip-tales/post.model";
import { TripTalesLikeModel } from "@/models/user(traveler)/trip-tales/trip-tales-like.model";
import { CommentModel } from "@/models/user(traveler)/trip-tales/comments.model";
import { PostReportModel } from "@/models/user(traveler)/trip-tales/post-report.model";

import { UserRole } from "@/enums/user-role.enum";

import { IAnalyticsRepository } from "@/interfaces/IRepository/admin/analytics/analytics.repository.interface";

@injectable()
export class AnalyticsRepository implements IAnalyticsRepository {
  // ==========================================
  // DATE HELPERS
  // ==========================================

  private getDateFormat(startDate: Date): string {
    const days = Math.ceil((Date.now() - startDate.getTime()) / (1000 * 60 * 60 * 24));

    if (days <= 1) return "%H:00";
    if (days <= 7) return "%Y-%m-%d";
    if (days <= 30) return "%d %b";

    return "%b";
  }

  private async getTrends(
    model: typeof UserModel | typeof TripModel,
    startDate: Date,
    match: Record<string, unknown> = {},
    fieldName: "signups" | "trips",
  ): Promise<{ label: string; signups: number; trips: number }[]> {
    const pipeline: PipelineStage[] = [
      {
        $match: {
          ...match,
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: this.getDateFormat(startDate),
              date: "$createdAt",
            },
          },
          count: { $sum: 1 },
        },
      },
      {
        $sort: { _id: 1 },
      },
      {
        $project: {
          _id: 0,
          label: "$_id",
          signups: fieldName === "signups" ? "$count" : { $literal: null },
          trips: fieldName === "trips" ? "$count" : { $literal: null },
        },
      },
    ];

    return model.aggregate(pipeline).exec();
  }

  // ==========================================
  // OVERVIEW STATISTICS
  // ==========================================

  async getOverview(_startDate: Date): Promise<{
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    totalTrips: number;
    totalItineraries: number;
    totalTripTales: number;
  }> {
    const userMatch = {
      role: UserRole.TRAVELER,
    };

    const [totalUsers, activeUsers, blockedUsers, totalTrips, totalItineraries, totalTripTales] =
      await Promise.all([
        UserModel.countDocuments(userMatch),

        UserModel.countDocuments({
          ...userMatch,
          isActive: true,
        }),

        UserModel.countDocuments({
          ...userMatch,
          isActive: false,
        }),

        TripModel.countDocuments(),

        ItineraryModel.countDocuments(),

        PostModel.countDocuments(),
      ]);

    return {
      totalUsers,
      activeUsers,
      blockedUsers,
      totalTrips,
      totalItineraries,
      totalTripTales,
    };
  }

  // ==========================================
  // USER REGISTRATION TRENDS
  // ==========================================

  async getUserRegistrationTrends(startDate: Date): Promise<{ label: string; signups: number }[]> {
    const trends = await this.getTrends(
      UserModel,
      startDate,
      { role: UserRole.TRAVELER },
      "signups",
    );

    return trends.map(({ label, signups }) => ({
      label,
      signups,
    }));
  }

  // ==========================================
  // TRIP CREATION TRENDS
  // ==========================================

  async getTripTrends(startDate: Date): Promise<{ label: string; trips: number }[]> {
    const trends = await this.getTrends(TripModel, startDate, {}, "trips");

    return trends.map(({ label, trips }) => ({
      label,
      trips,
    }));
  }

  // ==========================================
  // ITINERARY ANALYTICS
  // ==========================================

  async getItineraryAnalytics(startDate: Date): Promise<{
    popularDestinations: { name: string; count: number }[];
    travelModes: { name: string; count: number }[];
    tripTypes: { name: string; count: number }[];
  }> {
    const dateMatch = {
      createdAt: { $gte: startDate },
    };

    const [destinations, travelModes, tripTypes] = await Promise.all([
      ItineraryModel.aggregate([
        { $match: dateMatch },
        { $unwind: "$destinations" },
        {
          $group: {
            _id: "$destinations",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 6 },
        {
          $project: {
            _id: 0,
            name: "$_id",
            count: 1,
          },
        },
      ]),

      ItineraryModel.aggregate([
        { $match: dateMatch },
        {
          $group: {
            _id: "$travelMode",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        {
          $project: {
            _id: 0,
            name: "$_id",
            count: 1,
          },
        },
      ]),

      ItineraryModel.aggregate([
        { $match: dateMatch },
        {
          $group: {
            _id: "$tripType",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        {
          $project: {
            _id: 0,
            name: "$_id",
            count: 1,
          },
        },
      ]),
    ]);

    return {
      popularDestinations: destinations,
      travelModes,
      tripTypes,
    };
  }

  // ==========================================
  // TRIPTALES ANALYTICS
  // ==========================================

  async getTripTalesAnalytics(startDate: Date): Promise<{
    totalPosts: number;
    publishedPosts: number;
    blockedPosts: number;
    totalLikes: number;
    totalComments: number;
    publicationTrends: { label: string; stories: number }[];
  }> {
    // Lifetime TripTales statistics
    const posts = await PostModel.aggregate([
      {
        $lookup: {
          from: TripTalesLikeModel.collection.name,
          localField: "_id",
          foreignField: "postId",
          as: "likes",
        },
      },
      {
        $lookup: {
          from: CommentModel.collection.name,
          localField: "_id",
          foreignField: "postId",
          as: "comments",
        },
      },
      {
        $group: {
          _id: null,

          totalPosts: { $sum: 1 },

          publishedPosts: {
            $sum: {
              $cond: [{ $eq: ["$status", "PUBLISHED"] }, 1, 0],
            },
          },

          blockedPosts: {
            $sum: {
              $cond: [{ $eq: ["$status", "BLOCKED"] }, 1, 0],
            },
          },

          totalLikes: {
            $sum: { $size: "$likes" },
          },

          totalComments: {
            $sum: { $size: "$comments" },
          },
        },
      },
    ]);

    // Publication trends for the selected date range
    const trends = await PostModel.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          status: "PUBLISHED",
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: this.getDateFormat(startDate),
              date: "$createdAt",
            },
          },
          stories: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          label: "$_id",
          stories: 1,
        },
      },
    ]);

    const result = posts[0];

    return {
      totalPosts: result?.totalPosts ?? 0,
      publishedPosts: result?.publishedPosts ?? 0,
      blockedPosts: result?.blockedPosts ?? 0,
      totalLikes: result?.totalLikes ?? 0,
      totalComments: result?.totalComments ?? 0,
      publicationTrends: trends,
    };
  }

  // ==========================================
  // MODERATION ANALYTICS
  // ==========================================

  async getModerationAnalytics(startDate: Date): Promise<{
    totalReports: number;
    pendingReports: number;
    resolvedReports: number;
    rejectedReports: number;
    reportsByReason: { reason: string; count: number }[];
    reportsOverTime: { label: string; reports: number }[];
  }> {
    const [totalReports, pendingReports, resolvedReports, rejectedReports, reasons, trends] =
      await Promise.all([
        // All-time report count
        PostReportModel.countDocuments(),

        // All-time pending reports
        PostReportModel.countDocuments({
          status: "PENDING",
        }),

        // All-time resolved reports
        PostReportModel.countDocuments({
          status: "RESOLVED",
        }),

        // All-time rejected reports
        PostReportModel.countDocuments({
          status: "REJECTED",
        }),

        // Reports grouped by reason (all time)
        PostReportModel.aggregate([
          {
            $group: {
              _id: "$reason",
              count: { $sum: 1 },
            },
          },
          {
            $sort: { count: -1 },
          },
          {
            $project: {
              _id: 0,
              reason: "$_id",
              count: 1,
            },
          },
        ]),

        // Reports received during the selected period
        PostReportModel.aggregate([
          {
            $match: {
              createdAt: { $gte: startDate },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: this.getDateFormat(startDate),
                  date: "$createdAt",
                },
              },
              reports: { $sum: 1 },
            },
          },
          {
            $sort: {
              _id: 1,
            },
          },
          {
            $project: {
              _id: 0,
              label: "$_id",
              reports: 1,
            },
          },
        ]),
      ]);

    return {
      totalReports,
      pendingReports,
      resolvedReports,
      rejectedReports,
      reportsByReason: reasons,
      reportsOverTime: trends,
    };
  }
}
