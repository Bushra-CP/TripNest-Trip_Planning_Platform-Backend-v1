export const TYPES = {
  /* ==============================
   * SHARED SERVICES (INTEGRATIONS)
   * ============================== */
  JwtService: Symbol.for("JwtService"),
  MailService: Symbol.for("MailService"),
  OtpService: Symbol.for("OtpService"),
  PasswordService: Symbol.for("PasswordService"),
  GoogleService: Symbol.for("GoogleService"),
  S3Service: Symbol.for("S3Service"),
  UUIDUtil: Symbol.for("UUIDUtil"),

  /* ==============================
   * OTP
   * ============================== */
  OtpRepository: Symbol.for("OtpRepository"),

  /* ==============================
   * DATABASE
   * ============================== */
  DatabaseService: Symbol.for("DatabaseService"),

  /* ==============================
   * LOGGER
   * ============================== */
  Logger: Symbol.for("Logger"),

  /* ==============================
   * MIDDLEWARE
   * ============================== */

  ErrorMiddleware: Symbol.for("ErrorMiddleware"),
  AuthenticateMiddleware: Symbol.for("AuthenticateMiddleware"),
  AuthorizeMiddleware: Symbol.for("AuthorizeMiddleware"),

  /* ==============================
   * AUTH
   * ============================== */
  AuthRepository: Symbol.for("AuthRepository"),
  AuthService: Symbol.for("AuthService"),
  AuthController: Symbol.for("AuthController"),
  AuthRoutes: Symbol.for("AuthRoutes"),

  /* ==============================
   * TRAVELER PROFILE/REGISTER
   * ============================== */
  UserRepository: Symbol.for("UserRepository"),
  TravelerProfileRepository: Symbol.for("TravelerProfileRepository"),
  TravelerProfileService: Symbol.for("TravelerProfileService"),
  TravelerProfileController: Symbol.for("TravelerProfileController"),
  TravelerProfileRoutes: Symbol.for("TravelerProfileRoutes"),

  /* ==============================
   * ADMIN/USER MANAGEMENT
   * ============================== */
  UserManagementRepository: Symbol.for("UserManagementRepository"),
  UserManagementService: Symbol.for("UserManagementService"),
  UserManagementController: Symbol.for("UserManagementController"),
  UserManagementRoutes: Symbol.for("UserManagementRoutes"),

  /* ==============================
   * TRIP PLANNING
   * ============================== */
  RoomRepository: Symbol.for("RoomRepository"),
  RoomService: Symbol.for("RoomService"),
  RoomController: Symbol.for("RoomController"),
  MessageRepository: Symbol.for("MessageRepository"),
  MessageService: Symbol.for("MessageService"),
  MessageController: Symbol.for("MessageController"),
  TripPlanningRoutes: Symbol.for("TripPlanningRoutes"),
  TripRequirementsRepository: Symbol.for("TripRequirementsRepository"),
  TripRouteRepository: Symbol.for("TripRouteRepository"),
  TripRepository: Symbol.for("TripRepository"),
  TripService: Symbol.for("TripService"),
  TripRequirementsService: Symbol.for("TripRequirementsService"),
  TripRouteService: Symbol.for("TripRouteService"),
  TripController: Symbol.for("TripController"),
  VehicleRepository: Symbol.for("VehicleRepository"),
  TripVehicleRepository: Symbol.for("TripVehicleRepository"),
  VehicleService: Symbol.for("VehicleService"),
  VehicleController: Symbol.for("VehicleController"),
  MemberRepository: Symbol.for("MemberRepository"),
  MemberService: Symbol.for("MemberService"),
  MemberController: Symbol.for("MemberController"),
  TripVehicleService: Symbol.for("TripVehicleService"),
  TripVehicleController: Symbol.for("TripVehicleController"),

  /* ==============================
   * TRIP COST
   * ============================== */
  FuelPriceService: Symbol.for("FuelPriceService"),
  TripCostService: Symbol.for("TripCostService"),
  EVChargingPriceService: Symbol.for("EVChargingPriceService"),
  TripCostController: Symbol.for("TripCostController"),
  YaanmitraService: Symbol.for("YaanmitraService"),
  PublicTransportService: Symbol.for("PublicTransportService"),
  PublicTransportController: Symbol.for("PublicTransportController"),
  TripExpenseRepository: Symbol.for("TripExpenseRepository"),
  TripExpenseService: Symbol.for("TripExpenseService"),
  TripExpenseController: Symbol.for("TripExpenseController"),
  ExpenseSettlementRepository: Symbol.for("ExpenseSettlementRepository"),
  ExpenseSettlementService: Symbol.for("ExpenseSettlementService"),
  ExpenseSettlementController: Symbol.for("ExpenseSettlementController"),

  TransportationIntentService: Symbol.for("TransportationIntentService"),
  TerminalDiscoveryService: Symbol.for("TerminalDiscoveryService"),

  /* ==============================
   * SOCKET
   * ============================== */
  ChatSocket: Symbol.for("ChatSocket"),
  TripTalesSocket: Symbol.for("TripTalesSocket"),

  /* ==============================
   * AI PLANNING
   * ============================== */
  AIPlanningService: Symbol.for("AIPlanningService"),
  TripExtractionService: Symbol.for("TripExtractionService"),
  TripStateService: Symbol.for("TripStateService"),
  TripDateService: Symbol.for("TripDateService"),
  RoutePlanningService: Symbol.for("RoutePlanningService"),
  TravelModeMapper: Symbol.for("TravelModeMapper"),
  TripChangeDetectorService: Symbol.for("TripChangeDetectorService"),
  TripGraphService: Symbol.for("TripGraphService"),
  RouteRequestService: Symbol.for("RouteRequestService"),
  AIPlanningController: Symbol.for("AIPlanningController"),
  KnowledgeQueryClassifierService: Symbol.for("KnowledgeQueryClassifierService"),
  KnowledgeSourceService: Symbol.for("KnowledgeSourceService"),

  /* ==============================
   * ITINERARY
   * ============================== */
  ItineraryIntentService: Symbol.for("ItineraryIntentService"),
  ItineraryChunkRepository: Symbol.for("ItineraryChunkRepository"),
  ItineraryVectorSearchService: Symbol.for("ItineraryVectorSearchService"),
  ItineraryTemplateRepository: Symbol.for("ItineraryTemplateRepository"),
  ItineraryTemplateRetrievalService: Symbol.for("ItineraryTemplateRetrievalService"),
  ItineraryGenerationService: Symbol.for("ItineraryGenerationService"),
  ItineraryRepository: Symbol.for("ItineraryRepository"),
  ItineraryService: Symbol.for("ItineraryService"),
  ItineraryIngestionService: Symbol.for("ItineraryIngestionService"),
  ItineraryIngestionQueue: Symbol.for("ItineraryIngestionQueue"),
  ItineraryIngestionWorker: Symbol.for("ItineraryIngestionWorker"),
  ItineraryModificationValidationService: Symbol.for("ItineraryModificationValidationService"),
  ItineraryModificationFeasibilityService: Symbol.for("ItineraryModificationFeasibilityService"),
  ItineraryScheduleService: Symbol.for("ItineraryScheduleService"),
  ItineraryTravelTimeService: Symbol.for("ItineraryTravelTimeService"),
  ItineraryModificationBuilderService: Symbol.for("ItineraryModificationBuilderService"),
  AttractionOperatingHoursService: Symbol.for("AttractionOperatingHoursService"),
  AttractionOperatingHoursSearchService: Symbol.for("AttractionOperatingHoursSearchService"),

  /* ==============================
   * RAG
   * ============================== */
  DocumentTextExtractionService: Symbol.for("DocumentTextExtractionService"),
  DocumentChunkingService: Symbol.for("DocumentChunkingService"),
  DocumentEmbeddingService: Symbol.for("DocumentEmbeddingService"),
  KnowledgeEmbeddingService: Symbol.for("KnowledgeEmbeddingService"),
  KnowledgeDocumentRepository: Symbol.for("KnowledgeDocumentRepository"),
  KnowledgeChunkRepository: Symbol.for("KnowledgeChunkRepository"),
  KnowledgeIngestionService: Symbol.for("KnowledgeIngestionService"),
  KnowledgeVectorSearchService: Symbol.for("KnowledgeVectorSearchService"),
  ChunkMetadataExtractionService: Symbol.for("ChunkMetadataExtractionService"),
  DocumentHashService: Symbol.for("DocumentHashService"),
  BatchProcessingService: Symbol.for("BatchProcessingService"),
  RetryService: Symbol.for("RetryService"),
  KnowledgeIngestionWorker: Symbol.for("KnowledgeIngestionWorker"),
  KnowledgeDocumentUploadService: Symbol.for("KnowledgeDocumentUploadService"),
  KnowledgeDocumentManagementService: Symbol.for("KnowledgeDocumentManagementService"),
  KnowledgeIngestionQueue: Symbol.for("KnowledgeIngestionQueue"),
  KnowledgeDocumentController: Symbol.for("KnowledgeDocumentController"),
  KnowledgeDocumentRoutes: Symbol.for("KnowledgeDocumentRoutes"),
  KnowledgeSufficiencyService: Symbol.for("KnowledgeSufficiencyService"),
  KnowledgeAcquisitionService: Symbol.for("KnowledgeAcquisitionService"),

  /* ==============================
   * TripTales
   * ============================== */
  PostRepository: Symbol.for("PostRepository"),
  PostService: Symbol.for("PostService"),
  TripTalesController: Symbol.for("TripTalesController"),
  TripTalesRoutes: Symbol.for("TripTalesRoutes"),
  TripTalesRagService: Symbol.for("TripTalesRagService"),
  TripTalesMediaUnderstandingService: Symbol.for("TripTalesMediaUnderstandingService"),
  TripTalesRepository: Symbol.for("TripTalesRepository"),
  AdminTripTalesService: Symbol.for("AdminTripTalesService"),
  AdminTripTalesController: Symbol.for("AdminTripTalesController"),
  AdminTripTalesRoutes: Symbol.for("AdminTripTalesRoutes"),
  LikesRepository: Symbol.for("LikesRepository"),
  LikesService: Symbol.for("LikesService"),
  CommentsRepository: Symbol.for("CommentsRepository"),
  CommentsService: Symbol.for("CommentsService"),
  CommentsController: Symbol.for("CommentsController"),
  PostReportRepository: Symbol.for("PostReportRepository"),
  PostReportService: Symbol.for("PostReportService"),
  PostReportController: Symbol.for("PostReportController"),
  AdminPostReportsRepository: Symbol.for("AdminPostReportsRepository"),
  AdminPostReportsService: Symbol.for("AdminPostReportsService"),
  AdminPostReportsController: Symbol.for("AdminPostReportsController"),
  AdminPostReportsRoutes: Symbol.for("AdminPostReportsRoutes"),

  /* ==============================
   * Admin Dashboard
   * ============================== */
  DashboardRepository: Symbol.for("DashboardRepository"),
  DashboardService: Symbol.for("DashboardService"),
  DashboardController: Symbol.for("DashboardController"),
  DashboardRoutes: Symbol.for("DashboardRoutes"),
  AnalyticsRepository: Symbol.for("AnalyticsRepository"),
  AnalyticsService: Symbol.for("AnalyticsService"),
  AnalyticsController: Symbol.for("AnalyticsController"),
  AnalyticsRoutes: Symbol.for("AnalyticsRoutes"),
} as const;
