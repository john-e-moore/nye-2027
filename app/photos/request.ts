export class PhotoRequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function photoRequest<T>(endpoint: string, body?: object): Promise<T> {
  const response = await fetch(`/api/photos/${endpoint}`, body ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  } : { cache: "no-store" });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new PhotoRequestError(data?.error ?? "Couldn’t reach the photo service. Please try again.", response.status);
  }
  return data;
}
