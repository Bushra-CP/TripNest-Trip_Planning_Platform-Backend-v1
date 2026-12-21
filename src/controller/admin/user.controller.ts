import { Request, Response, NextFunction } from "express";
import { inject, injectable } from "inversify";
import { STATUS_CODES } from "../../enums/status.codes.enum";
import { SuccessMessages } from "@/enums/messages.enum";
import {
  ExportUsersRequestDto,
  GetUsersRequestDto,
  UserStatus,
} from "@/dtos/admin/user-management/users.dto";
import { TYPES } from "@/di/types";
import { IUserManagementService } from "@/interfaces/IServices/admin/IUserManagementService";
import { ResponseHandler } from "@/shared/http/responseHandler";

@injectable()
export class UserManagementController {
  constructor(
    @inject(TYPES.UserManagementService)
    private readonly _userManagementService: IUserManagementService,
  ) {}

  /**
   * GET USERS
   *
   * @param {Request} req
   * @param {Response} res
   * @param {NextFunction} next
   * @return {*}  {Promise<void>}
   */

  async getUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query: GetUsersRequestDto = {
        page: Number(req.query.page),
        limit: Number(req.query.limit),
        search: req.query.search as string | undefined,
        status: req.query.status as UserStatus | undefined,
      };

      const data = await this._userManagementService.getUsers(query);

      ResponseHandler.success(res, STATUS_CODES.OK, SuccessMessages.USERS_FETCHED, data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET USER USING ID
   *
   * @param {Request} req
   * @param {Response} res
   * @param {NextFunction} next
   * @return {*}  {Promise<void>}
   */

  async getUserDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await this._userManagementService.getUserDetails(req.params.id as string);

      ResponseHandler.success(res, STATUS_CODES.OK, "", data);
    } catch (error) {
      next(error);
    }
  }

  /**
   * UPDATE USER STATUS
   *
   * @param {Request} req
   * @param {Response} res
   * @param {NextFunction} next
   * @return {*}  {Promise<void>}
   */

  async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await this._userManagementService.updateUserStatus({
        userId: req.params.id as string,
        isActive: req.body.isActive,
      });

      ResponseHandler.success(res, STATUS_CODES.OK, SuccessMessages.USER_STATUS_UPDATED, data);
    } catch (error) {
      next(error);
    }
  }

  async exportUsersCSV(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query: ExportUsersRequestDto = {
        search: req.query.search as string | undefined,
        status: req.query.status as UserStatus | undefined,
      };

      const csv = await this._userManagementService.exportUsersCSV(query);

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="users.csv"');

      res.status(STATUS_CODES.OK).send("\uFEFF" + csv);
    } catch (error) {
      next(error);
    }
  }

  async exportUsersPDF(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query: ExportUsersRequestDto = {
        search: req.query.search as string | undefined,
        status: req.query.status as UserStatus | undefined,
      };

      const pdf = await this._userManagementService.exportUsersPDF(query);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'attachment; filename="users.pdf"');

      res.status(STATUS_CODES.OK).send(pdf);
    } catch (error) {
      next(error);
    }
  }
}
