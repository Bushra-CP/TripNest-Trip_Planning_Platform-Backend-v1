import { injectable } from "inversify";

import type { TripRequirements } from "@/interfaces/trip-planning/trip.interfaces";

export interface TransportationDateResult {
  isValid: boolean;
  travelDate: string | null;
  errorMessage: string | null;
}

@injectable()
export class TripDateService {
  /**
   * Converts relative dates into actual YYYY-MM-DD dates.
   */
  public resolveStartDate(requirements: TripRequirements): TripRequirements {
    if (!requirements.startDate) {
      return requirements;
    }

    return {
      ...requirements,
      startDate: this.resolveDate(requirements.startDate),
    };
  }

  /**
   * Extracts a date phrase from a complete user message.
   *
   * Examples:
   * "On 20th December" -> "20th December"
   * "December 20, 2027" -> "December 20, 2027"
   * "Tomorrow" -> "Tomorrow"
   * "Next Friday" -> "Next Friday"
   */
  public extractTransportationDate(userMessage: string): string | null {
    const month =
      "(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)";

    const weekday = "(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)";

    const datePattern = new RegExp(
      String.raw`\b(day after tomorrow|tomorrow|yesterday|today|(?:next\s+|this\s+)?${weekday}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}(?:\s*(?:st|nd|rd|th))?\s+${month}(?:\s+\d{4})?|${month}\s+\d{1,2}(?:,?\s+\d{4})?)\b`,
      "i",
    );

    const match = userMessage.match(datePattern);

    return match?.[0] ?? null;
  }

  /**
   * Validates and normalizes transportation travel dates.
   *
   * Rules:
   * 1. Preserve an explicitly mentioned year.
   * 2. Use the current year when no year is mentioned.
   * 3. Reject dates that have already passed.
   * 4. Support natural-language and relative dates.
   */
  public validateTransportationDate(dateValue: string): TransportationDateResult {
    const normalizedDate = dateValue.trim();

    const hasExplicitYear = /\b(19|20)\d{2}\b/.test(normalizedDate);

    const resolvedDate = this.resolveDate(normalizedDate);

    const isRelativeDate =
      /^(today|tomorrow|day after tomorrow|yesterday)$/i.test(normalizedDate) ||
      /^(next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i.test(
        normalizedDate,
      );

    const parsedDate = this.parseDate(resolvedDate);

    if (!parsedDate) {
      return {
        isValid: false,
        travelDate: null,
        errorMessage: "I couldn't understand the travel date. Please provide a valid date.",
      };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // eslint-disable-next-line prefer-const
    let { year, month, day } = parsedDate;

    // Use the current year when the user doesn't mention a year.
    if (!hasExplicitYear && !isRelativeDate) {
      year = today.getFullYear();
    }

    let travelDate = new Date(year, month - 1, day);

    // Validate the calendar date.
    if (
      travelDate.getFullYear() !== year ||
      travelDate.getMonth() !== month - 1 ||
      travelDate.getDate() !== day
    ) {
      return {
        isValid: false,
        travelDate: null,
        errorMessage: "The date you provided is invalid. Please enter a valid travel date.",
      };
    }

    travelDate.setHours(0, 0, 0, 0);

    // If no year was provided and the date has passed,
    // automatically consider the next year.
    if (!hasExplicitYear && !isRelativeDate && travelDate < today) {
      year += 1;
      travelDate = new Date(year, month - 1, day);
    }

    // Reject explicitly provided dates that are in the past.
    if (travelDate < today) {
      const formattedDate = travelDate.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      return {
        isValid: false,
        travelDate: null,
        errorMessage: `${formattedDate} has already passed. Please provide a future travel date.`,
      };
    }

    return {
      isValid: true,
      travelDate: this.formatDate(travelDate),
      errorMessage: null,
    };
  }

  /**
   * Parses different date formats into year, month and day.
   */
  private parseDate(dateValue: string): { year: number; month: number; day: number } | null {
    const normalizedDate = dateValue.trim().toLowerCase();

    const isoMatch = normalizedDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

    if (isoMatch) {
      return {
        year: Number(isoMatch[1]),
        month: Number(isoMatch[2]),
        day: Number(isoMatch[3]),
      };
    }

    const months: Record<string, number> = {
      january: 1,
      jan: 1,
      february: 2,
      feb: 2,
      march: 3,
      mar: 3,
      april: 4,
      apr: 4,
      may: 5,
      june: 6,
      jun: 6,
      july: 7,
      jul: 7,
      august: 8,
      aug: 8,
      september: 9,
      sep: 9,
      sept: 9,
      october: 10,
      oct: 10,
      november: 11,
      nov: 11,
      december: 12,
      dec: 12,
    };

    const cleanedDate = normalizedDate
      .replace(/(\d+)\s*(st|nd|rd|th)\b/g, "$1")
      .replace(/,/g, "")
      .replace(/\s+/g, " ")
      .trim();

    // Format: 24 December 2026 / 24 Dec 2026 / 24 December
    let match = cleanedDate.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/);

    if (match && match[2]) {
      const month = months[match[2]];

      if (!month) {
        return null;
      }

      return {
        day: Number(match[1]),
        month,
        year: match[3] ? Number(match[3]) : new Date().getFullYear(),
      };
    }

    // Format: December 24 2026 / December 24
    match = cleanedDate.match(/^([a-z]+)\s+(\d{1,2})(?:\s+(\d{4}))?$/);

    if (match && match[1]) {
      const month = months[match[1]];

      if (!month) {
        return null;
      }

      return {
        day: Number(match[2]),
        month,
        year: match[3] ? Number(match[3]) : new Date().getFullYear(),
      };
    }

    return null;
  }

  /**
   * Resolves relative dates and weekdays.
   */
  private resolveDate(dateValue: string): string {
    const normalizedDate = dateValue.trim().toLowerCase();

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    if (normalizedDate === "today") {
      return this.formatDate(today);
    }

    if (normalizedDate === "tomorrow") {
      today.setDate(today.getDate() + 1);

      return this.formatDate(today);
    }

    if (normalizedDate === "day after tomorrow") {
      today.setDate(today.getDate() + 2);

      return this.formatDate(today);
    }

    if (normalizedDate === "yesterday") {
      today.setDate(today.getDate() - 1);

      return this.formatDate(today);
    }

    const weekdayDate = this.resolveWeekday(normalizedDate);

    if (weekdayDate) {
      return this.formatDate(weekdayDate);
    }

    return dateValue;
  }

  /**
   * Resolves weekday names into actual dates.
   */
  private resolveWeekday(dateValue: string): Date | null {
    const weekdays: Record<string, number> = {
      sunday: 0,
      monday: 1,
      tuesday: 2,
      wednesday: 3,
      thursday: 4,
      friday: 5,
      saturday: 6,
    };

    let weekdayName = dateValue;

    if (dateValue.startsWith("next ")) {
      weekdayName = dateValue.replace("next ", "");
    } else if (dateValue.startsWith("this ")) {
      weekdayName = dateValue.replace("this ", "");
    }

    const targetDay = weekdays[weekdayName];

    if (targetDay === undefined) {
      return null;
    }

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const currentDay = today.getDay();

    let daysToAdd = targetDay - currentDay;

    if (dateValue.startsWith("next ") && daysToAdd <= 0) {
      daysToAdd += 7;
    }

    if (dateValue.startsWith("this ") && daysToAdd < 0) {
      daysToAdd += 7;
    }

    if (!dateValue.startsWith("next ") && !dateValue.startsWith("this ") && daysToAdd < 0) {
      daysToAdd += 7;
    }

    const result = new Date(today);

    result.setDate(result.getDate() + daysToAdd);

    return result;
  }

  /**
   * Formats a Date into YYYY-MM-DD.
   */
  private formatDate(date: Date): string {
    const year = date.getFullYear();

    const month = String(date.getMonth() + 1).padStart(2, "0");

    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }
}
