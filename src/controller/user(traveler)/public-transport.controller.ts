import { TYPES } from "@/di/types";
import { ErrorMessages, SuccessMessages } from "@/enums/messages.enum";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { IPublicTransportService } from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/public-transport.service.interface";
import { ResponseHandler } from "@/shared/http/responseHandler";
import { NextFunction, Request, Response } from "express";

import { inject, injectable } from "inversify";

@injectable()
export class PublicTransportController {
  constructor(
    @inject(TYPES.PublicTransportService)
    private readonly _publicTransportService: IPublicTransportService,
  ) {}

  async getPublicTransportOptions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { tripId } = req.params;

      if (typeof tripId !== "string" || !tripId.trim()) {
        ResponseHandler.error(res, STATUS_CODES.BAD_REQUEST, ErrorMessages.TRIP_ID_IS_REQUIRED);
        return;
      }

      const options = await this._publicTransportService.getPublicTransportOptions(tripId);

      ResponseHandler.success(
        res,
        STATUS_CODES.OK,
        SuccessMessages.PUBLIC_TRANSPORT_OPTIONS_FETCHED,
        options,
      );
    } catch (error) {
      next(error);
    }
  }
}
