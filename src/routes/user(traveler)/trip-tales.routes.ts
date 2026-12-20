import { Router } from "express";
import { inject, injectable } from "inversify";
import { TYPES } from "@/di/types";
import { AuthenticateMiddleware } from "@/middleware/authenticate.middleware";
import { validate } from "@/middleware/validate.middleware";
import { uploadPostMedia } from "@/middleware/multer/post-upload";
import { createPostSchema } from "@/validation/user(traveler)/trip-tales/create-post.validation";
import { TripTalesController } from "@/controller/user(traveler)/trip-tales.controller";
import { AuthorizeMiddleware } from "@/middleware/authorize.middleware";
import { UserRole } from "@/enums/user-role.enum";
import { CommentsController } from "@/controller/user(traveler)/comments.controller";
import { PostReportController } from "@/controller/user(traveler)/post-report.controller";

@injectable()
export class TripTalesRoutes {
  public readonly router: Router;

  constructor(
    @inject(TYPES.TripTalesController)
    private readonly _tripTalesController: TripTalesController,

    @inject(TYPES.AuthenticateMiddleware)
    private readonly _authenticateMiddleware: AuthenticateMiddleware,

    @inject(TYPES.AuthorizeMiddleware)
    private readonly _authorizeMiddleware: AuthorizeMiddleware,

    @inject(TYPES.CommentsController)
    private readonly _commentsController: CommentsController,

    @inject(TYPES.PostReportController)
    private readonly _postReportController: PostReportController,
  ) {
    this.router = Router();

    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    this.router.post(
      "/posts",
      this._authenticateMiddleware.authenticate,
      uploadPostMedia.array("media", 10),
      validate(createPostSchema),
      this._tripTalesController.createPost.bind(this._tripTalesController),
    );

    // My TripTales posts
    this.router.get(
      "/my-posts",
      this._authenticateMiddleware.authenticate,
      this._tripTalesController.getMyPosts.bind(this._tripTalesController),
    );

    // Public feed
    this.router.get(
      "/posts",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripTalesController.getPosts.bind(this._tripTalesController),
    );

    // Get TripTales sidebar data.
    this.router.get(
      "/sidebar",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripTalesController.getSidebarData.bind(this._tripTalesController),
    );

    // Get one published post.
    this.router.get(
      "/posts/:postId",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripTalesController.getPostById.bind(this._tripTalesController),
    );

    // Get one of the authenticated user's posts.
    this.router.get(
      "/my-posts/:postId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripTalesController.getMyPostById.bind(this._tripTalesController),
    );

    // Update one of the authenticated user's posts.
    this.router.put(
      "/my-posts/:postId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      uploadPostMedia.array("media", 10),
      this._tripTalesController.updateMyPost.bind(this._tripTalesController),
    );

    // Delete one of the authenticated user's posts.
    this.router.delete(
      "/my-posts/:postId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripTalesController.deleteMyPost.bind(this._tripTalesController),
    );

    // Like a TripTales post.
    this.router.post(
      "/posts/:postId/like",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripTalesController.likePost.bind(this._tripTalesController),
    );

    // Unlike a TripTales post.
    this.router.delete(
      "/posts/:postId/like",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._tripTalesController.unlikePost.bind(this._tripTalesController),
    );

    // Get users who liked a post.
    this.router.get(
      "/posts/:postId/likes",
      this._authenticateMiddleware.optionalAuthenticate,
      this._tripTalesController.getPostLikes.bind(this._tripTalesController),
    );

    // CREATE COMMENT
    this.router.post(
      "/posts/:postId/comments",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._commentsController.createComment.bind(this._commentsController),
    );

    // CREATE REPLY
    this.router.post(
      "/comments/:commentId/replies",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._commentsController.createReply.bind(this._commentsController),
    );

    // GET COMMENTS
    this.router.get(
      "/posts/:postId/comments",
      this._authenticateMiddleware.optionalAuthenticate,
      this._commentsController.getComments.bind(this._commentsController),
    );

    // UPDATE COMMENT
    this.router.patch(
      "/comments/:commentId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._commentsController.updateComment.bind(this._commentsController),
    );

    // DELETE COMMENT
    this.router.delete(
      "/comments/:commentId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._commentsController.deleteComment.bind(this._commentsController),
    );

    // CREATE POST REPORT
    this.router.post(
      "/posts/:postId/reports",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._postReportController.createReport.bind(this._postReportController),
    );

    // GET MY REPORTS WITH FILTERS AND PAGINATION
    this.router.get(
      "/my-reports",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._postReportController.getMyReports.bind(this._postReportController),
    );

    // GET SINGLE REPORT DETAILS
    this.router.get(
      "/my-reports/:reportId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._postReportController.getReportById.bind(this._postReportController),
    );

    // CANCEL REPORT
    this.router.delete(
      "/my-reports/:reportId",
      this._authenticateMiddleware.authenticate,
      this._authorizeMiddleware.authorize(UserRole.TRAVELER),
      this._postReportController.cancelReport.bind(this._postReportController),
    );
  }
}
