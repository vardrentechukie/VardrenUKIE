"use client";
import * as React from "react";
import { Check, Copy, KeyRound, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { roles, type RoleId } from "@/config/roles";
import { suite } from "./client";

/** What the server tells HR about an employee's sign-in (null when the viewer cannot manage accounts). */
export type AccountInfo = { exists: boolean; email: string | null; mustChangePassword: boolean; temporaryExpired: boolean; temporaryExpiresAt: number | null; roles: RoleId[]; emailReady: boolean };
type Issued = { emailed: boolean; email?: string; expiresAt?: number; temporaryPassword?: string; linked?: boolean; created?: boolean };

const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** Shows the account state on an employee's record. */
export function AccountBadge({ account, linked }: { account: AccountInfo | null; linked: boolean }) {
  if (!account || !linked) return null;
  if (account.temporaryExpired) return <Badge tone="warning">Temporary password expired</Badge>;
  if (account.mustChangePassword) return <Badge tone="info">Awaiting first sign-in</Badge>;
  return <Badge tone="success">Has sign-in</Badge>;
}

/**
 * "Create user account" for an active employee with no sign-in, and "Reset password" for one who has.
 * Vardren generates the temporary password and emails it to the employee; HR only sees it if the email could not be sent.
 */
export function AccountActions({ employee, account, onDone }: { employee: { id: string; name: string; email: string | null; status: string; userId: string | null }; account: AccountInfo | null; onDone: () => void }) {
  const [open, setOpen] = React.useState<"create" | "reset" | null>(null);
  const [roleId, setRoleId] = React.useState<RoleId>("security-officer");
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const [issued, setIssued] = React.useState<Issued | null>(null);
  const [copied, setCopied] = React.useState(false);
  if (!account || employee.status !== "active") return null;
  const grantable = roles.filter((role) => account.roles.includes(role.id));
  const canCreate = !employee.userId;
  const canReset = !!employee.userId && account.exists;

  const run = async () => {
    setBusy(true); setProblem(undefined);
    try {
      const result = open === "create" ? await suite<Issued>("employees.createAccount", { id: employee.id, roleId }) : await suite<Issued>("employees.resetPassword", { id: employee.id });
      setOpen(null);
      if (result.linked && result.created === false) toast({ title: "Linked to existing sign-in", description: "This person already had a Vardren sign-in for your company. It is now linked to their record." });
      else if (result.emailed) toast({ title: open === "create" ? "Account created" : "New temporary password sent", description: `Sign-in details were emailed to ${result.email}. They must choose their own password when they first sign in.` });
      else setIssued(result);
      onDone();
    } catch (caught) { setProblem(caught instanceof Error ? caught.message : "That could not be done."); }
    finally { setBusy(false); }
  };

  return <>
    {canCreate && <Button size="sm" onClick={() => { setProblem(undefined); setOpen("create"); }}><UserPlus aria-hidden /> Create user account</Button>}
    {canReset && <Button size="sm" variant="secondary" onClick={() => { setProblem(undefined); setOpen("reset"); }}><KeyRound aria-hidden /> Reset password</Button>}

    <Dialog open={open !== null} onOpenChange={(next) => { if (!next && !busy) setOpen(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{open === "create" ? "Create user account" : "Reset password"}</DialogTitle>
          <DialogDescription>{open === "create"
            ? `Vardren will create a sign-in for ${employee.name}, generate a temporary password and email it to them. They must choose their own password the first time they sign in.`
            : `Vardren will generate a new temporary password for ${employee.name} and email it to them. Their current password stops working and they are signed out on every device.`}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <dl className="grid gap-1 rounded-lg border border-border bg-surface-sunken p-3 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-fg-muted">Send to</dt><dd className="font-medium">{(open === "reset" ? account.email : employee.email) || "No email on record"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-fg-muted">Password expires</dt><dd>72 hours after it is sent</dd></div>
          </dl>
          {open === "create" && <Field label="Role" htmlFor="account-role" hint="Decides what they can see and do. An administrator can change it later in Administration.">
            <select id="account-role" className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm" value={roleId} onChange={(event) => setRoleId(event.target.value as RoleId)}>
              {grantable.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </Field>}
          {open === "create" && !employee.email && <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning-text">Add an email address to this employee&apos;s record first. Their sign-in details are sent there.</p>}
          {!account.emailReady && <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning-text">Email is not set up for this workspace, so the password cannot be sent. Ask your Vardren administrator to configure email first.</p>}
          {problem && <p role="alert" className="rounded-md bg-critical-subtle p-3 text-sm text-critical-text">{problem}</p>}
        </div>
        <DialogFooter>
          <Button variant="secondary" disabled={busy} onClick={() => setOpen(null)}>Cancel</Button>
          <Button loading={busy} disabled={!account.emailReady || (open === "create" && (!employee.email || !grantable.some((role) => role.id === roleId)))} onClick={run}>{open === "create" ? "Create and email" : "Reset and email"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={!!issued} onOpenChange={() => {}}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>The email could not be sent</DialogTitle>
          <DialogDescription>Give {employee.name} this temporary password in person or by phone. Do not send it by text or chat. It is shown only once and is not stored anywhere you can see it again.</DialogDescription>
        </DialogHeader>
        {issued?.temporaryPassword && <div className="grid gap-3">
          <code className="block break-all rounded-lg border border-border bg-surface-sunken p-4 text-center font-mono text-xl tracking-wide">{issued.temporaryPassword}</code>
          <dl className="grid gap-1 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-fg-muted">Sign-in email</dt><dd className="font-medium">{issued.email}</dd></div>
            {issued.expiresAt && <div className="flex justify-between gap-3"><dt className="text-fg-muted">Expires</dt><dd>{when(issued.expiresAt)}</dd></div>}
          </dl>
          <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(issued.temporaryPassword!); setCopied(true); } catch { setCopied(false); } }}>{copied ? <><Check aria-hidden /> Copied</> : <><Copy aria-hidden /> Copy password</>}</Button>
        </div>}
        <DialogFooter><Button onClick={() => { setIssued(null); setCopied(false); }}>Done</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
