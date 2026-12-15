import { getLocalAuth } from "@/lib/local-auth/server";
import { describeAuthFailure, userFacingAuthError } from "@/lib/local-auth/diagnose";

async function handle(request: Request) {
  let auth: Awaited<ReturnType<typeof getLocalAuth>>["auth"];
  try {
    ({ auth } = await getLocalAuth());
  } catch (error) {
    // Say exactly what is wrong in the server log (never the secret itself), and give the browser a clear, safe message.
    const found = describeAuthFailure(error);
    console.error(`[auth] Authentication could not start. ${found.code}: ${found.reason} Fix: ${found.fix}`);
    return Response.json({ message: userFacingAuthError, code: found.code }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return auth.handler(request);
}
export const GET = handle;
export const POST = handle;
