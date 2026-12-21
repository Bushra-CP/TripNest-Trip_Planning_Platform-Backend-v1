import { Request, Response, NextFunction } from "express";
import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";
import { ResponseHandler } from "@/shared/http/responseHandler";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { AppError } from "@/shared/errors/app.error";

import { IAnalyticsService } from "@/interfaces/IServices/admin/analytics/analytics.service.interface";
import { AnalyticsDateRange } from "@/interfaces/IRepository/admin/analytics/analytics.repository.interface";

@injectable()
export class AnalyticsController {
  constructor(
    @inject(TYPES.AnalyticsService)
    private readonly _analyticsService: IAnalyticsService,
  ) {}

  async getAnalytics(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      console.log("AnalyticsController");

      const rangeValue = req.query.range;

      if (Array.isArray(rangeValue)) {
        throw new AppError(STATUS_CODES.BAD_REQUEST, "Invalid date range");
      }

      const range: AnalyticsDateRange =
        rangeValue === undefined ? "30d" : (rangeValue as AnalyticsDateRange);

      const allowedRanges: AnalyticsDateRange[] = ["today", "7d", "30d", "6m", "1y"];

      if (!allowedRanges.includes(range)) {
        throw new AppError(STATUS_CODES.BAD_REQUEST, "Range must be today, 7d, 30d, 6m or 1y");
      }

      const data = await this._analyticsService.getAnalytics(range);

      ResponseHandler.success(res, STATUS_CODES.OK, "Analytics data fetched successfully", data);
    } catch (error) {
      next(error);
    }
  }
}
