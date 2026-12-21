import { getLocalAuth } from "@/lib/local-auth/server";
import { describeAuthFailure, userFacingAuthError } from "@/lib/local-auth/diagnose";
import { authPathOf, isRegistrationPath, registrationClosedMessage } from "@/lib/local-auth/registration";

async function handle(request: Request) {
  // Public registration is closed. Refuse before the authentication system is even started, whatever its state.
  if (isRegistrationPath(authPathOf(new URL(request.url).pathname))) return Response.json({ message: registrationClosedMessage, code: "REGISTRATION_CLOSED" }, { status: 403, headers: { "Cache-Control": "no-store" } });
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
