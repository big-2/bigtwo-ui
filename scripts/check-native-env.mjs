/** An app that ships with a local or missing server address can only be fixed by a store update. */
import { loadEnv } from "vite";

const env = loadEnv("production", process.cwd(), "VITE_");
const wrong = [
    ["VITE_API_URL", "https://"],
    ["VITE_WS_URL", "wss://"],
].filter(([name, scheme]) => !env[name]?.startsWith(scheme) || env[name].includes("your-backend-url"));

if (wrong.length > 0) {
    for (const [name, scheme] of wrong) {
        console.error(`${name} must be the address of the live server, starting with ${scheme}`);
    }
    console.error("To build against a local server instead: npm run build && npx cap sync");
    process.exit(1);
}
