import { Router } from "express";
import { inject, injectable } from "inversify";

import { TYPES } from "@/di/types";
import { UserRole } from "@/enums/user-role.enum";

import { AuthenticateMiddleware } from "@/middleware/authenticate.middleware";
import { AuthorizeMiddleware } from "@/middleware/authorize.middleware";

import { AdminTripTalesController } from "@/controller/admin/admin-trip-tales.controller";
import { AdminPostReportsController } from "@/controller/admin/admin-post-reports.controller";

@injectable()
export class AdminTripTalesRoutes {
  public readonly router: Router;

  constructor(
    @inject(TYPES.AdminTripTalesController)
    private readonly _adminTripTalesController: AdminTripTalesController,

    @inject(TYPES.AdminPostReportsController)
    private readonly _adminPostReportsController: AdminPostReportsController,

    @inject(TYPES.AuthenticateMiddleware)
    private readonly _authenticateMiddleware: AuthenticateMiddleware,

    @inject(TYPES.AuthorizeMiddleware)
    private readonly _authorizeMiddleware: AuthorizeMiddleware,
  ) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    // ==========================================
    // TRIP TALES MANAGEMENT - SPECIFIC ROUTES
    // ==========================================

    this.router.get(
      "/trip-tales/stats",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.getStats.bind(this._adminTripTalesController),
    );

    this.router.get(
      "/trip-tales",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.getPosts.bind(this._adminTripTalesController),
    );

    // ==========================================
    // POST REPORT MANAGEMENT
    // ==========================================

    this.router.get(
      "/trip-tales/reports/stats",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminPostReportsController.getStats,
    );

    this.router.get(
      "/trip-tales/reports",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminPostReportsController.getReports,
    );

    this.router.get(
      "/trip-tales/reports/:reportId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminPostReportsController.getReportById,
    );

    this.router.patch(
      "/trip-tales/reports/:reportId/status",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminPostReportsController.updateReportStatus,
    );

    // ==========================================
    // TRIP TALES MANAGEMENT - DYNAMIC ROUTES
    // ==========================================

    this.router.get(
      "/trip-tales/:postId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.getPostById.bind(this._adminTripTalesController),
    );

    this.router.patch(
      "/trip-tales/:postId/block",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.blockPost.bind(this._adminTripTalesController),
    );

    this.router.patch(
      "/trip-tales/:postId/unblock",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.unblockPost.bind(this._adminTripTalesController),
    );

    // Export TripTales as CSV
    this.router.get(
      "/trip-tales/export/csv",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.exportPostsCSV.bind(this._adminTripTalesController),
    );

    // Export TripTales as PDF
    this.router.get(
      "/trip-tales/export/pdf",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminTripTalesController.exportPostsPDF.bind(this._adminTripTalesController),
    );

    // Export Post Reports as CSV
    this.router.get(
      "/trip-tales/reports/export/csv",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminPostReportsController.exportReportsCSV.bind(this._adminPostReportsController),
    );

    // Export Post Reports as PDF
    this.router.get(
      "/trip-tales/reports/export/pdf",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.ADMIN),
      this._adminPostReportsController.exportReportsPDF.bind(this._adminPostReportsController),
    );
  }
}
