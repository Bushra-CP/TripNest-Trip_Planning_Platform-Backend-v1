import axios from "axios";
import { injectable } from "inversify";

import {
  IYaanmitraPlace,
  IYaanmitraPlacesResponse,
  IYaanmitraResponse,
  IYaanmitraSearchParams,
  IYaanmitraService,
} from "@/interfaces/IServices/user(traveler)/trip-planning/trip-cost/yaanmitra.service.interface";

import { AppError } from "@/shared/errors/app.error";
import { STATUS_CODES } from "@/enums/status.codes.enum";
import { ErrorMessages } from "@/enums/messages.enum";

@injectable()
export class YaanmitraService implements IYaanmitraService {
  private readonly _baseUrl = "https://yaanmitra.in/api/public/v1";

  /**
   * Search for places using their names.
   * Returns matching places with their Yaanmitra IDs.
   */
  async searchPlaces(query: string): Promise<IYaanmitraPlace[]> {
    try {
      const response = await axios.get<IYaanmitraPlacesResponse>(`${this._baseUrl}/places`, {
        params: { q: query },
        headers: { Accept: "application/json" },
        timeout: 10000,
      });

      return response.data.places;
    } catch (error) {
      this.handleApiError(error);
    }
  }

  /**
   * Search for public transportation routes
   * between two Yaanmitra place IDs.
   */
  async searchRoutes(params: IYaanmitraSearchParams): Promise<IYaanmitraResponse> {
    const { from, to, date, passengers } = params;

    try {
      const response = await axios.get<IYaanmitraResponse>(
        `${this._baseUrl}/routes/${encodeURIComponent(from)}/${encodeURIComponent(to)}`,
        {
          params: {
            ...(date && { date }),
            passengers,
          },
          headers: { Accept: "application/json" },
          timeout: 10000,
        },
      );

      console.log(
        "[Public Transport] Detailed Yaanmitra modes:",
        JSON.stringify(response.data.modes, null, 2),
      );

      return response.data;
    } catch (error) {
      this.handleApiError(error);
    }
  }

  private handleApiError(error: unknown): never {
    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNABORTED" || !error.response) {
        throw new AppError(
          STATUS_CODES.SERVICE_UNAVAILABLE,
          ErrorMessages.YAANMITRA_SERVICE_UNAVAILABLE,
        );
      }

      throw new AppError(STATUS_CODES.BAD_GATEWAY, ErrorMessages.YAANMITRA_API_ERROR);
    }

    throw error;
  }
}
