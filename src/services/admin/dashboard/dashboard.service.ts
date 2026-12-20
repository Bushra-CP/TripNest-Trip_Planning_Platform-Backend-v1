import { inject, injectable } from "inversify";
import { TYPES } from "@/di/types";
import { IDashboardService } from "@/interfaces/IServices/admin/dashboard/dashboard.service.interface";
import { IDashboardRepository } from "@/interfaces/IRepository/admin/dashboard/dashboard.repo.interface";

@injectable()
export class DashboardService implements IDashboardService {
  constructor(
    @inject(TYPES.DashboardRepository)
    private readonly _dashboardRepository: IDashboardRepository,
  ) {}

  async getDashboardData() {
    const [users, trips, recentRegistrations, tripTales, recentTripTales] = await Promise.all([
      this._dashboardRepository.getUserStats(),
      this._dashboardRepository.getTripStats(),
      this._dashboardRepository.getRecentRegistrations(),
      this._dashboardRepository.getTripTalesStats(),
      this._dashboardRepository.getRecentTripTales(),
    ]);

    return {
      users,
      trips,
      recentRegistrations,
      tripTales,
      recentTripTales,
    };
  }
}
