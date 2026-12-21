import { Router } from "express";
import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";
import { AnalyticsController } from "@/controller/admin/analytics.controller";
import { AuthenticateMiddleware } from "@/middleware/authenticate.middleware";
import { AuthorizeMiddleware } from "@/middleware/authorize.middleware";
import { UserRole } from "@/enums/user-role.enum";

@injectable()
export class AnalyticsRoutes {
  public router: Router;

  constructor(
    @inject(TYPES.AnalyticsController)
    private readonly _analyticsController: AnalyticsController,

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
      "/analytics",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._analyticsController.getAnalytics.bind(this._analyticsController),
    );
  }
}
