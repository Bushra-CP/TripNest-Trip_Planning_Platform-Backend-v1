import {
  ITerminalDiscoveryRequest,
  ITerminalDiscoveryResponse,
} from "../../../../../dtos/user(traveler)/travel-planning/fuel-cost/terminal.dto";

export interface ITerminalDiscoveryService {
  discoverTerminals(request: ITerminalDiscoveryRequest): Promise<ITerminalDiscoveryResponse>;
}
