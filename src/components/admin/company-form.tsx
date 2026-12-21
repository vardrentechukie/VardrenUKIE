"use client";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { billingFrequencies, companyDetailsSchema, currencies, DEFAULT_TRIAL_DAYS, jurisdictions, timezones, type CompanyDetails } from "@/domain/platform/company";

/** Every field is text in the form and validated by the same schema the server uses. */
export type CompanyFormValues = {
  registeredName: string; tradingName: string; companyNumber: string; addressLine1: string; addressLine2: string; city: string; postcode: string; country: string; phone: string; email: string; website: string;
  contactName: string; contactTitle: string; contactEmail: string; contactPhone: string;
  billingFrequency: string; employeeAllowance: string; subscriptionStartsOn: string; trialEndsOn: string; timezone: string; currency: string; jurisdiction: string; accountStatus: string;
};

const isoDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * 864e5).toISOString().slice(0, 10);
export const emptyCompany = (): CompanyFormValues => ({
  registeredName: "", tradingName: "", companyNumber: "", addressLine1: "", addressLine2: "", city: "", postcode: "", country: "GB", phone: "", email: "",
  website: "", contactName: "", contactTitle: "", contactEmail: "", contactPhone: "", billingFrequency: "monthly", employeeAllowance: "50", subscriptionStartsOn: isoDay(), trialEndsOn: isoDay(DEFAULT_TRIAL_DAYS),
  timezone: "Europe/London", currency: "GBP", jurisdiction: "england-wales", accountStatus: "trial",
});

/** What the schema says is wrong, by field, in the form's own field names. */
export function companyErrors(values: CompanyFormValues): { details: CompanyDetails | null; errors: Partial<Record<keyof CompanyFormValues, string>> } {
  const parsed = companyDetailsSchema.safeParse(values);
  if (parsed.success) return { details: parsed.data, errors: {} };
  const errors: Partial<Record<keyof CompanyFormValues, string>> = {};
  for (const issue of parsed.error.issues) { const key = String(issue.path[0]) as keyof CompanyFormValues; errors[key] ??= issue.message.startsWith("Too small") || issue.message.startsWith("Invalid") ? "Check this field." : issue.message; }
  return { details: null, errors };
}

const selectClass = "h-10 w-full rounded-md border border-border bg-surface-raised px-2 text-sm";
type Props = { values: CompanyFormValues; onChange: (values: CompanyFormValues) => void; errors: Partial<Record<keyof CompanyFormValues, string>>; showErrors: boolean };

export function CompanyFields({ values, onChange, errors, showErrors }: Props) {
  const set = (key: keyof CompanyFormValues) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...values, [key]: event.target.value });
  const field = (key: keyof CompanyFormValues, label: string, input?: React.ReactNode, hint?: string, required = true) => (
    <label className="grid content-start gap-1 text-sm font-medium">{label}{!required && <span className="font-normal text-fg-muted"> (optional)</span>}
      {input ?? <Input value={values[key]} onChange={set(key)} aria-invalid={showErrors && !!errors[key]} />}
      {hint && !(showErrors && errors[key]) && <span className="text-xs font-normal text-fg-muted">{hint}</span>}
      {showErrors && errors[key] && <span role="alert" className="text-xs font-normal text-critical-text">{errors[key]}</span>}</label>);
  const select = (key: keyof CompanyFormValues, options: readonly { value: string; label: string }[]) => <select value={values[key]} onChange={set(key)} className={selectClass}>{options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>;
  return <div className="grid gap-5">
    <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">Company</legend>
      {field("registeredName", "Registered company name")}{field("tradingName", "Trading name", undefined, "Shown to the company's staff. Defaults to the registered name.", false)}
      {field("companyNumber", "Company registration number", undefined, "Companies House number, for example SC123456.", false)}{field("website", "Website", undefined, "https://", false)}
      {field("addressLine1", "Registered address")}{field("addressLine2", "Address line 2", undefined, undefined, false)}
      {field("city", "Town or city")}{field("postcode", "Postcode")}
      {field("country", "Country", select("country", [{ value: "GB", label: "United Kingdom" }]))}
      {field("phone", "Company telephone number")}{field("email", "Company email address", <Input type="email" value={values.email} onChange={set("email")} />)}
    </fieldset>
    <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">Primary contact</legend>
      {field("contactName", "Full name")}{field("contactTitle", "Job title")}
      {field("contactEmail", "Email address", <Input type="email" value={values.contactEmail} onChange={set("contactEmail")} />)}{field("contactPhone", "Telephone number")}
    </fieldset>
    <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">Account</legend>
      {field("accountStatus", "Account status", select("accountStatus", [{ value: "trial", label: "Trial" }, { value: "active", label: "Active" }]))}
      {field("trialEndsOn", "Trial ends", <Input type="date" value={values.trialEndsOn} onChange={set("trialEndsOn")} disabled={values.accountStatus !== "trial"} />, undefined, values.accountStatus === "trial")}
      {field("subscriptionStartsOn", "Subscription start date", <Input type="date" value={values.subscriptionStartsOn} onChange={set("subscriptionStartsOn")} />)}
      {field("billingFrequency", "Billing frequency", select("billingFrequency", billingFrequencies.map((value) => ({ value, label: value === "monthly" ? "Monthly" : "Annual" }))))}
      {field("employeeAllowance", "Employee allowance", <Input type="number" min={1} max={100000} value={values.employeeAllowance} onChange={set("employeeAllowance")} />, "Active employee accounts the company may have.")}
      {field("jurisdiction", "Jurisdiction", select("jurisdiction", jurisdictions.map((item) => ({ value: item.id, label: item.label }))))}
      {field("timezone", "Time zone", select("timezone", timezones.map((value) => ({ value, label: value }))))}
      {field("currency", "Currency", select("currency", currencies.map((value) => ({ value, label: value }))))}
    </fieldset>
  </div>;
}
