import { IDashboardRepository } from "@/interfaces/IRepository/admin/dashboard/dashboard.repo.interface";
import { Container } from "inversify";
import { TYPES } from "../types";
import { DashboardRepository } from "@/repositories/admin/dashboard/dashboard.repository";
import { IDashboardService } from "@/interfaces/IServices/admin/dashboard/dashboard.service.interface";
import { DashboardService } from "@/services/admin/dashboard/dashboard.service";
import { DashboardController } from "@/controller/admin/dashboard.controller";
import { DashboardRoutes } from "@/routes/admin/admin.dashboard.routes";
import { IAnalyticsRepository } from "@/interfaces/IRepository/admin/analytics/analytics.repository.interface";
import { AnalyticsRepository } from "@/repositories/admin/analytics/analytics.repository";
import { IAnalyticsService } from "@/interfaces/IServices/admin/analytics/analytics.service.interface";
import { AnalyticsService } from "@/services/admin/analytics/analytics.service";
import { AnalyticsController } from "@/controller/admin/analytics.controller";
import { AnalyticsRoutes } from "@/routes/admin/analytics.routes";

export function registerAdminDashboardAnalytics(container: Container): void {
  container.bind<IDashboardRepository>(TYPES.DashboardRepository).to(DashboardRepository);
  container.bind<IDashboardService>(TYPES.DashboardService).to(DashboardService);
  container.bind(TYPES.DashboardController).to(DashboardController);
  container.bind(TYPES.DashboardRoutes).to(DashboardRoutes);

  container.bind<IAnalyticsRepository>(TYPES.AnalyticsRepository).to(AnalyticsRepository);
  container.bind<IAnalyticsService>(TYPES.AnalyticsService).to(AnalyticsService);
  container.bind(TYPES.AnalyticsController).to(AnalyticsController);
  container.bind(TYPES.AnalyticsRoutes).to(AnalyticsRoutes);
}
