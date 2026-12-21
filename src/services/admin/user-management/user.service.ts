import { TYPES } from "@/di/types";
import {
  ExportUsersRequestDto,
  GetUsersRequestDto,
  GetUsersResponseDto,
  UpdateUserStatusDto,
  UserProfile,
} from "@/dtos/admin/user-management/users.dto";
import { ErrorMessages } from "@/enums/messages.enum";
import { STATUS_CODES } from "@/enums/status.codes.enum";

import { IAdminUserRepository } from "@/interfaces/IRepository/admin/user-management/IAdminUserRepository";
import { IAuthRepository } from "@/interfaces/IRepository/auth/IAuth.repository";
import { ITravelerProfileRepository } from "@/interfaces/IRepository/user(traveler)/profile/ITravelerProfileRepository";
import { IUserManagementService } from "@/interfaces/IServices/admin/IUserManagementService";
import { UserMapper } from "@/mapper/users.mapper";
import { AppError } from "@/shared/errors/app.error";
import { inject } from "inversify";
import { UserProfileMapper } from "@/mapper/user-profile.mapper";
import { ITripRepository } from "@/interfaces/IRepository/user(traveler)/trip-planning/trip.repository.interface";
import {
  ExportColumn,
  ExportRow,
  generateCSV,
  generatePDF,
} from "@/shared/utils/export-file.utils";

export class UserManagementService implements IUserManagementService {
  constructor(
    @inject(TYPES.AuthRepository)
    private readonly _authRepository: IAuthRepository,

    @inject(TYPES.TravelerProfileRepository)
    private readonly _travelerProfileRepository: ITravelerProfileRepository,

    @inject(TYPES.UserManagementRepository)
    private readonly _userManagementRepository: IAdminUserRepository,

    @inject(TYPES.TripRepository)
    private readonly _tripRepository: ITripRepository,
  ) {}

  /*-----------------------
  GET USERS
  ------------------------*/
  async getUsers(query: GetUsersRequestDto): Promise<GetUsersResponseDto> {
    const result = await this._userManagementRepository.getUsers(query);

    return {
      data: result.users.map(UserMapper.toUserResponse),

      pagination: {
        page: result.page,

        limit: result.limit,

        totalItems: result.totalItems,

        totalPages: result.totalPages,
      },
    };
  }

  /*-----------------------
  GET USER USING ID
  ------------------------*/
  async getUserDetails(userId: string): Promise<UserProfile> {
    const userProfile = await this._travelerProfileRepository.findByUserId(userId);

    const tripCount = (await this._tripRepository.findByUserId(userId)).length;
    console.log(tripCount);

    if (!userProfile) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.PROFILE_NOT_FOUND);
    }

    return UserProfileMapper.toUserProfileDto(userProfile, tripCount);
  }

  /*-----------------------
  UPDATE USER STATUS 
  ------------------------*/
  async updateUserStatus(payload: UpdateUserStatusDto): Promise<UpdateUserStatusDto> {
    const user = await this._authRepository.updateById(payload.userId, {
      isActive: payload.isActive,
    });

    if (!user) {
      throw new AppError(STATUS_CODES.NOT_FOUND, ErrorMessages.USER_NOT_FOUND);
    }

    return {
      userId: user._id.toString(),
      isActive: user.isActive,
    };
  }

  private readonly exportColumns: ExportColumn[] = [
    { header: "Name", key: "fullName" },
    { header: "Email", key: "email" },
    { header: "Phone", key: "phone" },
    { header: "Role", key: "role" },
    { header: "Status", key: "status" },
    { header: "Joined Date", key: "createdAt" },
  ];

  private async getExportRows(query: ExportUsersRequestDto): Promise<ExportRow[]> {
    const users = await this._userManagementRepository.getUsersForExport(query);

    return users.map((user) => ({
      fullName: user.fullName || "N/A",
      email: user.email,
      phone: user.phone || "N/A",
      role: user.role,
      status: user.isActive ? "Active" : "Blocked",
      createdAt: user.createdAt,
    }));
  }

  async exportUsersCSV(query: ExportUsersRequestDto): Promise<string> {
    const rows = await this.getExportRows(query);

    return generateCSV(this.exportColumns, rows);
  }

  async exportUsersPDF(query: ExportUsersRequestDto): Promise<Buffer> {
    const rows = await this.getExportRows(query);

    return generatePDF("User Management Report", this.exportColumns, rows);
  }
}
