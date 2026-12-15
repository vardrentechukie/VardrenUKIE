"use client";
import * as React from "react";
import { Building2, KeyRound, ShieldCheck, Smartphone, MapPin, ArrowRight, Check, Mail, Lock, Loader2, UserRound } from "lucide-react";
import { AuthShell, Back, CheckingSession, Head, Notice, PasswordInput, StepPanel, StepRail } from "./auth-shell";
import { isOfficeRole } from "./office-role";
import { emailProblem, firstInvalidStep, passwordChecks, signupStepLabels, signupSteps, slugify, suggestSiteCode, validateSignupStep, type SignupDraft, type SignupField, type SignupStep, type StepErrors } from "@/domain/auth-steps";
import { cn } from "@/lib/utils";
import { useBrand } from "@/lib/brand-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { roles } from "@/config/roles";
import { services, dataSource } from "@/services";
import { OrganizationSelectionRequired, MfaEnrollmentRequired, PasswordChangeRequired, TemporaryPasswordExpired, type WorkspaceSession } from "@/services/contracts";
import { AccountSecurity } from "./account-security";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useVardren, D } from "./store";
import { loadLaunchChecklist } from "./onboarding/api";

type Step = "org" | "email" | "password" | "mfa" | "device" | "site" | "recover" | "recover-sent" | "recover-update" | "signup" | "signup-sent" | "locked" | "change-password";

export function AuthFlow() {
  const loginBrand = useBrand();
  const s = useVardren();
  type LoginResult = WorkspaceSession;
  const [step, setStep] = React.useState<Step>(dataSource === "api" ? "email" : "org");
  const [org, setOrg] = React.useState("meridian");
  const [availableOrganizations, setAvailableOrganizations] = React.useState<{ id: string; name: string; slug: string }[]>([]);
  const [id, setId] = React.useState(dataSource === "mock" ? "MOG-4417" : "");
  const [pw, setPw] = React.useState("");
  const [code, setCode] = React.useState("");
  const [mfaFactorId, setMfaFactorId] = React.useState<string>();
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[]>([]);
  const [recoveryCode, setRecoveryCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // Restoring an existing session: show a skeleton instead of flashing the form.
  const [checking, setChecking] = React.useState(dataSource === "api"); // same on server and client, so hydration matches
  const authInteraction = React.useRef(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [remember, setRemember] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [signupErrors,setSignupErrors]=React.useState<StepErrors>({});
  const clearSignupError=(field:SignupField)=>setSignupErrors((errors)=>({...errors,[field]:undefined}));
  const [signupStep, setSignupStep] = React.useState<SignupStep>("you");
  const [passwordAgain, setPasswordAgain] = React.useState("");
  const [codeEdited, setCodeEdited] = React.useState(false);
  const [siteCodeEdited, setSiteCodeEdited] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [recovered, setRecovered] = React.useState(false);
  const [codesSaved, setCodesSaved] = React.useState(false);
  const [codesCopied, setCodesCopied] = React.useState(false);
  const [organizationName, setOrganizationName] = React.useState("");
  const [organizationCode, setOrganizationCode] = React.useState("");
  const [firstSite, setFirstSite] = React.useState("");
  const [firstSiteCode, setFirstSiteCode] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [tempPassword, setTempPassword] = React.useState("");
  const [newPasswordAgain, setNewPasswordAgain] = React.useState("");
  const [siteName, setSiteName] = React.useState("");
  const [siteCode, setSiteCode] = React.useState("");
  const [siteError, setSiteError] = React.useState<string | null>(null);
  const [savingSite, setSavingSite] = React.useState(false);
  const wait = (next: Step) => { setBusy(true); setTimeout(() => { setBusy(false); setStep(next); }, 700); };
  const finish = (siteId: string) => {
    s.setSiteId(siteId);
    s.nav.reset("home");
    // Administrators of a company that has not finished setup go straight to company onboarding.
    // Everyone else is refused by the server and goes to the workspace as usual.
    if (dataSource === "api") {
      void loadLaunchChecklist().then((list) => s.setSurface(list.items.find((item) => item.id === "setup")?.done ? "hub" : "onboarding")).catch(() => s.setSurface("hub"));
      return;
    }
    s.setSurface("hub");
  };

  // Only people who work at a site (officers, supervisors, control room) pick one. Administrators and office roles go straight to their dashboard
  // with the site they used last (or the first one); they can still change it from the site selector.
  const officeRole = isOfficeRole(s.can);
  const skipSite = dataSource === "api" && officeRole && D.sites.length > 0;
  React.useEffect(() => {
    if (step !== "site" || !skipSite) return;
    finish(D.sites.find((site) => site.id === s.siteId)?.id ?? D.sites[0]?.id ?? s.siteId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, skipSite]);
  // Sign-in progress: who you are, your password, verification (organisation choice, authenticator or setup), then your site.
  const loginTrail: Record<string, number> = dataSource === "mock" ? { org: 0, email: 1, password: 1, mfa: 2, device: 2, site: 3 } : { email: 0, password: 1, mfa: 2, org: 2, device: 2, site: 3 };
  const loginLabels = dataSource === "mock" ? ["Organisation", "Sign in", "Verify", s.terms.site] : ["Email", "Password", "Verify", s.terms.site];
  const progress = loginTrail[step] ?? -1;
  const draft: SignupDraft = { fullName, email: id, password: pw, passwordAgain, organizationName, organizationCode, siteName: firstSite, siteCode: firstSiteCode };
  const nextSignupStep = (event?: React.FormEvent) => {
    event?.preventDefault();
    const errors = validateSignupStep(signupStep, draft);
    setSignupErrors(errors); setErr(null);
    if (Object.keys(errors).length) { document.getElementById("signup-" + Object.keys(errors)[0])?.focus(); return; }
    if (signupStep === "review") { void createAccount(); return; }
    setSignupStep(signupSteps[signupSteps.indexOf(signupStep) + 1]);
  };
  const backSignupStep = () => { setErr(null); setSignupErrors({}); const index = signupSteps.indexOf(signupStep); if (index === 0) setStep("email"); else setSignupStep(signupSteps[index - 1]); };
  const continueWithEmail = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = emailProblem(id);
    if (problem) { setErr(problem); return; }
    setErr(null); setStep("password");
  };
  React.useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("auth");
    if (status === "update-password") queueMicrotask(() => setStep("recover-update"));
    if (status === "error") queueMicrotask(() => setErr("This email link is invalid or expired. Request a new link and try again."));
  }, []);
  const signIn = async () => {
    if (!id.trim()) { setStep("email"); setErr("Enter your email address."); return; }
    if (!pw) { setErr("Enter your password."); return; }
    setBusy(true);
    setErr(null);
    try {
      if (dataSource === "mock") {
        setBusy(false);
        wait("mfa");
        return;
      }
      const result = await services.session.signIn({ email: id, password: pw, organizationId: availableOrganizations.length ? org : undefined,rememberMe:remember });
      if ("requiresMfa" in result) { setMfaFactorId("local"); setStep("mfa"); }
      else { applyLogin(result); setStep("site"); }
    } catch (error) {
      if(error instanceof MfaEnrollmentRequired){setStep("device");return;}
      if(error instanceof PasswordChangeRequired){setTempPassword(pw);setNewPassword("");setNewPasswordAgain("");setStep("change-password");return;}
      if(error instanceof TemporaryPasswordExpired){await services.session.signOut().catch(()=>undefined);setPw("");}
      if (error instanceof OrganizationSelectionRequired) {
        setAvailableOrganizations(error.organizations);
        setOrg(error.organizations[0]?.id ?? "");
        setStep("org");
        return;
      }
      setErr(error instanceof Error ? error.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };
  const verifyCode = async () => {
    if (dataSource === "mock") { wait("device"); return; }
    if (!mfaFactorId || code.length !== 6) return;
    setBusy(true);
    setErr(null);
    try {
      await services.session.verifyMfa({ factorId: mfaFactorId, code });
      applyLogin(await services.session.currentWorkspace());
      setStep("site");
    } catch (error) {
      if (error instanceof OrganizationSelectionRequired) { setAvailableOrganizations(error.organizations); setOrg(error.organizations[0]?.id ?? ""); setStep("org"); }
      else if (error instanceof PasswordChangeRequired) { setTempPassword(pw); setStep("change-password"); }
      else setErr(error instanceof Error ? error.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  };
  // First sign-in with a temporary password from HR: the person must choose their own before the workspace opens.
  const replaceTemporaryPassword = async () => {
    if (!tempPassword) { setErr("Enter the temporary password from your email."); return; }
    if (newPassword.length < 12) { setErr("Use at least 12 characters."); return; }
    if (newPassword !== newPasswordAgain) { setErr("The new passwords do not match."); return; }
    setBusy(true); setErr(null);
    try {
      await services.session.changeTemporaryPassword({ currentPassword: tempPassword, newPassword });
      setTempPassword(""); setPw(""); setNewPassword(""); setNewPasswordAgain("");
      applyLogin(await services.session.currentWorkspace());
      setStep("site");
    } catch (error) {
      if (error instanceof MfaEnrollmentRequired) setStep("device");
      else if (error instanceof OrganizationSelectionRequired) { setAvailableOrganizations(error.organizations); setOrg(error.organizations[0]?.id ?? ""); setStep("org"); }
      else if (error instanceof TemporaryPasswordExpired) { await services.session.signOut().catch(() => undefined); setStep("email"); setErr(error.message); }
      else setErr(error instanceof Error ? error.message : "Could not change your password.");
    } finally { setBusy(false); }
  };
  const applyLogin = (result: LoginResult) => {
    s.prepareWorkspace();
    D.me.id = result.officer.id;
    D.me.name = result.officer.name;
    D.me.collar = result.officer.collarNumber;
    D.me.sia = result.officer.siaLicence;
    D.me.device = "This browser · local session";
    D.ORG.name = result.organizationName;
    D.ORG.tenants.splice(0,D.ORG.tenants.length,result.organizationName);
    D.ORG.id = result.officer.organisationId;
    D.sites.splice(0, D.sites.length, ...result.sites.map((site) => ({
      ...site,env:(site.environment??s.env.id) as typeof s.env.id,client:site.client??result.organizationName,zones:site.zones?.length?site.zones:["General"],jurisdiction:(site.jurisdiction??"scotland") as typeof s.jurisdiction.id,town:site.region,
    })));
    D.incidents.splice(0, D.incidents.length, ...result.incidents);
    D.evidence.splice(0, D.evidence.length, ...result.evidence);
    s.setAuthenticatedRoleId(result.officer.roleId??({ officer: "security-officer", supervisor: "supervisor", controller: "control-operator", admin: "org-admin" } as const)[result.officer.role]);
    if(result.preferences)s.applyPreferences(result.preferences);
    s.setGrantedCapabilities(result.officer.capabilities ?? []);
    s.replaceIncidents(result.incidents);
    s.setEvidence(result.evidence);
    s.setBackendIdentity(`${result.officer.organisationId}/${result.officer.id}`);
    s.setBackendUser(result.officer.name);
  };
  React.useEffect(()=>{
    if(dataSource!=="api")return;
    if(new URLSearchParams(window.location.search).has("auth")){queueMicrotask(()=>setChecking(false));return;}
    let active=true;
    void services.session.currentWorkspace().then((result)=>{
      if(!active||authInteraction.current)return;
      applyLogin(result);setStep("site");
    }).catch((error)=>{
      if(!active||authInteraction.current)return;
      if(error instanceof OrganizationSelectionRequired){setAvailableOrganizations(error.organizations);setOrg(error.organizations[0]?.id??"");setStep("org");}
      else if(error instanceof MfaEnrollmentRequired)setStep("device");
      else if(error instanceof PasswordChangeRequired)setStep("change-password");
      else if(error instanceof TemporaryPasswordExpired){setErr(error.message);void services.session.signOut().catch(()=>undefined);}
    }).finally(()=>{if(active)setChecking(false);});
    return()=>{active=false;};
  // Restore once when the sign-in screen mounts; explicit user input takes precedence.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  const createAccount = async () => {
    const invalid = firstInvalidStep(draft);
    if (invalid) { setSignupStep(invalid); setSignupErrors(validateSignupStep(invalid, draft)); return; }
    setBusy(true); setErr(null);
    try {
      const setup = { email: id.trim().toLowerCase(), name: organizationName.trim(), slug: organizationCode.trim().toLowerCase(), siteName: firstSite.trim(), siteCode: firstSiteCode.trim().toUpperCase() };
      localStorage.setItem("vardren.pending-organization-setup", JSON.stringify(setup));
      const result = await services.session.signUp({ email: id, password: pw, fullName });
      setRecoveryCodes(result.recoveryCodes ?? []);
      if (result.recoveryWarning) setErr(result.recoveryWarning);
      if (result.needsEmailConfirmation) { setStep("signup-sent"); return; }
      const signedIn = await services.session.signIn({ email: id, password: pw });
      if ("requiresMfa" in signedIn) { setMfaFactorId("local"); setStep("mfa"); }
      else { applyLogin(signedIn); s.setAuthenticatedRoleId("org-admin"); if (D.sites.length >= 1) finish(D.sites[0].id); else setStep("site"); }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not create the account.");
    } finally { setBusy(false); }
  };
  const addFirstSite = async () => {
    setSavingSite(true); setSiteError(null);
    try {
      const site = await services.session.createSite({ name: siteName, code: siteCode, region: "", address: "" });
      D.sites.splice(0, D.sites.length, { ...site, env: s.env.id, client: D.ORG.name, zones: ["General"], jurisdiction: "scotland", town: site.region });
      finish(site.id);
    } catch (error) { setSiteError(error instanceof Error ? error.message : "Could not add the site."); }
    finally { setSavingSite(false); }
  };

  const openSignup = () => { setErr(null); setSignupErrors({}); setSignupStep("you"); setStep("signup"); };
  const openSignin = () => { setErr(null); setStep("email"); };
  const mode = dataSource === "api" && (step === "email" || (step === "signup" && signupStep === "you")) ? (step === "signup" ? "signup" : "signin") : undefined;
  const field = "h-12 text-base";

  return (
    <div onClickCapture={()=>{authInteraction.current=true;}} onChangeCapture={()=>{authInteraction.current=true;}} className="h-full">
      <AuthShell brand={loginBrand?.login} mode={checking ? undefined : mode} onMode={(next) => (next === "signup" ? openSignup() : openSignin())}>
        {checking ? <CheckingSession /> : <>
          {progress >= 0 && <StepRail labels={loginLabels} current={progress} />}
          {step === "signup" && <StepRail labels={signupSteps.map((item) => signupStepLabels[item])} current={signupSteps.indexOf(signupStep)} />}

          {step === "org" && <StepPanel key="org">
            <Head Icon={Building2} title={dataSource === "api" ? "Choose your organisation" : "Sign in to Vardren"} body={dataSource === "api" ? "Your account belongs to more than one organisation. Choose the one to open." : "Choose your organisation. Your administrator may have set this up for you."} />
            {(() => {
              const options = dataSource === "api" ? availableOrganizations.map((item) => ({ id: item.id, name: item.name, meta: item.slug })) : [{ id: "meridian", name: D.ORG.name, meta: "meridian.vardren.app" }, { id: "harbour", name: "Harbour Point Facilities", meta: "harbourpoint.vardren.app" }];
              if (!options.length) return <Notice tone="info" title="No organisations found">This account is not a member of any organisation yet. Ask your administrator for an invitation, or set up a new organisation.</Notice>;
              return <div className="grid gap-2" role="radiogroup" aria-label="Organisations">{options.map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={org === o.id} onClick={() => setOrg(o.id)} className={cn("flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition-colors", org === o.id ? "border-primary bg-primary-subtle/60 ring-1 ring-primary" : "border-border bg-surface hover:border-border-strong")}>
                  <span className="grid size-10 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">{o.name[0]}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{o.name}</span><span className="block truncate font-mono text-xs text-fg-muted">{o.meta}</span></span>
                  {org === o.id && <Check className="size-5 text-primary" aria-hidden />}
                </button>))}</div>;
            })()}
            {dataSource === "mock" && <Field label="Or enter organisation code"><Input className={field} placeholder="e.g. MERIDIAN" /></Field>}
            {err && <Notice>{err}</Notice>}
            <Button size="lg" block loading={busy} disabled={dataSource === "api" && !availableOrganizations.length} onClick={() => dataSource === "api" ? availableOrganizations.length ? (async () => { setBusy(true); setErr(null); try { applyLogin(await services.session.currentWorkspace(org)); setStep("site"); } catch (error) { if(error instanceof MfaEnrollmentRequired)setStep("device");else setErr(error instanceof Error ? error.message : "Could not open the selected organization."); } finally { setBusy(false); } })() : setStep("email") : wait("email")}>Continue <ArrowRight aria-hidden /></Button>
          </StepPanel>}

          {step === "email" && <StepPanel key="email" onSubmit={continueWithEmail}>
            {dataSource === "mock" && <Back onClick={() => setStep("org")} />}
            <Head Icon={KeyRound} eyebrow="Welcome back" title="Sign in to your workspace" body={dataSource === "api" ? "Enter the email address for your organisation account." : D.ORG.name} />
            {dataSource === "mock" && <><Button type="button" variant="secondary" size="lg" block onClick={() => wait("mfa")}><span className="grid size-5 place-items-center rounded-sm bg-[#2563EB] text-2xs font-bold text-white">M</span> Continue with Microsoft</Button>
            <div className="flex items-center gap-3 text-xs text-fg-muted"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div></>}
            <Field label="Work email" htmlFor="signin-email" required error={err ?? undefined}><Input id="signin-email" className={field} type="email" inputMode="email" autoFocus value={id} onChange={(e) => { setId(e.target.value); setErr(null); }} autoComplete="username" placeholder="name@organisation.com" aria-invalid={!!err} /></Field>
            <Button type="submit" size="lg" block>Continue <ArrowRight aria-hidden /></Button>
            {dataSource === "mock" && <button type="button" className="text-center text-xs text-fg-muted underline-offset-2 hover:underline" onClick={() => setStep("locked")}>Preview: locked account state</button>}
            {dataSource === "api" && <p className="text-center text-sm text-fg-secondary">New to Vardren? <button type="button" className="font-semibold text-link hover:underline" onClick={openSignup}>Set up your organisation</button></p>}
          </StepPanel>}

          {step === "password" && <StepPanel key="password" onSubmit={(event) => { event.preventDefault(); void signIn(); }}>
            <Back onClick={() => { setErr(null); setStep("email"); }} />
            <Head Icon={Lock} title="Enter your password" body={dataSource === "api" ? "Sign in with your organisation account." : D.ORG.name} />
            <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-sunken px-3.5 py-3 text-sm">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold uppercase text-primary-foreground" aria-hidden>{id.trim()[0] ?? "?"}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{id}</span>
              <button type="button" className="shrink-0 rounded-full px-2 py-1 font-medium text-link hover:bg-surface-hover" onClick={() => { setErr(null); setPw(""); setStep("email"); }}>Change<span className="sr-only"> email</span></button>
            </div>
            <input type="email" value={id} autoComplete="username" readOnly hidden />
            <Field label="Password" htmlFor="signin-password" required>
              <PasswordInput id="signin-password" autoFocus value={pw} onChange={(value) => { setPw(value); setErr(null); }} autoComplete="current-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} invalid={!!err} />
            </Field>
            {err && <Notice>{err}</Notice>}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <label className="inline-flex min-h-9 items-center gap-2"><Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} /> Keep me signed in on this device</label>
              <button type="button" className="font-medium text-link hover:underline" onClick={() => { setErr(null); setStep("recover"); }}>Forgot password?</button>
            </div>
            <Button type="submit" size="lg" block loading={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
          </StepPanel>}

          {step === "signup" && <StepPanel key={"signup-" + signupStep} onSubmit={nextSignupStep}>
            <Back onClick={backSignupStep} label={signupStep === "you" ? "Back to sign in" : "Back"} />
            {signupStep === "you" && <>
              <Head Icon={UserRound} eyebrow="Create your organisation" title="Let's start with you" body="You become the first administrator. Invite the rest of your team once you are in." />
              <Field label="Your name" htmlFor="signup-fullName" required error={signupErrors.fullName}><Input id="signup-fullName" className={field} autoFocus value={fullName} onChange={(e) => { setFullName(e.target.value); clearSignupError("fullName"); }} autoComplete="name" aria-invalid={!!signupErrors.fullName} /></Field>
              <Field label="Work email" htmlFor="signup-email" required hint="You will sign in with this address." error={signupErrors.email}><Input id="signup-email" className={field} type="email" inputMode="email" value={id} onChange={(e) => { setId(e.target.value); clearSignupError("email"); }} autoComplete="email" aria-invalid={!!signupErrors.email} /></Field>
            </>}
            {signupStep === "password" && <>
              <Head Icon={Lock} title="Choose a password" body="Use a long passphrase you do not use anywhere else." />
              <input type="email" value={id} autoComplete="username" readOnly hidden />
              <Field label="Password" htmlFor="signup-password" required error={signupErrors.password}><PasswordInput id="signup-password" autoFocus value={pw} onChange={(value) => { setPw(value); clearSignupError("password"); clearSignupError("passwordAgain"); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} invalid={!!signupErrors.password} /></Field>
              <Field label="Confirm password" htmlFor="signup-passwordAgain" required error={signupErrors.passwordAgain}><PasswordInput id="signup-passwordAgain" value={passwordAgain} onChange={(value) => { setPasswordAgain(value); clearSignupError("passwordAgain"); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} invalid={!!signupErrors.passwordAgain} /></Field>
              <PasswordStrength checks={passwordChecks(pw, passwordAgain)} />
              <Notice tone="info">After your account is created you will see recovery codes once. Save them: they are the only way back in if you forget your password.</Notice>
            </>}
            {signupStep === "organisation" && <>
              <Head Icon={Building2} title="Your organisation" body="The company your team works for. Branding and settings can be changed later in Administration." />
              <Field label="Organisation name" htmlFor="signup-organizationName" required error={signupErrors.organizationName}><Input id="signup-organizationName" className={field} autoFocus value={organizationName} onChange={(e) => { setOrganizationName(e.target.value); clearSignupError("organizationName"); if (!codeEdited) { setOrganizationCode(slugify(e.target.value)); clearSignupError("organizationCode"); } }} autoComplete="organization" aria-invalid={!!signupErrors.organizationName} /></Field>
              <Field label="Organisation code" htmlFor="signup-organizationCode" required hint="Letters, numbers and hyphens. Used in your organisation's sign-in address." error={signupErrors.organizationCode}>
                <div className="flex h-12 items-center overflow-hidden rounded-md border border-border-strong bg-surface focus-within:ring-2 focus-within:ring-border-focus">
                  <span className="hidden h-full items-center border-r border-border bg-surface-sunken px-3 font-mono text-sm text-fg-muted sm:flex" aria-hidden>vardren.app/</span>
                  <input id="signup-organizationCode" value={organizationCode} onChange={(e) => { setCodeEdited(true); setOrganizationCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-")); clearSignupError("organizationCode"); }} placeholder="northgate-security" autoCapitalize="none" spellCheck={false} aria-invalid={!!signupErrors.organizationCode} className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-base outline-none" />
                </div>
              </Field>
            </>}
            {signupStep === "site" && <>
              <Head Icon={MapPin} title={`Your first ${s.terms.site.toLowerCase()}`} body="Where your officers work. Add the rest once you are signed in." />
              <Field label={`${s.terms.site} name`} htmlFor="signup-siteName" required error={signupErrors.siteName}><Input id="signup-siteName" className={field} autoFocus value={firstSite} onChange={(e) => { setFirstSite(e.target.value); clearSignupError("siteName"); if (!siteCodeEdited) { setFirstSiteCode(suggestSiteCode(e.target.value)); clearSignupError("siteCode"); } }} aria-invalid={!!signupErrors.siteName} /></Field>
              <Field label={`${s.terms.site} code`} htmlFor="signup-siteCode" required hint="2–12 characters, for example HQ. Shown on rosters and reports." error={signupErrors.siteCode}><Input id="signup-siteCode" className={cn(field, "font-mono uppercase tracking-wider")} value={firstSiteCode} onChange={(e) => { setSiteCodeEdited(true); setFirstSiteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12)); clearSignupError("siteCode"); }} autoCapitalize="characters" spellCheck={false} aria-invalid={!!signupErrors.siteCode} /></Field>
            </>}
            {signupStep === "review" && <>
              <Head Icon={ShieldCheck} title="Check and create" body="Make sure these are right. You become the organisation's first administrator." />
              <dl className="grid min-w-0 grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface text-sm">
                {([["you", "Name", fullName], ["you", "Email", id], ["password", "Password", "•".repeat(Math.min(pw.length, 16))], ["organisation", "Organisation", organizationName], ["organisation", "Code", organizationCode], ["site", s.terms.site, `${firstSite} (${firstSiteCode})`]] as const).map(([target, label, value]) => (
                  <div key={label} className="flex min-w-0 items-center gap-3 px-4 py-3"><dt className="w-20 shrink-0 text-fg-muted sm:w-24">{label}</dt><dd className="min-w-0 flex-1 truncate font-medium">{value}</dd><button type="button" className="shrink-0 rounded-full px-2 py-1 font-medium text-link hover:bg-surface-hover" onClick={() => setSignupStep(target)}>Edit<span className="sr-only"> {label}</span></button></div>
                ))}
              </dl>
            </>}
            {err && <Notice title={signupStep === "review" ? "The account was not created" : undefined}>{err}</Notice>}
            <Button type="submit" size="lg" block loading={busy}>{signupStep === "review" ? (busy ? "Creating your organisation…" : "Create account") : <>Continue <ArrowRight aria-hidden /></>}</Button>
          </StepPanel>}

          {step === "signup-sent" && <StepPanel key="signup-sent">
            <Head Icon={Mail} title="Confirm your email" body="Use the link in your email, then sign in on this device to finish setting up your organisation and first site." />
            <Button variant="secondary" size="lg" block onClick={() => setStep("email")}>Back to sign in</Button>
          </StepPanel>}

          {step === "mfa" && <StepPanel key="mfa" onSubmit={(event) => { event.preventDefault(); void verifyCode(); }}>
            <Back onClick={() => setStep("email")} />
            <Head Icon={ShieldCheck} title="Verify it's you" body="Enter the 6-digit code from your authenticator app." />
            <CodeInput value={code} onChange={setCode} invalid={!!err} />
            {err && <Notice title="That code did not work">{err}</Notice>}
            <Button type="submit" size="lg" block loading={busy} disabled={code.length < 6}>Verify</Button>
            <p className="text-center text-sm text-fg-muted">Lost your authenticator? Use <button type="button" className="font-medium text-link hover:underline" onClick={() => { setErr(null); setStep("recover"); }}>a recovery code</button> to reset your password.</p>
          </StepPanel>}

          {step === "device" && (dataSource === "api" ? <StepPanel key="device">
            <Head Icon={ShieldCheck} title="Secure your account" body="Your organisation requires an authenticator app before you can open its workspace."/>
            <div className="rounded-xl border border-border bg-surface p-1"><AccountSecurity/></div>
            {err && <Notice>{err}</Notice>}
            <Button size="lg" block loading={busy} onClick={async()=>{setBusy(true);setErr(null);try{applyLogin(await services.session.currentWorkspace());setStep("site");}catch(error){setErr(error instanceof Error?error.message:"Complete authenticator setup first.");}finally{setBusy(false);}}}>Continue to workspace <ArrowRight aria-hidden /></Button>
          </StepPanel> : <StepPanel key="device">
            <Head Icon={Smartphone} title="Register this device" body="Vardren stores records on approved devices only, encrypted, so you can keep working without signal." />
            <div className="grid gap-2 rounded-xl border border-border bg-surface p-4 text-sm">
              <Row k="Device" v="Zebra TC58" /><Row k="Device ID" v="OPR-DEV-0193" mono /><Row k="Encryption" v={<Badge tone="success"><Check /> Enabled</Badge>} /><Row k="Screen lock" v={<Badge tone="success"><Check /> PIN set</Badge>} />
            </div>
            <p className="text-xs text-fg-muted">Your administrator can remotely wipe Vardren data from this device if it is lost. Personal data on the device is not accessed.</p>
            <Button size="lg" block loading={busy} onClick={() => wait("site")}>Register device</Button>
          </StepPanel>)}

          {step === "site" && !skipSite && <StepPanel key="site">
            <Head Icon={MapPin} eyebrow={`Signed in as ${D.me.name}`} title={D.sites.length ? `Choose your ${s.terms.site.toLowerCase()}` : `Add your first ${s.terms.site.toLowerCase()}`} body={D.sites.length ? `${s.role.name} · ${D.ORG.name}` : "Your organisation is ready. Add the site your team works at to open the workspace."} />
            {D.sites.length > 0 ? <div className="grid gap-2">
              {D.sites.map((x) => (
                <button key={x.id} type="button" onClick={() => finish(x.id)} className="group flex min-h-16 items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-primary hover:bg-primary-subtle/40">
                  <span className="grid size-11 place-items-center rounded-lg bg-surface-sunken font-mono text-xs font-semibold">{x.code}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{x.name}</span><span className="block truncate text-xs text-fg-muted">{x.client}</span></span>
                  {x.id === s.siteId ? <Badge tone="info">Last used</Badge> : <ArrowRight className="size-4 text-fg-muted transition-transform group-hover:translate-x-0.5" aria-hidden />}
                </button>
              ))}
            </div> : <form className="grid gap-4 rounded-xl border border-border bg-surface p-4" onSubmit={(event) => { event.preventDefault(); if (siteName.trim() && siteCode.trim()) void addFirstSite(); }}>
              <Field label={`${s.terms.site} name`} htmlFor="first-site-name"><Input id="first-site-name" className={field} value={siteName} onChange={(e) => { setSiteName(e.target.value); if (!siteCode || siteCode === suggestSiteCode(siteName)) setSiteCode(suggestSiteCode(e.target.value)); }} /></Field>
              <Field label={`${s.terms.site} code`} htmlFor="first-site-code"><Input id="first-site-code" className={cn(field, "font-mono uppercase")} value={siteCode} onChange={(e) => setSiteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12))} /></Field>
              {siteError && <Notice>{siteError}</Notice>}
              <Button type="submit" size="lg" block loading={savingSite} disabled={!siteName.trim() || !siteCode.trim()}>Add {s.terms.site.toLowerCase()} and continue</Button>
            </form>}
            {dataSource === "mock" && <details className="text-sm"><summary className="cursor-pointer text-fg-muted">Prototype: sign in as a different role</summary>
              <div className="mt-2 flex flex-wrap gap-1.5">{roles.map((r) => <button key={r.id} type="button" onClick={() => s.setRoleId(r.id)} className={cn("rounded-full border px-2.5 py-1 text-xs", s.roleId === r.id ? "border-primary bg-primary-subtle" : "border-border")}>{r.name}</button>)}</div>
            </details>}
          </StepPanel>}

          {step === "recover" && <StepPanel key="recover" onSubmit={async (event) => {
              event.preventDefault();
              if (dataSource === "mock") { wait("recover-sent"); return; }
              setBusy(true); setErr(null);
              try { await services.session.resetPassword(id, { code: recoveryCode, password: newPassword }); setPw(""); setRecoveryCode(""); setNewPassword(""); setRecovered(true); setStep("password"); }
              catch (error) { setErr(error instanceof Error ? error.message : "Could not recover the account."); }
              finally { setBusy(false); }
            }}>
            <Back onClick={() => { setErr(null); setStep("email"); }} label="Back to sign in" />
            <Head Icon={KeyRound} title="Recover your account" body={dataSource === "api" ? "Use one of the recovery codes you saved when you created your account. Other signed-in devices will be signed out." : "Use your account recovery details."} />
            <Field label="Work email" htmlFor="recover-email" required><Input id="recover-email" className={field} type="email" inputMode="email" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" /></Field>
            {dataSource === "api" && <>
              <Field label="Recovery code" htmlFor="recover-code" required><Input id="recover-code" className={cn(field, "font-mono")} value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} /></Field>
              <Field label="New password" htmlFor="recover-password" required hint="At least 12 characters"><PasswordInput id="recover-password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} /></Field>
            </>}
            {err && <Notice title="Recovery failed">{err}</Notice>}
            <Button type="submit" size="lg" block loading={busy}>{dataSource === "api" ? "Recover account" : "Send reset link"}</Button>
            <p className="text-center text-xs text-fg-muted">No recovery codes? Ask your organisation&apos;s administrator to reset your access.</p>
          </StepPanel>}
          {step === "recover-sent" && <StepPanel key="recover-sent">
            <Head Icon={Check} title="Check your email" body="If an account matches, a reset link is on its way. It expires in 30 minutes." />
            <Button variant="secondary" size="lg" block onClick={() => setStep("email")}>Back to sign in</Button>
          </StepPanel>}
          {step === "recover-update" && <StepPanel key="recover-update" onSubmit={async (event) => {
              event.preventDefault();
              if (!newPassword || newPassword !== newPasswordAgain) return;
              setBusy(true); setErr(null);
              try { await services.session.updatePassword(newPassword); await services.session.signOut(); window.history.replaceState({}, "", "/prototype"); setStep("email"); setPw(""); }
              catch (error) { setErr(error instanceof Error ? error.message : "Could not update your password."); }
              finally { setBusy(false); }
            }}>
            <Head Icon={Lock} title="Choose a new password" body="Use at least 12 characters. This updates your Vardren sign-in." />
            <Field label="New password" htmlFor="update-password"><PasswordInput id="update-password" value={newPassword} onChange={(value) => { setNewPassword(value); setErr(null); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} /></Field>
            <Field label="Confirm password" htmlFor="update-password-again"><PasswordInput id="update-password-again" value={newPasswordAgain} onChange={setNewPasswordAgain} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} /></Field>
            <PasswordStrength checks={passwordChecks(newPassword, newPasswordAgain)} />
            {err && <Notice>{err}</Notice>}
            <Button type="submit" size="lg" block loading={busy} disabled={!newPassword || newPassword !== newPasswordAgain}>Update password</Button>
          </StepPanel>}
          {step === "change-password" && <StepPanel key="change-password" onSubmit={(event) => { event.preventDefault(); void replaceTemporaryPassword(); }}>
            <Head Icon={Lock} eyebrow="First sign-in" title="Choose your own password" body="You signed in with a temporary password from HR. Choose a password only you know before you continue. Other devices will be signed out." />
            <input type="email" value={id} autoComplete="username" readOnly hidden />
            <Field label="Temporary password" htmlFor="temp-password" required hint="From your sign-in email"><PasswordInput id="temp-password" value={tempPassword} onChange={(value) => { setTempPassword(value); setErr(null); }} autoComplete="current-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} /></Field>
            <Field label="New password" htmlFor="new-password" required><PasswordInput id="new-password" autoFocus value={newPassword} onChange={(value) => { setNewPassword(value); setErr(null); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} /></Field>
            <Field label="Confirm new password" htmlFor="new-password-again" required><PasswordInput id="new-password-again" value={newPasswordAgain} onChange={(value) => { setNewPasswordAgain(value); setErr(null); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} /></Field>
            <PasswordStrength checks={passwordChecks(newPassword, newPasswordAgain)} />
            {err && <Notice>{err}</Notice>}
            <Button type="submit" size="lg" block loading={busy} disabled={!tempPassword || !newPassword || newPassword !== newPasswordAgain}>Save password and continue</Button>
            <button type="button" className="text-center text-sm text-fg-muted underline-offset-2 hover:underline" onClick={async () => { await services.session.signOut().catch(() => undefined); setErr(null); setPw(""); setTempPassword(""); setStep("email"); }}>Sign out</button>
          </StepPanel>}

          {step === "locked" && <StepPanel key="locked">
            <Head Icon={Lock} title="Account temporarily locked" body="Too many unsuccessful attempts. Try again in 15 minutes, or contact your supervisor or administrator to unlock it." />
            <Button variant="secondary" size="lg" block onClick={() => setStep("email")}>Back</Button>
          </StepPanel>}
          {recovered && step === "password" && !err && <Notice tone="success" title="Password updated">Sign in with your new password. Your other devices have been signed out.</Notice>}

          {busy && <p className="sr-only" role="status"><Loader2 /> Working</p>}
        </>}
      </AuthShell>
      <Dialog open={recoveryCodes.length > 0} onOpenChange={() => {}}>
        <DialogContent>
          <DialogHeader><DialogTitle>Save your recovery codes</DialogTitle><DialogDescription>Store these somewhere private, such as a password manager. Each code can be used once to get back into your account. They are shown only once.</DialogDescription></DialogHeader>
          <ol className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface-sunken p-3 font-mono text-sm">{recoveryCodes.map((item, index) => <li key={item} className="flex items-center gap-2"><span className="w-4 text-right text-2xs text-fg-muted">{index + 1}</span><code>{item}</code></li>)}</ol>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(recoveryCodes.join("\n")); setCodesCopied(true); } catch { setCodesCopied(false); } }}>{codesCopied ? <><Check aria-hidden /> Copied</> : "Copy codes"}</Button>
            <Button variant="secondary" onClick={() => { const url = URL.createObjectURL(new Blob([`Vardren recovery codes\n${id}\n\n${recoveryCodes.join("\n")}\n`], { type: "text/plain" })); const link = document.createElement("a"); link.href = url; link.download = "vardren-recovery-codes.txt"; link.click(); URL.revokeObjectURL(url); }}>Download</Button>
          </div>
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={codesSaved} onCheckedChange={(value) => setCodesSaved(!!value)} /> I have saved these codes somewhere safe</label>
          <DialogFooter><Button disabled={!codesSaved} onClick={() => { setRecoveryCodes([]); setCodesSaved(false); setCodesCopied(false); }}>Continue</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Live password rules as a short meter plus a checklist. */
function PasswordStrength({ checks }: { checks: { id: string; label: string; ok: boolean }[] }) {
  const met = checks.filter((check) => check.ok).length;
  return (
    <div className="grid gap-2.5">
      <div aria-hidden className="flex gap-1">{checks.map((check, index) => <span key={check.id} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-200", index < met ? (met === checks.length ? "bg-success" : "bg-primary") : "bg-border")} />)}</div>
      <ul className="grid gap-1.5 text-sm" aria-label="Password requirements">{checks.map((check) => <li key={check.id} className={cn("flex items-center gap-2", check.ok ? "text-success-text" : "text-fg-muted")}>{check.ok ? <Check className="size-4" aria-hidden /> : <span aria-hidden className="size-4 rounded-full border border-border-strong" />}{check.label}<span className="sr-only">{check.ok ? " (met)" : " (not met)"}</span></li>)}</ul>
    </div>
  );
}

/** Six separate boxes for a one-time code. Accepts paste and the phone's one-time-code autofill. */
function CodeInput({ value, onChange, invalid }: { value: string; onChange: (value: string) => void; invalid?: boolean }) {
  const refs = React.useRef<(HTMLInputElement | null)[]>([]);
  const set = (next: string, focus?: number) => { const digits = next.replace(/\D/g, "").slice(0, 6); onChange(digits); if (focus !== undefined) refs.current[Math.min(focus, 5)]?.focus(); };
  return (
    <div className="grid grid-cols-6 gap-2" role="group" aria-label="Verification code">
      {Array.from({ length: 6 }, (_, index) => (
        <input key={index} ref={(element) => { refs.current[index] = element; }} autoFocus={index === 0} inputMode="numeric" autoComplete={index === 0 ? "one-time-code" : "off"} maxLength={6} aria-label={`Digit ${index + 1}`} aria-invalid={invalid}
          value={value[index] ?? ""}
          onChange={(event) => { const typed = event.target.value.replace(/\D/g, ""); if (typed.length > 1) { set(typed, typed.length); return; } const chars = value.padEnd(6, " ").split(""); chars[index] = typed || " "; set(chars.join("").replace(/ /g, ""), typed ? index + 1 : index); }}
          onKeyDown={(event) => { if (event.key === "Backspace" && !value[index] && index > 0) { refs.current[index - 1]?.focus(); onChange(value.slice(0, index - 1)); } if (event.key === "ArrowLeft") refs.current[index - 1]?.focus(); if (event.key === "ArrowRight") refs.current[index + 1]?.focus(); }}
          className={cn("h-14 w-full min-w-0 rounded-xl border bg-surface text-center font-mono text-2xl font-semibold outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30", invalid ? "border-critical" : "border-border-strong")} />
      ))}
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return <div className="flex items-center justify-between"><span className="text-fg-muted">{k}</span><span className={cn(mono && "font-mono text-[13px]")}>{v}</span></div>;
}

