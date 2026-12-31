export class PhotoRequestError extends Error {
  constructor(message: string, public status: number, public retryAfterMs = 0) {
    super(message);
  }
}

export async function photoRequest<T>(endpoint: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/photos/${endpoint}`, body ? {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  } : { cache: "no-store" });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const retryAfter = Number(response.headers.get("Retry-After")) || 0;
    throw new PhotoRequestError(
      data?.error ?? "Couldn’t reach the photo service. Please try again.",
      response.ok ? 502 : response.status, retryAfter * 1000,
    );
  }
  return data;
}
