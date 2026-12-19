export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch("/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "agency-toolkit",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new ApiError(
      response.status,
      (await response.json().catch(() => ({}))).error ??
        "Request failed. Please try again.",
    );
  return response.json();
}
export type Client = { id: number; name: string; status: "active" | "paused" };
export type Task = {
  id: number;
  title: string;
  dueDate: string;
  status: string;
  dependencies: { prerequisiteId: number }[];
};
