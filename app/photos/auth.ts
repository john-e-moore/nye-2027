import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { photosEnabled } from "./config";

type Role = "guest" | "host";
const sessionSeconds = 12 * 60 * 60;

function matches(left: string, right: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function credential(role: Role) {
  return role === "host" ? process.env.PHOTO_HOST_PASSWORD! : process.env.PHOTO_PARTY_CODE!;
}

function signature(role: Role, expires: string) {
  return createHmac("sha256", process.env.PHOTO_SESSION_SECRET!)
    .update(JSON.stringify([role, expires, credential(role)]))
    .digest("base64url");
}

export async function signIn(role: Role, value: string) {
  if (!photosEnabled() || !matches(value, credential(role))) return false;

  const expires = String(Math.floor(Date.now() / 1000) + sessionSeconds);
  (await cookies()).set(`nye-photos-${role}`, `${expires}.${signature(role, expires)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: sessionSeconds,
  });
  return true;
}

export async function hasSession(role: Role) {
  if (!photosEnabled()) return false;
  const value = (await cookies()).get(`nye-photos-${role}`)?.value;
  if (!value) return false;
  const [expires, signed, extra] = value.split(".");
  return Boolean(
    signed && !extra &&
    /^\d+$/.test(expires) && Number(expires) > Date.now() / 1000 &&
    matches(signed, signature(role, expires)),
  );
}

export function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function requireSession(role: Role) {
  if (!photosEnabled()) return json({ error: "Photos are unavailable." }, 404);
  if (!(await hasSession(role))) return json({ error: "Please sign in to continue." }, 401);
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const value = await request.json().catch(() => null);
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
