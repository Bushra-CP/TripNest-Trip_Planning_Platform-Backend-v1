import type { TripRequirements, TripStop } from "@/interfaces/trip-planning/trip.interfaces";

import { injectable } from "inversify";

@injectable()
export class TripStateService {
  /**
   * Creates an empty trip state.
   */
  public createEmptyState(): TripRequirements {
    return {
      source: null,
      destinations: [],
      startDate: null,
      totalDays: null,
      numberOfTravelers: null,
      budget: null,
      travelMode: null,
      travelType: null,
      tripType: null,
      preferences: [],
      mustVisitPlaces: [],
      preferredActivities: [],
      excludedPlaces: [],
      excludedActivityTypes: [],
      additionalDetails: [],
    };
  }

  /**
   * Updates the existing trip requirements with
   * the newly extracted requirements.
   *
   * The extraction service is expected to return
   * the complete destination list using conversation
   * context, not just newly mentioned destinations.
   */
  public mergeState(
    currentState: TripRequirements,
    newRequirements: TripRequirements,
    _destinationOrderChanged: boolean = false,
  ): TripRequirements {
    return {
      source: newRequirements.source ?? currentState.source,

      destinations: this.mergeDestinations(currentState.destinations, newRequirements.destinations),

      startDate: newRequirements.startDate ?? currentState.startDate,

      totalDays: newRequirements.totalDays ?? currentState.totalDays,

      numberOfTravelers: newRequirements.numberOfTravelers ?? currentState.numberOfTravelers,

      budget: newRequirements.budget ?? currentState.budget,

      travelMode: newRequirements.travelMode ?? currentState.travelMode,

      travelType:
        newRequirements.travelMode &&
        newRequirements.travelMode.toLowerCase() !== currentState.travelMode?.toLowerCase()
          ? newRequirements.travelType
          : (newRequirements.travelType ?? currentState.travelType),

      tripType: newRequirements.tripType ?? currentState.tripType,

      preferences: this.mergeStringArrays(currentState.preferences, newRequirements.preferences),

      mustVisitPlaces: this.mergeStringArrays(
        currentState.mustVisitPlaces,
        newRequirements.mustVisitPlaces,
      ),

      preferredActivities: this.mergeStringArrays(
        currentState.preferredActivities,
        newRequirements.preferredActivities,
      ),

      excludedPlaces: this.mergeStringArrays(
        currentState.excludedPlaces,
        newRequirements.excludedPlaces,
      ),

      excludedActivityTypes: this.mergeStringArrays(
        currentState.excludedActivityTypes,
        newRequirements.excludedActivityTypes,
      ),

      additionalDetails: this.mergeStringArrays(
        currentState.additionalDetails,
        newRequirements.additionalDetails,
      ),
    };
  }

  /**
   * Updates the destination list.
   *
   * The extraction service returns the complete destination
   * list based on the latest message and conversation history.
   *
   * Therefore:
   * - Destination correction replaces the old destination.
   * - Adding a destination preserves the existing destinations.
   * - Removing a destination removes it from the list.
   * - Reordering uses the newly extracted order.
   *
   * If extraction returns an empty list, preserve the existing
   * destinations because an empty list may mean that the latest
   * message did not contain enough destination information.
   */
  private mergeDestinations(
    currentDestinations: TripStop[],
    newDestinations: TripStop[],
  ): TripStop[] {
    if (!newDestinations || newDestinations.length === 0) {
      return currentDestinations;
    }

    return newDestinations.map((destination) => ({
      name: destination.name.trim(),
      days: destination.days,
    }));
  }

  /**
   * Combines string arrays and removes duplicates.
   */
  private mergeStringArrays(currentValues: string[], newValues: string[]): string[] {
    return [...new Set([...currentValues, ...newValues])];
  }
}
