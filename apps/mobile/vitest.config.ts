import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** For logic without React Native in it. Screens are checked in the running app. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
