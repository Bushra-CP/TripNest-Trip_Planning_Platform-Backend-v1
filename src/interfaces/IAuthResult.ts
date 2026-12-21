import { UserRole } from "../enums/user-role.enum";

export interface IAuthResult {
  user: {
    userId: string;
    fullName: string;
    email: string;
    role: UserRole;
    profileImage?: string;
    provider: string;
  };

  accessToken: string;

  refreshToken: string;

  message: string;
}
