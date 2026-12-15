"use client";
import * as React from "react";
import { Building2, KeyRound, ShieldCheck, Smartphone, MapPin, ArrowLeft, Check, Mail, Lock, Loader2, UserRound, Eye, EyeOff } from "lucide-react";
import { emailProblem, firstInvalidStep, passwordChecks, signupStepLabels, signupSteps, slugify, suggestSiteCode, validateSignupStep, type SignupDraft, type SignupField, type SignupStep, type StepErrors } from "@/domain/auth-steps";
import { cn } from "@/lib/utils";
import { Wordmark, PoweredByVardren } from "@/components/brand/wordmark";
import { useBrand } from "@/lib/brand-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { roles } from "@/config/roles";
import { services, dataSource } from "@/services";
import { OrganizationSelectionRequired, MfaEnrollmentRequired, type WorkspaceSession } from "@/services/contracts";
import { AccountSecurity } from "./account-security";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useVardren, D } from "./store";

type Step = "org" | "email" | "password" | "mfa" | "device" | "site" | "recover" | "recover-sent" | "recover-update" | "signup" | "signup-sent" | "locked";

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
  const [organizationName, setOrganizationName] = React.useState("");
  const [organizationCode, setOrganizationCode] = React.useState("");
  const [firstSite, setFirstSite] = React.useState("");
  const [firstSiteCode, setFirstSiteCode] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [newPasswordAgain, setNewPasswordAgain] = React.useState("");
  const [siteName, setSiteName] = React.useState("");
  const [siteCode, setSiteCode] = React.useState("");
  const [siteError, setSiteError] = React.useState<string | null>(null);
  const [savingSite, setSavingSite] = React.useState(false);
  const wait = (next: Step) => { setBusy(true); setTimeout(() => { setBusy(false); setStep(next); }, 700); };
  const finish = (siteId: string) => {
    s.setSiteId(siteId);
    s.nav.reset("home");
    s.setSurface("hub");
  };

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
      else setErr(error instanceof Error ? error.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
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
    if(dataSource!=="api"||new URLSearchParams(window.location.search).has("auth"))return;
    let active=true;
    void services.session.currentWorkspace().then((result)=>{
      if(!active||authInteraction.current)return;
      applyLogin(result);setStep("site");
    }).catch((error)=>{
      if(!active||authInteraction.current)return;
      if(error instanceof OrganizationSelectionRequired){setAvailableOrganizations(error.organizations);setOrg(error.organizations[0]?.id??"");setStep("org");}
      else if(error instanceof MfaEnrollmentRequired)setStep("device");
    });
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
      else { applyLogin(signedIn); s.setAuthenticatedRoleId("org-admin"); setStep("site"); }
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

  return (
    <div onClickCapture={()=>{authInteraction.current=true;}} onChangeCapture={()=>{authInteraction.current=true;}} className="grid h-full overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="glow-top relative hidden flex-col justify-between overflow-hidden border-r border-border bg-background p-10 text-fg lg:flex">
        <div aria-hidden className="grid-fade pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative z-10"><Wordmark tenant tone="auto" height={30} /></div>
        <div className="relative z-10 grid gap-4">
          {loginBrand?.login.headline ? <p className="text-4xl font-semibold leading-[1.1] tracking-[-0.03em] text-fg">{loginBrand.login.headline}</p> : <p className="text-4xl font-semibold leading-[1.1] tracking-[-0.03em] text-fg">Your workforce.<br />Your operations.<br />One platform.</p>}
          <p className="max-w-sm text-fg-muted">{loginBrand?.login.message || "One platform for officers, stewards, responders and control rooms. Built for the shift, not the desk."}</p>
          <PoweredByVardren className="text-nav-muted" />
        </div>
        <div className="relative z-10 grid gap-2 text-sm text-nav-muted">
          <p className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Access is restricted to authorised personnel of your organisation.</p>
          <p className="flex items-center gap-2"><Lock className="size-4 text-primary" /> Every sign-in is recorded. Records you view are audited.</p>
        </div>
        <svg aria-hidden className="absolute -right-24 bottom-24 size-[420px] text-border-strong" viewBox="0 0 200 200"><circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeWidth="1" /><circle cx="100" cy="100" r="70" fill="none" stroke="currentColor" strokeWidth="1" /><circle cx="100" cy="100" r="42" fill="none" stroke="currentColor" strokeWidth="1" /><circle cx="142" cy="100" r="6" fill="#2563EB" /></svg>
      </aside>

      <main className="flex min-h-full flex-col bg-background">
        <div className="flex items-center justify-between p-5 lg:hidden"><Wordmark tenant tone="auto" height={26} /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 pb-10 lg:max-w-md">
          {progress >= 0 && <StepProgress labels={loginLabels} current={progress} />}
          {step === "signup" && <StepProgress labels={signupSteps.map((item) => signupStepLabels[item])} current={signupSteps.indexOf(signupStep)} />}

          {step === "org" && <>
            <Head Icon={Building2} title="Sign in to Vardren" body="Choose your organisation. Your administrator may have set this up for you." />
            <div className="grid gap-2">
              {(dataSource === "api" ? availableOrganizations.map((item) => ({ id: item.id, name: item.name, meta: item.slug })) : [{ id: "meridian", name: D.ORG.name, meta: "meridian.vardren.app" }, { id: "harbour", name: "Harbour Point Facilities", meta: "harbourpoint.vardren.app" }]).map((o) => (
                <button key={o.id} onClick={() => setOrg(o.id)} className={cn("flex items-center gap-3 rounded-lg border p-3 text-left", org === o.id ? "border-primary bg-primary-subtle/50" : "border-border bg-surface")}>
                  <span className="grid size-10 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">{o.name[0]}</span>
                  <span className="flex-1"><span className="block text-sm font-semibold">{o.name}</span><span className="font-mono text-xs text-fg-muted">{o.meta}</span></span>
                  {org === o.id && <Check className="size-5 text-primary" />}
                </button>
              ))}
            </div>
            {dataSource === "mock" && <Field label="Or enter organisation code"><Input placeholder="e.g. MERIDIAN" /></Field>}
            <Button size="lg" block loading={busy} onClick={() => dataSource === "api" ? availableOrganizations.length ? (async () => { setBusy(true); try { applyLogin(await services.session.currentWorkspace(org)); setStep("site"); } catch (error) { if(error instanceof MfaEnrollmentRequired)setStep("device");else setErr(error instanceof Error ? error.message : "Could not open the selected organization."); } finally { setBusy(false); } })() : setStep("email") : wait("email")}>Continue</Button>
          </>}

          {step === "email" && <form className="grid min-w-0 gap-5" onSubmit={continueWithEmail} noValidate>
            {dataSource === "mock" && <Back onClick={() => setStep("org")} />}
            <Head Icon={KeyRound} title="Sign in" body={dataSource === "api" ? "Enter the email address for your organisation account." : D.ORG.name} />
            {dataSource === "mock" && <><Button type="button" variant="secondary" size="lg" block onClick={() => wait("mfa")}><span className="grid size-5 place-items-center rounded-sm bg-[#2563EB] text-2xs font-bold text-white">M</span> Continue with Microsoft</Button>
            <div className="flex items-center gap-3 text-xs text-fg-muted"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div></>}
            <Field label="Email" htmlFor="signin-email" required error={err ?? undefined}><Input id="signin-email" type="email" inputMode="email" autoFocus value={id} onChange={(e) => { setId(e.target.value); setErr(null); }} autoComplete="username" placeholder="name@organisation.com" aria-invalid={!!err} /></Field>
            <Button type="submit" size="lg" block>Continue</Button>
            {dataSource === "mock" && <button type="button" className="text-center text-xs text-fg-muted underline-offset-2 hover:underline" onClick={() => setStep("locked")}>Preview: locked account state</button>}
            {dataSource === "api" && <p className="text-center text-sm text-fg-secondary">New to Vardren? <button type="button" className="font-medium text-link" onClick={() => { setErr(null); setSignupErrors({}); setSignupStep("you"); setStep("signup"); }}>Set up your organisation</button></p>}
          </form>}

          {step === "password" && <form className="grid min-w-0 gap-5" onSubmit={(event) => { event.preventDefault(); void signIn(); }} noValidate>
            <Back onClick={() => { setErr(null); setStep("email"); }} />
            <Head Icon={Lock} title="Enter your password" body={dataSource === "api" ? "Sign in with your organisation account." : D.ORG.name} />
            <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm">
              <Mail className="size-4 shrink-0 text-fg-muted" aria-hidden /><span className="min-w-0 flex-1 truncate font-medium">{id}</span>
              <button type="button" className="shrink-0 font-medium text-link" onClick={() => { setErr(null); setPw(""); setStep("email"); }}>Change</button>
            </div>
            <input type="email" value={id} autoComplete="username" readOnly hidden />
            <Field label="Password" htmlFor="signin-password" required error={err ?? undefined}>
              <PasswordInput id="signin-password" value={pw} onChange={(value) => { setPw(value); setErr(null); }} autoComplete="current-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} invalid={!!err} />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <label className="inline-flex items-center gap-2"><Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} /> Remember me on this device</label>
              <button type="button" className="font-medium text-link" onClick={() => { setErr(null); setStep("recover"); }}>Forgot password?</button>
            </div>
            <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
          </form>}

          {step === "signup" && <form className="grid min-w-0 gap-5" onSubmit={nextSignupStep} noValidate>
            <Back onClick={backSignupStep} />
            {signupStep === "you" && <>
              <Head Icon={UserRound} title="Set up your organisation" body="Start with the first administrator account. You can invite your team once you are in." />
              <Field label="Your name" htmlFor="signup-fullName" required error={signupErrors.fullName}><Input id="signup-fullName" autoFocus value={fullName} onChange={(e) => { setFullName(e.target.value); clearSignupError("fullName"); }} autoComplete="name" aria-invalid={!!signupErrors.fullName} /></Field>
              <Field label="Work email" htmlFor="signup-email" required hint="You will sign in with this address." error={signupErrors.email}><Input id="signup-email" type="email" inputMode="email" value={id} onChange={(e) => { setId(e.target.value); clearSignupError("email"); }} autoComplete="email" aria-invalid={!!signupErrors.email} /></Field>
            </>}
            {signupStep === "password" && <>
              <Head Icon={Lock} title="Choose a password" body="Use a long passphrase you do not use anywhere else." />
              <input type="email" value={id} autoComplete="username" readOnly hidden />
              <Field label="Password" htmlFor="signup-password" required error={signupErrors.password}><PasswordInput id="signup-password" autoFocus value={pw} onChange={(value) => { setPw(value); clearSignupError("password"); clearSignupError("passwordAgain"); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} invalid={!!signupErrors.password} /></Field>
              <Field label="Confirm password" htmlFor="signup-passwordAgain" required error={signupErrors.passwordAgain}><PasswordInput id="signup-passwordAgain" value={passwordAgain} onChange={(value) => { setPasswordAgain(value); clearSignupError("passwordAgain"); }} autoComplete="new-password" shown={showPassword} onToggle={() => setShowPassword((value) => !value)} invalid={!!signupErrors.passwordAgain} /></Field>
              <ul className="grid gap-1 text-sm" aria-label="Password requirements">{passwordChecks(pw, passwordAgain).map((check) => <li key={check.id} className={cn("flex items-center gap-2", check.ok ? "text-success-text" : "text-fg-muted")}>{check.ok ? <Check className="size-4" aria-hidden /> : <span aria-hidden className="size-4 rounded-full border border-border-strong" />}{check.label}<span className="sr-only">{check.ok ? " (met)" : " (not met)"}</span></li>)}</ul>
              <p className="text-xs text-fg-muted">After your account is created you will see recovery codes once. Save them: they are the only way back in if you forget your password.</p>
            </>}
            {signupStep === "organisation" && <>
              <Head Icon={Building2} title="Your organisation" body="The company your team works for. You can change branding and settings later in Administration." />
              <Field label="Organisation name" htmlFor="signup-organizationName" required error={signupErrors.organizationName}><Input id="signup-organizationName" autoFocus value={organizationName} onChange={(e) => { setOrganizationName(e.target.value); clearSignupError("organizationName"); if (!codeEdited) { setOrganizationCode(slugify(e.target.value)); clearSignupError("organizationCode"); } }} autoComplete="organization" aria-invalid={!!signupErrors.organizationName} /></Field>
              <Field label="Organisation code" htmlFor="signup-organizationCode" required hint="Letters, numbers and hyphens. Used in your organisation's sign-in address." error={signupErrors.organizationCode}><Input id="signup-organizationCode" value={organizationCode} onChange={(e) => { setCodeEdited(true); setOrganizationCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-")); clearSignupError("organizationCode"); }} placeholder="e.g. northgate-security" autoCapitalize="none" spellCheck={false} aria-invalid={!!signupErrors.organizationCode} /></Field>
            </>}
            {signupStep === "site" && <>
              <Head Icon={MapPin} title={`Your first ${s.terms.site.toLowerCase()}`} body="Where your officers work. Add the rest of your sites once you are signed in." />
              <Field label={`${s.terms.site} name`} htmlFor="signup-siteName" required error={signupErrors.siteName}><Input id="signup-siteName" autoFocus value={firstSite} onChange={(e) => { setFirstSite(e.target.value); clearSignupError("siteName"); if (!siteCodeEdited) { setFirstSiteCode(suggestSiteCode(e.target.value)); clearSignupError("siteCode"); } }} aria-invalid={!!signupErrors.siteName} /></Field>
              <Field label={`${s.terms.site} code`} htmlFor="signup-siteCode" required hint="2–12 characters, for example HQ" error={signupErrors.siteCode}><Input id="signup-siteCode" value={firstSiteCode} onChange={(e) => { setSiteCodeEdited(true); setFirstSiteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12)); clearSignupError("siteCode"); }} autoCapitalize="characters" spellCheck={false} aria-invalid={!!signupErrors.siteCode} /></Field>
            </>}
            {signupStep === "review" && <>
              <Head Icon={ShieldCheck} title="Check and create" body="Make sure these are right. You become the organisation's first administrator." />
              <dl className="grid min-w-0 grid-cols-1 divide-y divide-border rounded-lg border border-border bg-surface text-sm">
                {([["you", "Name", fullName], ["you", "Email", id], ["password", "Password", "•".repeat(Math.min(pw.length, 16))], ["organisation", "Organisation", organizationName], ["organisation", "Code", organizationCode], ["site", s.terms.site, `${firstSite} (${firstSiteCode})`]] as const).map(([target, label, value]) => (
                  <div key={label} className="flex min-w-0 items-center gap-3 px-3 py-2.5"><dt className="w-20 shrink-0 text-fg-muted sm:w-24">{label}</dt><dd className="min-w-0 flex-1 truncate font-medium">{value}</dd><button type="button" className="shrink-0 text-link" onClick={() => setSignupStep(target)}>Edit<span className="sr-only"> {label}</span></button></div>
                ))}
              </dl>
            </>}
            {err && <p role="alert" className="text-sm text-critical-text">{err}</p>}
            <Button type="submit" size="lg" block loading={busy}>{signupStep === "review" ? "Create account" : "Continue"}</Button>
            {signupStep === "you" && <p className="text-center text-sm text-fg-secondary">Already have an account? <button type="button" className="font-medium text-link" onClick={() => { setErr(null); setStep("email"); }}>Sign in</button></p>}
          </form>}
          {step === "signup-sent" && <>
            <Head Icon={Mail} title="Confirm your email" body="Use the link in your email, then sign in on this device to finish setting up your organisation and first site." />
            <Button variant="secondary" size="lg" block onClick={() => setStep("email")}>Back to sign in</Button>
          </>}

          {step === "mfa" && <>
            <Back onClick={() => setStep("email")} />
            <Head Icon={ShieldCheck} title="Verify it's you" body="Enter the 6-digit code from your authenticator app." />
            {err && <p className="text-sm text-critical-text" role="alert">{err}</p>}
            <Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="h-14 text-center font-mono text-2xl tracking-[0.5em]" placeholder="······" aria-label="Verification code" />
            <Button size="lg" block loading={busy} disabled={code.length < 6} onClick={verifyCode}>Verify</Button>
            <div className="grid gap-2 text-sm">
            </div>
          </>}

          {step === "device" && (dataSource === "api" ? <>
            <Head Icon={ShieldCheck} title="Secure your account" body="Your organisation requires an authenticator before you can open its workspace."/>
            <AccountSecurity/>
            {err&&<p role="alert" className="text-sm text-critical-text">{err}</p>}
            <Button loading={busy} onClick={async()=>{setBusy(true);try{applyLogin(await services.session.currentWorkspace());setStep("site");}catch(error){setErr(error instanceof Error?error.message:"Complete authenticator setup first.");}finally{setBusy(false);}}}>Continue to workspace</Button>
          </> : <>
            <Head Icon={Smartphone} title="Register this device" body="Vardren stores records on approved devices only, encrypted, so you can keep working without signal." />
            <div className="grid gap-2 rounded-lg border border-border bg-surface p-4 text-sm">
              <Row k="Device" v="Zebra TC58" /><Row k="Device ID" v="OPR-DEV-0193" mono /><Row k="Encryption" v={<Badge tone="success"><Check /> Enabled</Badge>} /><Row k="Screen lock" v={<Badge tone="success"><Check /> PIN set</Badge>} />
            </div>
            <p className="text-xs text-fg-muted">Your administrator can remotely wipe Vardren data from this device if it is lost. Personal data on the device is not accessed.</p>
            <Button size="lg" block loading={busy} onClick={() => wait("site")}>Register device</Button>
          </>)}

          {step === "site" && <>
            <Head Icon={MapPin} title={`Choose your ${s.terms.site.toLowerCase()}`} body={`Signed in as ${D.me.name} · ${s.role.name}`} />
            {D.sites.length > 0 ? <div className="grid gap-2">
              {D.sites.map((x) => (
                <button key={x.id} onClick={() => finish(x.id)} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3 text-left hover:border-primary">
                  <span className="grid size-10 place-items-center rounded-md bg-neutral-subtle font-mono text-xs font-semibold">{x.code}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{x.name}</span><span className="block truncate text-xs text-fg-muted">{x.client}</span></span>
                  {x.id === s.siteId && <Badge tone="info">Last used</Badge>}
                </button>
              ))}
            </div> : <div className="grid gap-3 rounded-lg border border-border bg-surface p-4">
              <p className="text-sm text-fg-secondary">Add your first site to finish organisation setup.</p>
              <Field label="Site name" error={siteError ?? undefined}><Input value={siteName} onChange={(e) => setSiteName(e.target.value)} /></Field>
              <Field label="Site code"><Input value={siteCode} onChange={(e) => setSiteCode(e.target.value.toUpperCase())} /></Field>
              <Button size="lg" block loading={savingSite} disabled={!siteName.trim() || !siteCode.trim()} onClick={addFirstSite}>Add site</Button>
            </div>}
            {dataSource === "mock" && <details className="text-sm"><summary className="cursor-pointer text-fg-muted">Prototype: sign in as a different role</summary>
              <div className="mt-2 flex flex-wrap gap-1.5">{roles.map((r) => <button key={r.id} onClick={() => s.setRoleId(r.id)} className={cn("rounded-full border px-2.5 py-1 text-xs", s.roleId === r.id ? "border-primary bg-primary-subtle" : "border-border")}>{r.name}</button>)}</div>
            </details>}
          </>}

          {step === "recover" && <>
            <Back onClick={() => setStep("email")} />
            <Head Icon={Mail} title="Reset your password" body={dataSource === "api" ? "Use one of your saved recovery codes to set a new password. Existing sessions will be revoked." : "Use your account recovery details."} />
            <Field label="Email" required error={err ?? undefined}><Input type="email" value={id} onChange={(e) => setId(e.target.value)} /></Field>
            {dataSource === "api" && <>
              <Field label="Recovery code"><Input value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} autoComplete="off" /></Field>
              <Field label="New password" hint="At least 12 characters"><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" /></Field>
            </>}
            <Button size="lg" block loading={busy} onClick={async () => {
              if (dataSource === "mock") { wait("recover-sent"); return; }
              setBusy(true); setErr(null);
              try { await services.session.resetPassword(id, { code: recoveryCode, password: newPassword }); setPw(""); setStep("email"); setRecoveryCode(""); setNewPassword(""); }
              catch (error) { setErr(error instanceof Error ? error.message : "Could not send the reset link."); }
              finally { setBusy(false); }
            }}>{dataSource === "api" ? "Recover account" : "Send reset link"}</Button>
          </>}
          {step === "recover-sent" && <>
            <Head Icon={Check} title="Check your email" body="If an account matches, a reset link is on its way. It expires in 30 minutes." />
            <Button variant="secondary" size="lg" block onClick={() => setStep("email")}>Back to sign in</Button>
          </>}
          {step === "recover-update" && <>
            <Head Icon={Lock} title="Choose a new password" body="Use at least 12 characters. This updates your Vardren sign-in." />
            <Field label="New password" error={err ?? undefined}><Input type="password" value={newPassword} onChange={(e) => { setNewPassword(e.target.value); setErr(null); }} autoComplete="new-password" /></Field>
            <Field label="Confirm password"><Input type="password" value={newPasswordAgain} onChange={(e) => setNewPasswordAgain(e.target.value)} autoComplete="new-password" /></Field>
            <Button size="lg" block loading={busy} disabled={!newPassword || newPassword !== newPasswordAgain} onClick={async () => {
              setBusy(true); setErr(null);
              try { await services.session.updatePassword(newPassword); await services.session.signOut(); window.history.replaceState({}, "", "/prototype"); setStep("email"); setPw(""); }
              catch (error) { setErr(error instanceof Error ? error.message : "Could not update your password."); }
              finally { setBusy(false); }
            }}>Update password</Button>
          </>}
          {step === "locked" && <>
            <Head Icon={Lock} title="Account temporarily locked" body="Too many unsuccessful attempts. Try again in 15 minutes, or contact your supervisor or administrator to unlock it." />
            <Button variant="secondary" size="lg" block onClick={() => setStep("email")}>Back</Button>
          </>}

          {busy && <p className="sr-only" role="status"><Loader2 /> Working</p>}
        </div>
        <Dialog open={recoveryCodes.length > 0} onOpenChange={() => {}}>
          <DialogContent>
            <DialogHeader><DialogTitle>Save your recovery codes</DialogTitle><DialogDescription>Store these privately. Each code can recover your local account if you lose access. They are shown only once.</DialogDescription></DialogHeader>
            <div className="grid gap-2 rounded-md border border-border bg-surface-sunken p-3 font-mono text-xs">{recoveryCodes.map((code) => <code key={code}>{code}</code>)}</div>
            <DialogFooter><Button onClick={() => setRecoveryCodes([])}>I have saved my codes</Button></DialogFooter>
          </DialogContent>
        </Dialog>
        <p className="px-6 pb-6 text-center text-xs text-fg-muted">Vardren · secure access for authorised personnel</p>
      </main>
    </div>
  );
}

function Head({ Icon, title, body }: { Icon: React.ElementType; title: string; body: string }) {
  return <div className="grid gap-2"><Icon className="size-7 text-primary" /><h1 className="text-2xl font-semibold tracking-tight">{title}</h1><p className="text-sm text-fg-secondary">{body}</p></div>;
}
function Back({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"><ArrowLeft className="size-4" /> Back</button>;
}
function Row({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return <div className="flex items-center justify-between"><span className="text-fg-muted">{k}</span><span className={cn(mono && "font-mono text-[13px]")}>{v}</span></div>;
}

/** Labelled progress for a multistep flow. Shows every step's name on wider screens and "Step n of N" everywhere. */
function StepProgress({ labels, current }: { labels: string[]; current: number }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-medium text-fg-muted" aria-live="polite">Step {current + 1} of {labels.length} · <span className="text-fg">{labels[current]}</span></p>
      <ol className="flex gap-1.5" aria-label="Progress">{labels.map((label, index) => <li key={label} aria-current={index === current ? "step" : undefined} className="grid flex-1 gap-1"><span className={cn("h-1 rounded-full", index <= current ? "bg-primary" : "bg-border")} /><span className={cn("hidden truncate text-2xs sm:block", index === current ? "text-fg" : "text-fg-muted")}>{label}</span></li>)}</ol>
    </div>
  );
}

function PasswordInput({ id, value, onChange, autoComplete, shown, onToggle, invalid, autoFocus }: { id: string; value: string; onChange: (value: string) => void; autoComplete: string; shown: boolean; onToggle: () => void; invalid?: boolean; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <Input id={id} type={shown ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} autoCapitalize="none" spellCheck={false} className="pr-11" aria-invalid={invalid} />
      <button type="button" onClick={onToggle} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-fg-muted hover:text-fg" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}>{shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
    </div>
  );
}
