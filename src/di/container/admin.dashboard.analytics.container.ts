import { IDashboardRepository } from "@/interfaces/IRepository/admin/dashboard/dashboard.repo.interface";
import { Container } from "inversify";
import { TYPES } from "../types";
import { DashboardRepository } from "@/repositories/admin/dashboard/dashboard.repository";
import { IDashboardService } from "@/interfaces/IServices/admin/dashboard/dashboard.service.interface";
import { DashboardService } from "@/services/admin/dashboard/dashboard.service";
import { DashboardController } from "@/controller/admin/dashboard.controller";
import { DashboardRoutes } from "@/routes/admin/admin.dashboard.routes";

export function registerAdminDashboardAnalytics(container: Container): void {
  container.bind<IDashboardRepository>(TYPES.DashboardRepository).to(DashboardRepository);
  container.bind<IDashboardService>(TYPES.DashboardService).to(DashboardService);
  container.bind(TYPES.DashboardController).to(DashboardController);
  container.bind(TYPES.DashboardRoutes).to(DashboardRoutes);
}
