/** Settings come from environment variables; the defaults suit local development. */
export const config = {
  /** Every network interface, so a phone on the same Wi-Fi can connect. */
  host: process.env.HOST ?? "0.0.0.0",
  port: Number(process.env.PORT ?? 3000),
  /** Where the web version of the app runs. Separate several with commas. */
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:8081").split(","),
  databaseUrl: process.env.DATABASE_URL ?? "postgres://localhost:5432/initiative_tracker",
};
