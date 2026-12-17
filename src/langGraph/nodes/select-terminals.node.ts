import { interrupt } from "@langchain/langgraph";

import type { TripGraphState } from "../trip-graph.state";
import type { ITerminal } from "@/dtos/user(traveler)/travel-planning/fuel-cost/terminal.dto";

interface TerminalSelectionResponse {
  sourceTerminalId: string;
  destinationTerminalId: string;
}

export const selectTerminalsNode = async (state: TripGraphState) => {
  console.log("[Trip Graph] Waiting for terminal selection.");

  const { sourceTerminals, destinationTerminals } = state.terminalSelection;

  // Pause the graph and request the user's terminal selections.
  const selection = interrupt({
    type: "TERMINAL_SELECTION",

    message: "Please select your departure and arrival terminals.",

    source: {
      city: state.transportationSearch.source,
      terminals: sourceTerminals,
    },

    destination: {
      city: state.transportationSearch.destination,
      terminals: destinationTerminals,
    },
  }) as TerminalSelectionResponse;

  // Find the selected terminals from the discovered candidates.
  const selectedSourceTerminal = sourceTerminals.find(
    (terminal: ITerminal) => terminal.googlePlaceId === selection.sourceTerminalId,
  );

  const selectedDestinationTerminal = destinationTerminals.find(
    (terminal: ITerminal) => terminal.googlePlaceId === selection.destinationTerminalId,
  );

  // Validate the selections.
  if (!selectedSourceTerminal || !selectedDestinationTerminal) {
    throw new Error("Invalid terminal selection.");
  }

  console.log("[Trip Graph] Terminal selection completed.");

  // Preserve the confirmed outbound booking.
  // Do not overwrite it when completing a return booking.
  const outboundBooking =
    state.journeyDirection === "OUTBOUND"
      ? {
          source: selectedSourceTerminal.city,
          destination: selectedDestinationTerminal.city,

          selectedSourceTerminal,
          selectedDestinationTerminal,

          modes: state.transportationIntent.modes,

          travelDate: state.transportationSearch.travelDate,
        }
      : state.outboundBooking;

  console.log("[Trip Graph] Outbound booking state:", {
    journeyDirection: state.journeyDirection,
    outboundBooking,
  });

  return {
    terminalSelection: {
      ...state.terminalSelection,

      selectedSourceTerminal,
      selectedDestinationTerminal,

      status: "COMPLETED" as const,
    },

    outboundBooking,
  };
};
