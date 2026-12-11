import axios from "axios";

const BASE_URL = "https://yaanmitra.in/api/public/v1";

async function testTerminalDiscovery() {
  const locations = ["Palakkad", "Delhi", "Mumbai", "Kochi"];

  for (const location of locations) {
    try {
      console.log("\n==================================");
      console.log(`SEARCHING: ${location}`);
      console.log("==================================");

      const response = await axios.get(`${BASE_URL}/places`, {
        params: {
          q: location,
        },
        headers: {
          Accept: "application/json",
        },
        timeout: 10000,
      });

      console.log(JSON.stringify(response.data, null, 2));
    } catch (error) {
      console.error(`Failed to search ${location}:`, error);
    }
  }
}

testTerminalDiscovery();
