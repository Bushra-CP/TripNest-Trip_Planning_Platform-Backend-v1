import "reflect-metadata";
import express from "express";
import cors from "cors";
import { notFoundMiddleware } from "../middleware/notfound.middleware";
import { ErrorMiddleware } from "../middleware/error.middleware";
import { container } from "../di/index";
import { TYPES } from "../di/types";
import { TravelerProfileRoutes } from "../routes/user(traveler)/traveler-profile.routes";
import { AuthRoutes } from "../routes/auth/auth.routes";
import cookieParser from "cookie-parser";
import { UserManagementRoutes } from "@/routes/admin/admin.routes";
import { env } from "@/config/env";
import { TripPlanningRoutes } from "@/routes/user(traveler)/trip-planning.routes";
import { KnowledgeDocumentRoutes } from "@/routes/admin/knowledge-document.routes";
import { TripTalesRoutes } from "@/routes/user(traveler)/trip-tales.routes";
import { AdminTripTalesRoutes } from "@/routes/admin/admin-trip-tales.routes";
import { DashboardRoutes } from "@/routes/admin/admin.dashboard.routes";
import { AnalyticsRoutes } from "@/routes/admin/analytics.routes";

const app = express();

const travelerProfileRoutes = container.get<TravelerProfileRoutes>(TYPES.TravelerProfileRoutes);

const authRoute = container.get<AuthRoutes>(TYPES.AuthRoutes);

const userManagementRoute = container.get<UserManagementRoutes>(TYPES.UserManagementRoutes);

const knowledgeDocumentRoutes = container.get<KnowledgeDocumentRoutes>(
  TYPES.KnowledgeDocumentRoutes,
);

const tripPlanningRoute = container.get<TripPlanningRoutes>(TYPES.TripPlanningRoutes);

const tripTalesRoute = container.get<TripTalesRoutes>(TYPES.TripTalesRoutes);

const adminTripTalesRoute = container.get<AdminTripTalesRoutes>(TYPES.AdminTripTalesRoutes);

const dashboardRoutes = container.get<DashboardRoutes>(TYPES.DashboardRoutes);

const analyticsRoutes = container.get<AnalyticsRoutes>(TYPES.AnalyticsRoutes);

const errorMiddleware = container.get<ErrorMiddleware>(TYPES.ErrorMiddleware);

app.use(
  cors({
    origin: `${env.CLIENT_URL}`,
    credentials: true,
  }),
);

app.use(cookieParser());

app.use(express.json());

app.use("/", travelerProfileRoutes.router);
app.use("/", authRoute.router);
app.use("/trip-planning", tripPlanningRoute.router);
app.use("/trip-tales", tripTalesRoute.router);
app.use("/admin", userManagementRoute.router);
app.use("/admin", knowledgeDocumentRoutes.router);
app.use("/admin", adminTripTalesRoute.router);
app.use("/admin", dashboardRoutes.router);
app.use("/admin", analyticsRoutes.router);
// Route not found
app.use(notFoundMiddleware);

// Error handler
app.use(errorMiddleware.handle.bind(errorMiddleware));

export default app;
