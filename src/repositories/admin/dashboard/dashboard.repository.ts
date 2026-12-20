import { injectable } from "inversify";
import type { PipelineStage } from "mongoose";

import { UserModel } from "@/models/auth/user.model";
import { TravelerProfileModel } from "@/models/user(traveler)/traveler-profile.model";
import { TripModel } from "@/models/user(traveler)/trip-planning/trip.model";
import { PostModel } from "@/models/user(traveler)/trip-tales/post.model";
import { UserRole } from "@/enums/user-role.enum";
import { IDashboardRepository } from "@/interfaces/IRepository/admin/dashboard/dashboard.repo.interface";

@injectable()
export class DashboardRepository implements IDashboardRepository {
  // ==========================================
  // USER STATISTICS
  // ==========================================

  async getUserStats(): Promise<{
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
  }> {
    const [result] = await UserModel.aggregate([
      {
        $match: {
          role: UserRole.TRAVELER,
        },
      },
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          activeUsers: {
            $sum: {
              $cond: ["$isActive", 1, 0],
            },
          },
          blockedUsers: {
            $sum: {
              $cond: ["$isActive", 0, 1],
            },
          },
        },
      },
    ]);

    return {
      totalUsers: result?.totalUsers ?? 0,
      activeUsers: result?.activeUsers ?? 0,
      blockedUsers: result?.blockedUsers ?? 0,
    };
  }

  // ==========================================
  // TRIP STATISTICS
  // ==========================================

  async getTripStats(): Promise<{
    totalTrips: number;
    planningTrips: number;
    readyTrips: number;
    completedTrips: number;
    cancelledTrips: number;
  }> {
    const [result] = await TripModel.aggregate([
      {
        $group: {
          _id: null,

          totalTrips: { $sum: 1 },

          planningTrips: {
            $sum: {
              $cond: [{ $eq: ["$status", "planning"] }, 1, 0],
            },
          },

          readyTrips: {
            $sum: {
              $cond: [{ $eq: ["$status", "ready"] }, 1, 0],
            },
          },

          completedTrips: {
            $sum: {
              $cond: [{ $eq: ["$status", "completed"] }, 1, 0],
            },
          },

          cancelledTrips: {
            $sum: {
              $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0],
            },
          },
        },
      },
    ]);

    return {
      totalTrips: result?.totalTrips ?? 0,
      planningTrips: result?.planningTrips ?? 0,
      readyTrips: result?.readyTrips ?? 0,
      completedTrips: result?.completedTrips ?? 0,
      cancelledTrips: result?.cancelledTrips ?? 0,
    };
  }

  // ==========================================
  // RECENT USER REGISTRATIONS
  // ==========================================

  async getRecentRegistrations(): Promise<
    {
      id: string;
      fullName: string;
      email: string;
      createdAt: Date;
      isActive: boolean;
    }[]
  > {
    const pipeline: PipelineStage[] = [
      {
        $match: {
          role: UserRole.TRAVELER,
        },
      },
      {
        $sort: {
          createdAt: -1,
        },
      },
      {
        $limit: 5,
      },
      {
        $lookup: {
          from: TravelerProfileModel.collection.name,
          localField: "_id",
          foreignField: "userId",
          as: "profile",
        },
      },
      {
        $unwind: {
          path: "$profile",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          fullName: {
            $ifNull: ["$profile.fullName", "Unknown User"],
          },
          email: 1,
          createdAt: 1,
          isActive: 1,
        },
      },
    ];

    return UserModel.aggregate(pipeline).exec();
  }

  // ==========================================
  // TRIPTALES STATISTICS
  // ==========================================

  async getTripTalesStats(): Promise<{
    totalPosts: number;
    publishedPosts: number;
    blockedPosts: number;
  }> {
    const result = await PostModel.aggregate<{
      _id: string;
      count: number;
    }>([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]).exec();

    const publishedPosts = result.find((item) => item._id === "PUBLISHED")?.count ?? 0;

    const blockedPosts = result.find((item) => item._id === "BLOCKED")?.count ?? 0;

    return {
      totalPosts: publishedPosts + blockedPosts,
      publishedPosts,
      blockedPosts,
    };
  }

  // ==========================================
  // RECENT TRIPTALES
  // ==========================================

  async getRecentTripTales(): Promise<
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
  > {
    const pipeline: PipelineStage[] = [
      {
        $sort: {
          createdAt: -1,
        },
      },
      {
        $limit: 5,
      },
      {
        $lookup: {
          from: TravelerProfileModel.collection.name,
          localField: "userId",
          foreignField: "userId",
          as: "profile",
        },
      },
      {
        $unwind: {
          path: "$profile",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "triptaleslikes",
          let: { postId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: ["$postId", "$$postId"],
                },
              },
            },
            {
              $count: "count",
            },
          ],
          as: "likes",
        },
      },
      {
        $lookup: {
          from: "triptalescomments",
          let: { postId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: ["$postId", "$$postId"],
                },
              },
            },
            {
              $count: "count",
            },
          ],
          as: "comments",
        },
      },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          title: 1,
          destination: {
            $ifNull: ["$destination", ""],
          },
          author: {
            $ifNull: ["$profile.fullName", "Unknown User"],
          },
          profileImageUrl: {
            $ifNull: ["$profile.profileImageUrl", ""],
          },
          status: 1,
          likesCount: {
            $ifNull: [{ $arrayElemAt: ["$likes.count", 0] }, 0],
          },
          commentsCount: {
            $ifNull: [{ $arrayElemAt: ["$comments.count", 0] }, 0],
          },
          createdAt: 1,
        },
      },
    ];

    return PostModel.aggregate(pipeline).exec();
  }
}
