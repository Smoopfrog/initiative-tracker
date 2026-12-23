import { API_URL } from "./apiUrl";
import { ApiError, ConnectionError } from "./errors";

const TIMEOUT_MS = 10_000;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: object;
  token?: string;
}

interface ErrorBody {
  error?: { message?: string; issues?: { path: string; message: string }[] };
}

/** Calls the API. Throws ConnectionError if trying again could help, ApiError if not. */
export async function request<Result>(
  path: string,
  { method = "GET", body, token }: RequestOptions = {}
): Promise<Result> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  let text: string;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body && JSON.stringify(body),
    });
    text = await response.text();
  } catch {
    throw new ConnectionError("Can't reach the server");
  } finally {
    clearTimeout(timer);
  }

  if (response.status >= 500) {
    throw new ConnectionError("The server has a problem");
  }

  if (!response.ok) {
    throw toApiError(response.status, text);
  }

  return (text ? JSON.parse(text) : undefined) as Result;
}

function toApiError(status: number, text: string): ApiError {
  let error: ErrorBody["error"];

  try {
    error = (JSON.parse(text) as ErrorBody).error;
  } catch {
    // Not from our API, such as a proxy's error page.
  }

  // Paths look like "/username".
  const fields = Object.fromEntries(
    (error?.issues ?? []).map(({ path, message }) => [path.slice(1), message])
  );
  return new ApiError(status, error?.message ?? `The server answered ${status}`, fields);
}
