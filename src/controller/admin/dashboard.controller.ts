import type { Request, Response, NextFunction } from "express";
import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";
import { ResponseHandler } from "@/shared/http/responseHandler";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { IDashboardService } from "@/interfaces/IServices/admin/dashboard/dashboard.service.interface";

@injectable()
export class DashboardController {
  constructor(
    @inject(TYPES.DashboardService)
    private readonly _dashboardService: IDashboardService,
  ) {}

  async getDashboardData(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await this._dashboardService.getDashboardData();

      ResponseHandler.success(res, STATUS_CODES.OK, "Dashboard data fetched successfully", data);
    } catch (error) {
      next(error);
    }
  }
}
