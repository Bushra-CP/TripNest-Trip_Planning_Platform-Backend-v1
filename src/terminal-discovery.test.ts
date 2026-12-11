import "reflect-metadata";
import { TerminalDiscoveryService } from "./services/user(traveler)/trip-planning/trip-cost/public-transport/terminal-discovery.service";

async function testTerminalDiscovery() {
  const service = new TerminalDiscoveryService();

  const result = await service.discoverTerminals({
    source: "Palakkad",
    destination: "Mumbai",
    modes: ["FLIGHT", "TRAIN", "BUS"],
  });

  console.log("\n========== TERMINAL DISCOVERY RESULT ==========\n");

  console.log("SOURCE TERMINALS:");
  console.dir(result.source, { depth: null });

  console.log("\nDESTINATION TERMINALS:");
  console.dir(result.destination, { depth: null });
}

testTerminalDiscovery().catch((error) => {
  console.error("Terminal discovery test failed:", error);
});
