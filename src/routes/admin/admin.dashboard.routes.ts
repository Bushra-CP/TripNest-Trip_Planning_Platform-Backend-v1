import { Router } from "express";
import { inject, injectable } from "inversify";
import { TYPES } from "@/di/types";
import { UserRole } from "@/enums/user-role.enum";
import { DashboardController } from "@/controller/admin/dashboard.controller";
import { AuthenticateMiddleware } from "@/middleware/authenticate.middleware";
import { AuthorizeMiddleware } from "@/middleware/authorize.middleware";

@injectable()
export class DashboardRoutes {
  public readonly router: Router;

  constructor(
    @inject(TYPES.DashboardController)
    private readonly _dashboardController: DashboardController,

    @inject(TYPES.AuthenticateMiddleware)
    private readonly _authenticateMiddleware: AuthenticateMiddleware,

    @inject(TYPES.AuthorizeMiddleware)
    private readonly _authorizeMiddleware: AuthorizeMiddleware,
  ) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    this.router.get(
      "/dashboard",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._dashboardController.getDashboardData.bind(this._dashboardController),
    );
  }
}
