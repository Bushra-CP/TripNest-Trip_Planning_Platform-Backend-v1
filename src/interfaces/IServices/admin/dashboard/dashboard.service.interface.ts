import { IDashboardRepository } from "@/interfaces/IRepository/admin/dashboard/dashboard.repo.interface";

export interface IDashboardService {
  getDashboardData(): Promise<{
    users: Awaited<ReturnType<IDashboardRepository["getUserStats"]>>;
    trips: Awaited<ReturnType<IDashboardRepository["getTripStats"]>>;
    recentRegistrations: Awaited<ReturnType<IDashboardRepository["getRecentRegistrations"]>>;
    tripTales: Awaited<ReturnType<IDashboardRepository["getTripTalesStats"]>>;
    recentTripTales: Awaited<ReturnType<IDashboardRepository["getRecentTripTales"]>>;
  }>;
}
