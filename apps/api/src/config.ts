/** Settings come from environment variables; the defaults suit local development. */
export const config = {
  /** Only this computer by default. There's no sign-in yet, so think before opening it up. */
  host: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3000),
};
