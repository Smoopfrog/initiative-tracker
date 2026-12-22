/** The API couldn't be reached or wasn't working, so trying again later may help. */
export class ConnectionError extends Error {}

/** The API answered and refused. Sending the same thing again won't help. */
export class ApiError extends Error {
  readonly status: number;
  /** For invalid input: what's wrong with each field. */
  readonly fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
