import { resolveTheoConfig, theoAvailability, type TheoConfig } from "@/domain/theo/config";
import { cleanText } from "@/domain/theo/sanitise";
import { HttpError } from "../auth-session";
import { audit, can, type Context } from "../context";
import type { Db } from "../chat";
import { suiteAction } from "../suite";
import { actionCapabilities, executeApproved, hasAny, hashArgs, type Runner } from "./tools";
import { theoSwitchedOn, claimAction, closeAction, finishAction, loadAction, type ActionRow } from "./store";

export const publicAction = (row: ActionRow) => ({ id: row.id, conversationId: row.conversation_id, tool: row.tool, summary: row.summary, preview: row.preview, status: row.status, expiresAt: row.expires_at, failure: row.failure });
export type PublicAction = ReturnType<typeof publicAction>;

export type DecideDeps = { switchedOn?: boolean; config?: TheoConfig; run?: Runner; now?: () => Date };

/**
 * The only way a proposal becomes a change, and it is a person's decision, not the model's. Everything is checked again here:
 * the person is still signed in with Theo access, still holds the permission the change needs, the proposal is theirs, still
 * pending and unexpired, and its stored arguments still match their hash. The change itself then runs through the normal Vardren
 * action, which applies its own permission, site and business-rule checks, and which fails (rather than overriding) if anything has moved on.
 */
export async function decideProposal(ctx: Context, input: { actionId: string; decision: "approve" | "reject" }, deps: DecideDeps = {}): Promise<PublicAction> {
  if (!can(ctx, "ai.theo")) throw new HttpError(403, "Your account does not have permission to use Theo.");
  const db = ctx.db as unknown as Db;
  const now = (deps.now ?? (() => new Date()))();
  const row = await loadAction(db, ctx.organization.id, input.actionId);
  if (!row || row.proposed_by !== ctx.user.id) throw new HttpError(404, "Not found.");
  if (row.status !== "pending") throw new HttpError(409, row.status === "executing" ? "This change is already being made." : "This proposal has already been decided.", { status: row.status });

  if (input.decision === "reject") {
    if (!(await closeAction(db, ctx.organization.id, row.id, "rejected", ctx.user.id))) throw new HttpError(409, "This proposal has already been decided.");
    await audit(ctx, "Theo proposal rejected", "theo_action", row.id, cleanText(row.summary, 200));
    return publicAction({ ...row, status: "rejected" });
  }

  const config = deps.config ?? resolveTheoConfig();
  if (!theoAvailability(config, ctx.organization.id, deps.switchedOn ?? (config.ready ? await theoSwitchedOn(db, ctx.organization.id) : false)).enabled) throw new HttpError(503, "Theo is switched off, so this proposal cannot be approved. Make the change in Vardren directly.");
  if (Date.parse(row.expires_at) <= now.getTime()) {
    await closeAction(db, ctx.organization.id, row.id, "expired", ctx.user.id);
    throw new HttpError(409, "This proposal has expired. Ask Theo again if you still want it.", { status: "expired" });
  }
  if (hashArgs(row.args) !== row.args_hash) throw new HttpError(409, "This proposal no longer matches what was approved. It has not been run.");
  if (!hasAny(ctx.capabilities, actionCapabilities(row.tool))) throw new HttpError(403, "Your account no longer has permission to make this change.");

  if (!(await claimAction(db, ctx.organization.id, row.id, ctx.user.id))) throw new HttpError(409, "This proposal has already been decided.");
  await audit(ctx, "Theo proposal approved", "theo_action", row.id, cleanText(row.summary, 200));
  const run = deps.run ?? ((action, args) => suiteAction(ctx, action, args));
  try {
    const result = await executeApproved(run, row.tool, row.args);
    await finishAction(db, ctx.organization.id, row.id, { status: "executed", result: { ok: true } });
    await audit(ctx, "Theo change made", "theo_action", row.id, cleanText(row.summary, 200));
    void result;
    return publicAction({ ...row, status: "executed", failure: null });
  } catch (error) {
    const reason = error instanceof HttpError || (error && typeof (error as { status?: unknown }).status === "number") ? cleanText((error as Error).message, 300) : "The change could not be made.";
    await finishAction(db, ctx.organization.id, row.id, { status: "failed", failure: reason });
    await audit(ctx, "Theo change failed", "theo_action", row.id, reason);
    return publicAction({ ...row, status: "failed", failure: reason });
  }
}
