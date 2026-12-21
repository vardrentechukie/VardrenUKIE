import "server-only";
import { z } from "zod";
import { HttpError } from "./auth-session";
import { can, requireCapability, audit, type Context } from "./context";
import { createHash, randomBytes } from "node:crypto";
import { roles, type RoleId } from "@/config/roles";
import { requireStepUp } from "./secure-access";
import { sendPush } from "./push";
import { directChannelReference } from "./direct-channel";
import { sendSignal, chatTopic, type Target } from "./chat-signal";
import { staffMayRead, staffMayPost, presentMessage, sendProblem, visibleToViewer, pushWanted, searchTerm, SEND_LIMIT_PER_MINUTE, type NotifySetting, type ChatChannelRow, type MessageRow, type StaffReader } from "@/domain/chat";

/* The chat tables are newer than the generated database types, so queries here are loosely typed and every result is checked. */
type Result<T = unknown> = PromiseLike<{ data: T; error: { message: string } | null }>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;
export type Db = { from(table: string): Query; rpc(name: string, args: Record<string, unknown>): Result };
export const dbOf = (ctx: Context) => ctx.db as unknown as Db;
export const lead = (ctx: Context) => can(ctx, "ops.supervise") || can(ctx, "command");
export const fail = (error: { message: string } | null, message = "The message system could not complete that. Try again.") => { if (error) throw new HttpError(409, message); };

const id = z.uuid();

function ensureEnabled(ctx: Context) {
  requireCapability(ctx, "ops.core");
  if (ctx.settings.disabledApps.includes("comms")) throw new HttpError(403, "Communications are disabled.");
}

async function staffReader(ctx: Context, channel: ChatChannelRow): Promise<StaffReader & { memberRole?: string }> {
  let isMember = false, memberRole: string | undefined;
  if (channel.access === "members") {
    const { data, error } = await dbOf(ctx).from("chat_members").select("role").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).eq("user_id", ctx.user.id).is("left_at", null).maybeSingle();
    fail(error);
    isMember = Boolean(data); memberRole = data?.role;
  }
  return { isMember, memberRole, supervisor: can(ctx, "ops.supervise"), command: can(ctx, "command"), permittedSites: ctx.sites.map((site) => site.id) };
}

export async function readableChannel(ctx: Context, channelId: string) {
  const { data, error } = await dbOf(ctx).from("chat_channels").select("*").eq("id", channelId).eq("organization_id", ctx.organization.id).maybeSingle();
  fail(error);
  const channel = data as ChatChannelRow | null;
  if (!channel) throw new HttpError(404, "Channel not found.");
  const reader = await staffReader(ctx, channel);
  if (!staffMayRead(channel, reader)) throw new HttpError(403, "This channel is restricted.");
  return { channel, reader };
}

const leadRoles = ["admin", "supervisor", "controller"];

/** Staff who should be told about a change in this channel. Restricted channels only reach supervisors, control and admins. */
export async function audienceOf(db: Db, organizationId: string, channel: ChatChannelRow): Promise<string[]> {
  const out = new Set<string>();
  if (channel.access === "members") {
    const { data, error } = await db.from("chat_members").select("user_id").eq("organization_id", organizationId).eq("channel_id", channel.id).eq("member_kind", "staff").is("left_at", null);
    fail(error);
    for (const row of (data ?? []) as { user_id: string }[]) out.add(row.user_id);
    if (channel.kind !== "client") return [...out];
  }
  const { data, error } = await db.from("organization_members").select("user_id,role,site_ids").eq("organization_id", organizationId).eq("disabled", false);
  fail(error);
  for (const member of (data ?? []) as { user_id: string; role: string; site_ids: string[] | null }[]) {
    const ok = channel.access === "members" ? leadRoles.includes(member.role)
      : (!channel.restricted || leadRoles.includes(member.role)) && (channel.access !== "site" || !member.site_ids?.length || (channel.site_id !== null && member.site_ids.includes(channel.site_id)));
    if (ok) out.add(member.user_id);
  }
  return [...out];
}

export async function clientAudienceOf(db: Db, organizationId: string, channelId: string): Promise<string[]> {
  const { data, error } = await db.from("chat_members").select("client_id").eq("organization_id", organizationId).eq("channel_id", channelId).eq("member_kind", "client").is("left_at", null);
  fail(error);
  return ((data ?? []) as { client_id: string }[]).map((row) => row.client_id);
}

export async function notifyChannel(db: Db, organizationId: string, channel: ChatChannelRow, payload: { c: string; s: number; m?: string }, clientsToo: boolean) {
  try {
    const targets: Target[] = (await audienceOf(db, organizationId, channel)).map((userId) => ({ kind: "staff", id: userId }));
    if (clientsToo) for (const clientId of await clientAudienceOf(db, channel.organization_id, channel.id)) targets.push({ kind: "client", id: clientId });
    await sendSignal(organizationId, targets, payload);
  } catch (error) { console.error("Chat signal failed", error instanceof Error ? error.message : "Unknown error"); }
}
const notify = (ctx: Context, channel: ChatChannelRow, payload: { c: string; s: number; m?: string }, opts: { clientsToo: boolean }) => notifyChannel(dbOf(ctx), ctx.organization.id, channel, payload, opts.clientsToo);
const audience = (ctx: Context, channel: ChatChannelRow) => audienceOf(dbOf(ctx), ctx.organization.id, channel);

async function advanceRead(ctx: Context, channelId: string, seq: number) {
  const db = dbOf(ctx);
  const { data, error } = await db.from("chat_reads").update({ read_seq: seq, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("channel_id", channelId).eq("user_id", ctx.user.id).lt("read_seq", seq).select("read_seq");
  fail(error);
  if ((data ?? []).length) return;
  const { error: insertError } = await db.from("chat_reads").insert({ organization_id: ctx.organization.id, channel_id: channelId, member_kind: "staff", user_id: ctx.user.id, read_seq: seq });
  if (insertError && !/duplicate|unique/i.test(insertError.message)) fail(insertError);
}

/** Loads everything needed to show a set of messages to one reader (staff member or client). */
export async function presentRows(db: Db, viewer: { kind: "staff" | "client"; id: string }, rows: MessageRow[]) {
  const staff = viewer.kind === "staff";
  const ids = rows.map((row) => row.id);
  const orgId = rows[0]?.organization_id ?? "";
  const userIds = staff ? [...new Set(rows.flatMap((row) => [row.sender_user_id, ...row.mentions]).filter((value): value is string => Boolean(value)))] : [];
  const clientIds = [...new Set(rows.map((row) => row.sender_client_id).filter((value): value is string => Boolean(value)))];
  const empty = { data: [], error: null };
  const [people, clients, edits, reactions, pins] = await Promise.all([
    userIds.length ? db.from("profiles").select("id,full_name").in("id", userIds) : empty,
    clientIds.length ? db.from("chat_clients").select("id,name").eq("organization_id", orgId).in("id", clientIds) : empty,
    ids.length ? db.from("chat_message_revisions").select("message_id,revision,body").eq("organization_id", orgId).eq("change", "edit").in("message_id", ids).order("revision", { ascending: false }) : empty,
    staff && ids.length ? db.from("chat_reactions").select("message_id,user_id,emoji").eq("organization_id", orgId).is("removed_at", null).in("message_id", ids) : empty,
    ids.length ? db.from("chat_pins").select("message_id").eq("organization_id", orgId).is("unpinned_at", null).in("message_id", ids) : empty,
  ]) as { data: Record<string, string>[] | null; error: { message: string } | null }[];
  for (const part of [people, clients, edits, reactions, pins]) fail(part.error);
  const names = new Map((people.data ?? []).map((row) => [row.id, row.full_name]));
  const latestEdit = new Map<string, string>();
  for (const row of edits.data ?? []) if (!latestEdit.has(row.message_id) && row.body) latestEdit.set(row.message_id, row.body);
  const grouped = new Map<string, Map<string, string[]>>();
  for (const row of reactions.data ?? []) {
    const perMessage = grouped.get(row.message_id) ?? new Map<string, string[]>();
    perMessage.set(row.emoji, [...(perMessage.get(row.emoji) ?? []), row.user_id]);
    grouped.set(row.message_id, perMessage);
  }
  const reactionMap = new Map([...grouped].map(([messageId, perMessage]) => [messageId, [...perMessage].map(([emoji, by]) => ({ emoji, by }))]));
  const context = {
    viewer, names, clientNames: new Map((clients.data ?? []).map((row) => [row.id, row.name])), latestEdit, reactions: reactionMap, pinned: new Set((pins.data ?? []).map((row) => row.message_id)),
  };
  return rows.filter((row) => visibleToViewer(row, viewer)).map((row) => presentMessage(row, context));
}
const present = (ctx: Context, rows: MessageRow[]) => presentRows(dbOf(ctx), { kind: "staff", id: ctx.user.id }, rows);

export async function requireMessage(ctx: Context, messageId: string) {
  const { data, error } = await dbOf(ctx).from("chat_messages").select("*").eq("id", messageId).eq("organization_id", ctx.organization.id).maybeSingle();
  fail(error);
  if (!data) throw new HttpError(404, "Message not found.");
  const loaded = await readableChannel(ctx, (data as MessageRow & { channel_id: string }).channel_id);
  return { message: data as MessageRow & { channel_id: string }, ...loaded };
}

const requireLead = (ctx: Context) => { if (!lead(ctx)) throw new HttpError(403, "Only supervisors and control can do this."); };
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Direct and group channels are found by their reference, so retries and double taps open the same channel.
 * The database requires every channel to have a name. A direct channel is shown to each person under the other person's name,
 * so the stored name is only a placeholder.
 */
async function openMembersChannel(ctx: Context, spec: { reference: string; kind: "direct" | "group"; name: string | null; members: string[]; audit: string }) {
  const db = dbOf(ctx);
  const { data: existing, error } = await db.from("chat_channels").select("id").eq("organization_id", ctx.organization.id).eq("legacy_ref", spec.reference).maybeSingle();
  fail(error);
  let channelId = (existing as { id: string } | null)?.id;
  if (!channelId) {
    const { data: created, error: createError } = await db.from("chat_channels").insert({ organization_id: ctx.organization.id, kind: spec.kind, access: "members", posting: "all", name: spec.name ?? "Direct message", restricted: false, created_by: ctx.user.id, legacy_ref: spec.reference }).select("id").maybeSingle();
    if (createError || !created) {
      const { data: again } = await db.from("chat_channels").select("id").eq("organization_id", ctx.organization.id).eq("legacy_ref", spec.reference).maybeSingle();
      if (!again) {
        console.error("[chat] conversation could not be created", createError?.message ?? "no row returned");
        throw new HttpError(409, "The conversation could not be opened.");
      }
      channelId = (again as { id: string }).id;
    } else {
      channelId = (created as { id: string }).id;
      const { error: memberError } = await db.from("chat_members").insert(spec.members.map((userId) => ({ organization_id: ctx.organization.id, channel_id: channelId, member_kind: "staff", user_id: userId, role: "member", notify: "all" })));
      fail(memberError);
      await audit(ctx, spec.audit, "channel", channelId);
    }
  }
  const mine = await db.from("chat_members").select("user_id").eq("organization_id", ctx.organization.id).eq("channel_id", channelId).eq("user_id", ctx.user.id).is("left_at", null).maybeSingle();
  if (!(mine as { data: unknown }).data) throw new HttpError(409, "This conversation belongs to someone else.");
  return channelId;
}

/** Recomputes the hash chain for a channel; any edited, removed or reordered message shows up as a break. */
export async function verifyChain(db: Db, channel: { id: string }) {
  const { data, error } = await db.rpc("chat_verify_chain", { p_channel_id: channel.id });
  fail(error);
  return data as { checked: number; ok: boolean; firstBadSeq: number | null; gaps: number };
}

/**
 * This person's own rows in chat_members. Pin, archive and mute columns come from a later migration; until it is applied the
 * list still loads, just without them.
 */
async function memberPrefs(ctx: Context) {
  const db = dbOf(ctx);
  const full = await db.from("chat_members").select("channel_id,role,notify,pinned_at,archived_at,muted_until").eq("organization_id", ctx.organization.id).eq("user_id", ctx.user.id).is("left_at", null);
  if (!full.error) return full;
  return db.from("chat_members").select("channel_id,role,notify").eq("organization_id", ctx.organization.id).eq("user_id", ctx.user.id).is("left_at", null);
}

export async function chatAction(ctx: Context, action: string, input: unknown): Promise<unknown> {
  ensureEnabled(ctx);
  const db = dbOf(ctx);
  switch (action) {
    case "chat.topic": {
      const topic = chatTopic(ctx.organization.id, { kind: "staff", id: ctx.user.id });
      const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      return { topic, live: Boolean(topic && url && key), url: topic && url && key ? url : null, key: topic && url && key ? key : null };
    }

    case "chat.people": {
      const { data: members, error } = await db.from("organization_members").select("user_id,role,role_id,site_ids").eq("organization_id", ctx.organization.id).eq("disabled", false).limit(1000);
      fail(error);
      const rows = ((members ?? []) as { user_id: string; role: string; role_id: string | null; site_ids: string[] | null }[]).filter((member) => member.user_id !== ctx.user.id);
      if (!rows.length) return [];
      const { data: profiles, error: profileError } = await db.from("profiles").select("id,full_name").in("id", rows.map((row) => row.user_id)).order("full_name");
      fail(profileError);
      const visible = new Set(ctx.sites.map((site) => site.id));
      const legacy: Record<string, string> = { admin: "org-admin", supervisor: "supervisor", controller: "control-operator", officer: "security-officer" };
      const info = new Map(rows.map((row) => [row.user_id, { role: roles.find((item) => item.id === ((row.role_id ?? legacy[row.role]) as RoleId))?.name ?? "Team member", siteIds: (row.site_ids ?? []).filter((siteId) => visible.has(siteId)) }]));
      return ((profiles ?? []) as { id: string; full_name: string | null }[]).map((profile) => ({ id: profile.id, name: profile.full_name || "Vardren user", role: info.get(profile.id)?.role ?? "Team member", siteIds: info.get(profile.id)?.siteIds ?? [] }));
    }

    case "chat.startDirect": {
      const peerId = id.parse(input);
      if (peerId === ctx.user.id) throw new HttpError(400, "Choose another person.");
      const { data: peer, error: peerError } = await db.from("organization_members").select("user_id").eq("organization_id", ctx.organization.id).eq("user_id", peerId).eq("disabled", false).maybeSingle();
      fail(peerError);
      if (!peer) throw new HttpError(404, "That person is not available in this organisation.");
      const reference = directChannelReference(ctx.organization.id, ctx.user.id, peerId);
      const found = await openMembersChannel(ctx, { reference, kind: "direct", name: null, members: [ctx.user.id, peerId], audit: "Direct channel created" });
      return { channelId: found };
    }

    case "chat.startGroup": {
      const body = z.object({ requestId: id, name: z.string().trim().min(2).max(120), participants: z.array(id).min(1).max(29) }).parse(input);
      const everyone = [ctx.user.id, ...body.participants];
      if (new Set(everyone).size !== everyone.length) throw new HttpError(400, "Choose different colleagues and do not select your own account.");
      const { data: members, error } = await db.from("organization_members").select("user_id").eq("organization_id", ctx.organization.id).eq("disabled", false).in("user_id", everyone);
      fail(error);
      if ((members ?? []).length !== everyone.length) throw new HttpError(400, "Every participant must be an active member of this organisation.");
      const channelId = await openMembersChannel(ctx, { reference: `grp-${body.requestId}`, kind: "group", name: body.name, members: everyone, audit: "Private group created" });
      return { channelId };
    }

    case "chat.openIncident": {
      const body = z.object({ ref: z.string().trim().min(1).max(80) }).parse(input);
      requireCapability(ctx, "ops.core");
      const { data: found, error } = await db.from("chat_channels").select("*").eq("organization_id", ctx.organization.id).eq("kind", "incident").eq("incident_ref", body.ref).maybeSingle();
      fail(error);
      if (found) { await readableChannel(ctx, (found as ChatChannelRow).id); return { channelId: (found as ChatChannelRow).id }; }
      const { data: incident, error: incidentError } = await db.from("operational_records").select("reference").eq("organization_id", ctx.organization.id).eq("record_type", "incidents").eq("reference", body.ref).maybeSingle();
      fail(incidentError);
      if (!incident) throw new HttpError(404, "Incident not found.");
      const { data: created, error: createError } = await db.from("chat_channels").insert({ organization_id: ctx.organization.id, kind: "incident", access: "organisation", posting: "all", name: `Incident ${body.ref}`, incident_ref: body.ref, restricted: false, created_by: ctx.user.id }).select("id").maybeSingle();
      if (createError || !created) {
        const { data: again } = await db.from("chat_channels").select("id").eq("organization_id", ctx.organization.id).eq("kind", "incident").eq("incident_ref", body.ref).maybeSingle();
        if (!again) throw new HttpError(409, "The incident channel could not be opened.");
        return { channelId: (again as { id: string }).id };
      }
      await audit(ctx, "Incident channel opened", "channel", (created as { id: string }).id);
      return { channelId: (created as { id: string }).id };
    }

    case "chat.fileUrl": {
      const body = z.object({ messageId: id, purpose: z.enum(["download", "preview", "thumbnail"]).default("download") }).parse(input);
      const { message } = await requireMessage(ctx, body.messageId);
      const file = z.object({ path: z.string().max(500), name: z.string().min(1).max(160) }).safeParse(message.file);
      if (message.withdrawn_at || !file.success || !file.data.path.startsWith(ctx.organization.id + "/messages/")) throw new HttpError(404, "Attachment not found.");
      const signed = await ctx.db.storage.from("vardren-evidence").createSignedUrl(file.data.path, body.purpose === "download" ? 60 : 300, body.purpose === "download" ? { download: file.data.name } : undefined);
      if (signed.error || !signed.data) throw new HttpError(500, "Could not prepare the attachment.");
      if (body.purpose !== "thumbnail") await audit(ctx, body.purpose === "preview" ? "Message attachment previewed" : "Message attachment downloaded", "message", message.id);
      return { url: signed.data.signedUrl };
    }

    case "chat.clients": {
      requireLead(ctx);
      const { data, error } = await db.from("chat_clients").select("id,name,site_ids,expires_at,revoked_at,created_at").eq("organization_id", ctx.organization.id).order("created_at", { ascending: false });
      fail(error);
      const { data: channels, error: channelError } = await db.from("chat_members").select("channel_id,client_id").eq("organization_id", ctx.organization.id).eq("member_kind", "client").is("left_at", null);
      fail(channelError);
      const channelOf = new Map(((channels ?? []) as { channel_id: string; client_id: string }[]).map((row) => [row.client_id, row.channel_id]));
      return ((data ?? []) as { id: string; name: string; site_ids: string[]; expires_at: string | null; revoked_at: string | null; created_at: string }[]).map((row) => ({
        id: row.id, name: row.name, siteIds: row.site_ids, expiresAt: row.expires_at, revoked: Boolean(row.revoked_at), createdAt: row.created_at, channelId: channelOf.get(row.id) ?? null,
      }));
    }

    case "chat.clientIssue": {
      requireLead(ctx);
      await requireStepUp(ctx.user.id, ctx.sessionId);
      const body = z.object({ name: z.string().trim().min(2).max(120), siteIds: z.array(id).max(50).default([]), days: z.number().int().min(1).max(365).default(90) }).parse(input);
      const permitted = new Set(ctx.sites.map((site) => site.id));
      if (body.siteIds.some((siteId) => !permitted.has(siteId))) throw new HttpError(403, "You can only choose sites you have access to.");
      const token = randomBytes(32).toString("base64url");
      const expires = new Date(Date.now() + body.days * 86_400_000).toISOString();
      const { data: client, error } = await db.from("chat_clients").insert({ organization_id: ctx.organization.id, name: body.name, site_ids: body.siteIds, token_hash: hashToken(token), expires_at: expires, created_by: ctx.user.id }).select("id").maybeSingle();
      fail(error, "The client link could not be created. Try again.");
      const clientId = (client as { id: string }).id;
      const { data: channel, error: channelError } = await db.from("chat_channels").insert({ organization_id: ctx.organization.id, kind: "client", access: "members", posting: "all", name: body.name, restricted: false, created_by: ctx.user.id }).select("id").maybeSingle();
      fail(channelError, "The client channel could not be created. Try again.");
      const channelId = (channel as { id: string }).id;
      const { error: memberError } = await db.from("chat_members").insert({ organization_id: ctx.organization.id, channel_id: channelId, member_kind: "client", client_id: clientId, role: "member", notify: true });
      fail(memberError);
      await audit(ctx, "Client chat link issued", "client", clientId);
      return { clientId, channelId, token, expires };
    }

    case "chat.clientRevoke": {
      requireLead(ctx);
      await requireStepUp(ctx.user.id, ctx.sessionId);
      const body = z.object({ clientId: id }).parse(input);
      const { data, error } = await db.from("chat_clients").update({ revoked_at: new Date().toISOString() }).eq("id", body.clientId).eq("organization_id", ctx.organization.id).is("revoked_at", null).select("id").maybeSingle();
      fail(error);
      if (!data) throw new HttpError(404, "Client link not found or already revoked.");
      await audit(ctx, "Client chat link revoked", "client", body.clientId);
      return null;
    }

    case "chat.retention": {
      requireLead(ctx);
      const body = z.object({ days: z.number().int().min(30).max(3650).nullable().optional() }).parse(input ?? {});
      if (body.days === undefined) {
        const { data, error } = await db.from("chat_settings").select("retention_days").eq("organization_id", ctx.organization.id).maybeSingle();
        fail(error);
        return { days: (data as { retention_days: number | null } | null)?.retention_days ?? null };
      }
      if (!can(ctx, "admin")) throw new HttpError(403, "Only administrators can change how long messages are kept.");
      await requireStepUp(ctx.user.id, ctx.sessionId);
      const { error } = await db.from("chat_settings").upsert({ organization_id: ctx.organization.id, retention_days: body.days, updated_by: ctx.user.id, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
      fail(error);
      await audit(ctx, "Message retention changed", "organisation", ctx.organization.id);
      return { days: body.days };
    }

    case "chat.hold": {
      requireLead(ctx);
      const body = z.object({ channelId: id, on: z.boolean() }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      const { error } = await db.from("chat_channels").update({ legal_hold: body.on }).eq("organization_id", ctx.organization.id).eq("id", channel.id);
      fail(error);
      await audit(ctx, body.on ? "Channel placed on hold" : "Channel hold released", "channel", channel.id);
      return null;
    }

    case "chat.verify": {
      requireLead(ctx);
      const body = z.object({ channelId: id }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      return verifyChain(db, channel);
    }

    case "chat.export": {
      requireLead(ctx);
      await requireStepUp(ctx.user.id, ctx.sessionId);
      const body = z.object({ channelId: id }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      const { data, error } = await db.from("chat_messages").select("*").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).order("seq", { ascending: true }).limit(20000);
      fail(error);
      const rows = (data ?? []) as MessageRow[];
      const chain = await verifyChain(db, channel);
      const messages = await present(ctx, rows);
      await audit(ctx, "Channel exported", "channel", channel.id);
      return { channel: { id: channel.id, kind: channel.kind, name: channel.name }, exportedAt: new Date().toISOString(), chain, messages };
    }

    case "chat.channels": {
      const [{ data: channels, error }, { data: memberships, error: memberError }, { data: reads, error: readError }] = await Promise.all([
        db.from("chat_channels").select("*").eq("organization_id", ctx.organization.id).is("archived_at", null).order("created_at"),
        memberPrefs(ctx),
        db.from("chat_reads").select("channel_id,read_seq").eq("organization_id", ctx.organization.id).eq("user_id", ctx.user.id),
      ]);
      fail(error); fail(memberError); fail(readError);
      const memberOf = new Map(((memberships ?? []) as { channel_id: string; role: string }[]).map((row) => [row.channel_id, row.role]));
      const notifyOf = new Map(((memberships ?? []) as { channel_id: string; notify: string }[]).map((row) => [row.channel_id, row.notify]));
      const prefsOf = new Map(((memberships ?? []) as { channel_id: string; pinned_at?: string | null; archived_at?: string | null; muted_until?: string | null }[]).map((row) => [row.channel_id, row]));
      const readAt = new Map(((reads ?? []) as { channel_id: string; read_seq: number }[]).map((row) => [row.channel_id, row.read_seq]));
      const base = { supervisor: can(ctx, "ops.supervise"), command: can(ctx, "command"), permittedSites: ctx.sites.map((site) => site.id) };
      const directIds = ((channels ?? []) as ChatChannelRow[]).filter((channel) => channel.kind === "direct" && memberOf.has(channel.id)).map((channel) => channel.id);
      const peerName = new Map<string, string>();
      if (directIds.length) {
        const { data: peers, error: peerError } = await db.from("chat_members").select("channel_id,user_id").eq("organization_id", ctx.organization.id).in("channel_id", directIds).neq("user_id", ctx.user.id);
        fail(peerError);
        const userIds = [...new Set(((peers ?? []) as { user_id: string }[]).map((row) => row.user_id))];
        const { data: profiles, error: profileError } = userIds.length ? await db.from("profiles").select("id,full_name").in("id", userIds) : { data: [], error: null };
        fail(profileError);
        const names = new Map(((profiles ?? []) as { id: string; full_name: string | null }[]).map((row) => [row.id, row.full_name || "Vardren user"]));
        for (const row of (peers ?? []) as { channel_id: string; user_id: string }[]) peerName.set(row.channel_id, names.get(row.user_id) ?? "Vardren user");
      }
      return ((channels ?? []) as (ChatChannelRow & { incident_ref: string | null })[])
        .filter((channel) => staffMayRead(channel, { ...base, isMember: memberOf.has(channel.id), memberRole: memberOf.get(channel.id) }))
        .map((channel) => {
          const readSeq = readAt.get(channel.id) ?? 0;
          return {
            id: channel.id, kind: channel.kind, name: channel.kind === "direct" ? peerName.get(channel.id) ?? "Direct message" : channel.name ?? "Conversation", legalHold: Boolean((channel as { legal_hold?: boolean }).legal_hold), access: channel.access, siteId: channel.site_id, incidentRef: channel.incident_ref,
            restricted: channel.restricted, canPost: staffMayPost(channel, { ...base, isMember: memberOf.has(channel.id), memberRole: memberOf.get(channel.id) }),
            lastSeq: channel.last_seq, readSeq, unread: Math.max(0, channel.last_seq - readSeq), notify: notifyOf.get(channel.id) ?? "all",
            lastAt: (channel as { last_message_at?: string | null }).last_message_at ?? null, pinned: Boolean(prefsOf.get(channel.id)?.pinned_at), archived: Boolean(prefsOf.get(channel.id)?.archived_at), mutedUntil: prefsOf.get(channel.id)?.muted_until ?? null,
          };
        });
    }

    case "chat.since": {
      const body = z.object({ channelId: id, afterSeq: z.number().int().min(0).optional(), beforeSeq: z.number().int().min(1).optional(), limit: z.number().int().min(1).max(200).default(100) }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      let query = db.from("chat_messages").select("*").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id);
      const forward = body.afterSeq !== undefined;
      if (forward) query = query.gt("seq", body.afterSeq).order("seq", { ascending: true });
      else query = (body.beforeSeq ? query.lt("seq", body.beforeSeq) : query).order("seq", { ascending: false });
      const { data, error } = await query.limit(body.limit + 1);
      fail(error);
      let rows = (data ?? []) as MessageRow[];
      const hasMore = rows.length > body.limit;
      rows = rows.slice(0, body.limit);
      if (!forward) rows.reverse();
      return { lastSeq: channel.last_seq, hasMore, messages: await present(ctx, rows) };
    }

    case "chat.search": {
      const body = z.object({ q: z.string().max(200) }).parse(input);
      const term = searchTerm(body.q);
      if (!term) return [];
      const visible = (await chatAction(ctx, "chat.channels", null)) as { id: string; name: string }[];
      if (!visible.length) return [];
      const names = new Map(visible.map((channel) => [channel.id, channel.name]));
      const { data, error } = await db.from("chat_messages").select("*").eq("organization_id", ctx.organization.id).in("channel_id", visible.map((channel) => channel.id)).is("withdrawn_at", null).neq("kind", "system")
        .textSearch("search_vector", term, { type: "websearch", config: "english" }).order("created_at", { ascending: false }).limit(30);
      fail(error);
      const rows = (data ?? []) as MessageRow[];
      const shown = await present(ctx, rows);
      await audit(ctx, "Messages searched", "channel", ctx.organization.id);
      return shown.map((message) => ({ message, channelId: rows.find((row) => row.id === message.id)?.channel_id, channelName: names.get(rows.find((row) => row.id === message.id)?.channel_id ?? "") ?? "Conversation" }));
    }

    case "chat.notify": {
      const body = z.object({ channelId: id, setting: z.enum(["all", "mentions", "urgent", "none"]) }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      const { data: row, error } = await db.from("chat_members").select("channel_id").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).eq("user_id", ctx.user.id).maybeSingle();
      fail(error);
      const write = row
        ? await db.from("chat_members").update({ notify: body.setting }).eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).eq("user_id", ctx.user.id)
        : await db.from("chat_members").insert({ organization_id: ctx.organization.id, channel_id: channel.id, member_kind: "staff", user_id: ctx.user.id, role: "member", notify: body.setting });
      fail(write.error);
      return { setting: body.setting };
    }

    case "chat.prefs": {
      const body = z.object({ channelId: id, pinned: z.boolean().optional(), archived: z.boolean().optional(), mutedUntil: z.iso.datetime().nullable().optional() }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      const now = new Date().toISOString();
      const fields: Record<string, string | null> = {};
      if (body.pinned !== undefined) fields.pinned_at = body.pinned ? now : null;
      if (body.archived !== undefined) fields.archived_at = body.archived ? now : null;
      if (body.mutedUntil !== undefined) fields.muted_until = body.mutedUntil;
      if (!Object.keys(fields).length) throw new HttpError(400, "Nothing to change.");
      const { data: row, error } = await db.from("chat_members").select("channel_id").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).eq("user_id", ctx.user.id).maybeSingle();
      fail(error);
      const write = row
        ? await db.from("chat_members").update(fields).eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).eq("user_id", ctx.user.id)
        : await db.from("chat_members").insert({ organization_id: ctx.organization.id, channel_id: channel.id, member_kind: "staff", user_id: ctx.user.id, role: "member", notify: "all", ...fields });
      fail(write.error, "That setting could not be saved. If this keeps happening, ask an administrator to check the messaging update has been applied.");
      return { ...fields };
    }

    case "chat.details": {
      const body = z.object({ channelId: id }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      const audienceIds = await audience(ctx, channel);
      const listed = audienceIds.slice(0, 60);
      const [{ data: profiles, error: profileError }, { data: fileRows, error: fileError }, { data: pinRows, error: pinError }] = await Promise.all([
        listed.length ? db.from("profiles").select("id,full_name").in("id", listed) : { data: [], error: null },
        db.from("chat_messages").select("*").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).not("file", "is", null).is("withdrawn_at", null).order("seq", { ascending: false }).limit(20),
        db.from("chat_pins").select("message_id").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).is("unpinned_at", null),
      ]);
      fail(profileError); fail(fileError); fail(pinError);
      const names = new Map(((profiles ?? []) as { id: string; full_name: string | null }[]).map((row) => [row.id, row.full_name || "Vardren user"]));
      const files = await present(ctx, (fileRows ?? []) as MessageRow[]);
      const pinnedIds = ((pinRows ?? []) as { message_id: string }[]).map((row) => row.message_id);
      const pinnedRows = pinnedIds.length ? await db.from("chat_messages").select("*").eq("organization_id", ctx.organization.id).in("id", pinnedIds).order("seq", { ascending: false }).limit(10) : { data: [], error: null };
      fail(pinnedRows.error);
      return {
        channelId: channel.id,
        memberTotal: audienceIds.length,
        members: listed.map((userId) => ({ id: userId, name: names.get(userId) ?? "Vardren user" })).sort((a, b) => a.name.localeCompare(b.name)),
        audience: channel.access === "members" ? "Only the people listed" : channel.access === "site" ? "Staff assigned to this site" : channel.restricted ? "Supervisors and control" : "Everyone in the organisation",
        files: files.map((message) => ({ messageId: message.id, at: message.at, from: message.from.name, file: message.file })),
        pinned: await present(ctx, (pinnedRows.data ?? []) as MessageRow[]),
        incidentRef: (channel as ChatChannelRow & { incident_ref?: string | null }).incident_ref ?? null,
        legalHold: Boolean((channel as { legal_hold?: boolean }).legal_hold),
      };
    }

    case "chat.message": {
      const body = z.object({ messageId: id }).parse(input);
      const { message } = await requireMessage(ctx, body.messageId);
      return (await present(ctx, [message]))[0] ?? null;
    }

    case "chat.send": {
      const body = z.object({
        channelId: id, clientMsgId: id, body: z.string().trim().min(1).max(8000),
        kind: z.enum(["message", "broadcast", "status", "alert"]).default("message"), priority: z.enum(["normal", "urgent", "critical"]).default("normal"),
        replyTo: id.optional(), mentions: z.array(id).max(30).default([]), visibility: z.enum(["internal", "shared"]).default("internal"),
      }).parse(input);
      const { channel, reader } = await readableChannel(ctx, body.channelId);
      if (!staffMayPost(channel, reader)) throw new HttpError(403, "You cannot post in this channel.");
      if (body.kind === "alert") { body.priority = "critical"; body.visibility = "internal"; }
      const problem = sendProblem(body, lead(ctx));
      if (problem) throw new HttpError(403, problem);
      const { data: already, error: alreadyError } = await db.from("chat_messages").select("id").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).eq("sender_user_id", ctx.user.id).eq("client_msg_id", body.clientMsgId).maybeSingle();
      fail(alreadyError);
      const since = new Date(Date.now() - 60_000).toISOString();
      const { count: recent, error: recentError } = await db.from("chat_messages").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id).eq("sender_user_id", ctx.user.id).gte("created_at", since);
      fail(recentError);
      if (!already && (recent ?? 0) >= SEND_LIMIT_PER_MINUTE && body.kind !== "alert") throw new HttpError(429, "You are sending messages too quickly. Wait a moment and try again.");
      let mentions: string[] = [];
      if (body.mentions.length) {
        const { data, error } = await db.from("organization_members").select("user_id").eq("organization_id", ctx.organization.id).eq("disabled", false).in("user_id", body.mentions);
        fail(error);
        mentions = ((data ?? []) as { user_id: string }[]).map((row) => row.user_id);
      }
      const { data, error } = await db.rpc("chat_post", {
        p_organization_id: ctx.organization.id, p_channel_id: channel.id, p_sender_kind: "staff", p_user_id: ctx.user.id, p_client_id: null, p_body: body.body,
        p_kind: body.kind, p_priority: body.priority, p_reply_to: body.replyTo ?? null, p_mentions: mentions, p_file: null, p_visibility: body.visibility,
        p_client_msg_id: body.clientMsgId, p_may_post_restricted: lead(ctx),
      });
      if (error) throw new HttpError(/unavailable|membership/i.test(error.message) ? 403 : 409, /unavailable|membership/i.test(error.message) ? "You cannot post in this channel." : "The message could not be sent. Try again.");
      const result = data as { id: string; seq: number; created_at: string; duplicate: boolean };
      await advanceRead(ctx, channel.id, result.seq);
      if (!result.duplicate) {
        await notify(ctx, channel, { c: channel.id, s: result.seq }, { clientsToo: body.visibility === "shared" });
        try {
          if (body.priority !== "normal" || body.kind === "broadcast" || mentions.length) {
            const everyone = (await audience(ctx, channel)).filter((userId) => userId !== ctx.user.id);
            const recipients = everyone.length ? everyone : [ctx.user.id];
            let { data: prefs, error: prefError } = await db.from("chat_members").select("user_id,notify,muted_until").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).in("user_id", recipients);
            // Before the pin, archive and mute migration is applied, fall back to the notify setting alone.
            if (prefError) ({ data: prefs, error: prefError } = await db.from("chat_members").select("user_id,notify").eq("organization_id", ctx.organization.id).eq("channel_id", channel.id).in("user_id", recipients));
            fail(prefError);
            const setting = new Map(((prefs ?? []) as { user_id: string; notify: NotifySetting }[]).map((row) => [row.user_id, row.notify]));
            const mutedUntil = new Map(((prefs ?? []) as { user_id: string; muted_until?: string | null }[]).map((row) => [row.user_id, row.muted_until ?? null]));
            const targets = everyone.filter((userId) => pushWanted(setting.get(userId), { priority: body.priority, kind: body.kind, mentioned: mentions.includes(userId) }, mutedUntil.get(userId)));
            await sendPush(ctx.db, ctx.organization.id, targets, body.kind === "broadcast" ? "Broadcast" : body.priority === "critical" ? "Critical message" : body.priority === "urgent" ? "Urgent message" : "You were mentioned", body.priority === "critical");
          }
        } catch (error) { console.error("Chat push failed", error instanceof Error ? error.message : "Unknown error"); }
      }
      return { id: result.id, seq: result.seq, at: result.created_at, duplicate: result.duplicate };
    }

    case "chat.read": {
      const body = z.object({ channelId: id, seq: z.number().int().min(0) }).parse(input);
      const { channel } = await readableChannel(ctx, body.channelId);
      const seq = Math.min(body.seq, channel.last_seq);
      if (seq > 0) await advanceRead(ctx, channel.id, seq);
      return { readSeq: seq };
    }

    case "chat.react": {
      const body = z.object({ messageId: id, emoji: z.string().min(1).max(16), on: z.boolean() }).parse(input);
      const { message, channel } = await requireMessage(ctx, body.messageId);
      if (message.withdrawn_at) throw new HttpError(409, "This message was withdrawn.");
      const { error } = await db.from("chat_reactions").upsert({ organization_id: ctx.organization.id, message_id: message.id, user_id: ctx.user.id, emoji: body.emoji, created_at: new Date().toISOString(), removed_at: body.on ? null : new Date().toISOString() }, { onConflict: "message_id,user_id,emoji" });
      fail(error);
      await notify(ctx, channel, { c: channel.id, s: channel.last_seq, m: message.id }, { clientsToo: false });
      return null;
    }

    case "chat.edit": {
      const body = z.object({ messageId: id, body: z.string().trim().min(1).max(8000) }).parse(input);
      const { message, channel } = await requireMessage(ctx, body.messageId);
      if (message.sender_user_id !== ctx.user.id) throw new HttpError(403, "You can only edit your own messages.");
      if (message.kind !== "message" || message.file || message.withdrawn_at) throw new HttpError(409, "This message cannot be edited.");
      const { data: last, error: lastError } = await db.from("chat_message_revisions").select("revision").eq("organization_id", ctx.organization.id).eq("message_id", message.id).order("revision", { ascending: false }).limit(1);
      fail(lastError);
      const revision = ((last ?? [])[0]?.revision ?? 0) + 1;
      const now = new Date().toISOString();
      const { error } = await db.from("chat_message_revisions").insert({ organization_id: ctx.organization.id, message_id: message.id, revision, change: "edit", body: body.body, changed_by: ctx.user.id, changed_at: now });
      fail(error, "The edit could not be saved. Try again.");
      const { error: updateError } = await db.from("chat_messages").update({ edited_at: now, edit_count: revision }).eq("organization_id", ctx.organization.id).eq("id", message.id);
      fail(updateError);
      await audit(ctx, "Message edited", "message", message.id);
      await notify(ctx, channel, { c: channel.id, s: channel.last_seq, m: message.id }, { clientsToo: message.visibility === "shared" });
      return null;
    }

    case "chat.withdraw": {
      const body = z.object({ messageId: id }).parse(input);
      const { message, channel } = await requireMessage(ctx, body.messageId);
      if (message.sender_user_id !== ctx.user.id) throw new HttpError(403, "You can only withdraw your own messages.");
      if (message.kind === "alert" || message.withdrawn_at) throw new HttpError(409, "This message stays on the record.");
      const { data: last, error: lastError } = await db.from("chat_message_revisions").select("revision").eq("organization_id", ctx.organization.id).eq("message_id", message.id).order("revision", { ascending: false }).limit(1);
      fail(lastError);
      const now = new Date().toISOString();
      const { error } = await db.from("chat_message_revisions").insert({ organization_id: ctx.organization.id, message_id: message.id, revision: ((last ?? [])[0]?.revision ?? 0) + 1, change: "withdraw", body: null, changed_by: ctx.user.id, changed_at: now });
      fail(error);
      const { error: updateError } = await db.from("chat_messages").update({ withdrawn_at: now }).eq("organization_id", ctx.organization.id).eq("id", message.id);
      fail(updateError);
      await audit(ctx, "Message withdrawn", "message", message.id);
      await notify(ctx, channel, { c: channel.id, s: channel.last_seq, m: message.id }, { clientsToo: message.visibility === "shared" });
      return null;
    }

    case "chat.pin": case "chat.share": {
      if (!lead(ctx)) throw new HttpError(403, "Only supervisors and control can do this.");
      const body = z.object({ messageId: id, on: z.boolean() }).parse(input);
      const { message, channel } = await requireMessage(ctx, body.messageId);
      if (action === "chat.pin") {
        const { error } = await db.from("chat_pins").upsert({ organization_id: ctx.organization.id, channel_id: channel.id, message_id: message.id, pinned_by: ctx.user.id, pinned_at: new Date().toISOString(), unpinned_at: body.on ? null : new Date().toISOString() }, { onConflict: "channel_id,message_id" });
        fail(error);
      } else {
        if (message.sender_kind === "client") throw new HttpError(409, "Client messages are always visible to the client.");
        const { error } = await db.from("chat_messages").update({ visibility: body.on ? "shared" : "internal" }).eq("organization_id", ctx.organization.id).eq("id", message.id);
        fail(error);
      }
      await audit(ctx, action === "chat.pin" ? (body.on ? "Message pinned" : "Message unpinned") : (body.on ? "Message shared with client" : "Message unshared"), "message", message.id);
      await notify(ctx, channel, { c: channel.id, s: channel.last_seq, m: message.id }, { clientsToo: true });
      return null;
    }

    default: throw new HttpError(404, "Unknown messaging action.");
  }
}
