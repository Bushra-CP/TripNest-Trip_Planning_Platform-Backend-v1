import { TransportationIntentService } from "./services/user(traveler)/trip-planning/trip-cost/public-transport/transportation-intent.service";

const service = new TransportationIntentService();

const testMessages = [
  "Show me the available trains to Delhi.",
  "I want to see flights from Kochi to Bangalore.",
  "Show me both train and flight options.",
  "What public transportation is available to Munnar?",
  "We will travel by train.",
  "I prefer travelling by flight.",
  "How many days should I plan for my trip?",
];

async function runTests() {
  for (const message of testMessages) {
    console.log("\n--------------------------------");
    console.log("User:", message);

    const result = await service.detectIntent(message);

    console.log("Detected intent:", result.intent);
    console.log("Detected modes:", result.modes);
  }
}

runTests().catch(console.error);
