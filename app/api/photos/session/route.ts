import { json, readBody, requireSession, signIn } from "@/app/photos/auth";
import { photosEnabled } from "@/app/photos/config";

export async function POST(request: Request) {
  if (!photosEnabled()) return json({ error: "Photos are unavailable." }, 404);

  const body = await readBody(request);
  if ((body?.role !== "guest" && body?.role !== "host") ||
      typeof body.value !== "string" || body.value.length > 256) {
    return json({ error: "Enter your code to continue." }, 400);
  }

  if (!(await signIn(body.role, body.value))) {
    return json({ error: body.role === "guest" ? "That party code didn’t match." : "That password didn’t match." }, 401);
  }

  return json({ ok: true });
}

export async function GET() {
  const unauthorized = await requireSession("host");
  return unauthorized ?? json({ ok: true });
}
