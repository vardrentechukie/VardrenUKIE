import { AlertTriangle, CheckCircle2, Clock, FileCheck2, Lock, MapPin, Radio, ShieldCheck, WifiOff } from "lucide-react";

/** Illustrative interface artwork. Placeholder content only; not real data. */
export function PhoneMock() {
  return (
    <div aria-hidden className="relative mx-auto w-[260px] rounded-[2.4rem] border-[6px] border-(--navy-700) bg-(--vardren-deep-navy) p-2 shadow-2xl shadow-black/40">
      <div className="overflow-hidden rounded-[1.9rem] bg-(--vardren-cloud-grey)">
        <div className="flex items-center justify-between bg-(--vardren-midnight-navy) px-4 pb-3 pt-4 text-white">
          <div><p className="text-[10px] uppercase tracking-widest text-fg-muted">On shift</p><p className="text-sm font-semibold">Queensgate · Night shift</p></div>
          <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-[10px]"><span className="size-1.5 rounded-full bg-(--green-400)" />Online</span>
        </div>
        <div className="grid gap-2 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
            <span className="flex size-9 items-center justify-center rounded-lg bg-(--red-50) text-(--red-700)"><AlertTriangle className="size-4" /></span>
            <div><p className="text-xs font-semibold text-(--vardren-midnight-navy)">Report an incident</p><p className="text-[11px] text-fg-muted">Guided, saved as you type</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
            <span className="flex size-9 items-center justify-center rounded-lg bg-(--blue-50) text-(--blue-700)"><FileCheck2 className="size-4" /></span>
            <div><p className="text-xs font-semibold text-(--vardren-midnight-navy)">Notebook entry</p><p className="text-[11px] text-fg-muted">Finalise and lock</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
            <span className="flex size-9 items-center justify-center rounded-lg bg-(--green-50) text-(--green-700)"><Clock className="size-4" /></span>
            <div><p className="text-xs font-semibold text-(--vardren-midnight-navy)">Chat</p><p className="text-[11px] text-fg-muted">2 broadcasts to acknowledge</p></div>
          </div>
          <div className="mt-1 rounded-xl bg-(--vardren-signal-blue) py-3 text-center text-xs font-semibold text-white">Raise emergency alert</div>
        </div>
      </div>
    </div>
  );
}

export function ConsoleMock() {
  const rows = [
    ["Gate B access fault", "Medium", "Assigned"],
    ["Welfare check · Car park 2", "High", "En route"],
    ["Lost property handed in", "Low", "Logged"],
    ["Crowd density · East concourse", "Medium", "Monitoring"],
  ];
  const tone: Record<string, string> = { High: "bg-(--red-50) text-(--red-700)", Medium: "bg-(--amber-50) text-(--amber-700)", Low: "bg-(--green-50) text-(--green-700)" };
  return (
    <div aria-hidden className="w-full max-w-[520px] overflow-hidden rounded-2xl border border-white/10 bg-(--navy-850) shadow-2xl shadow-black/40">
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <Radio className="size-4 text-(--mk-yellow)" /><p className="text-sm font-semibold text-white">Portal · open incidents</p>
        <span className="ml-auto flex items-center gap-1 text-[11px] text-fg-muted"><MapPin className="size-3" />3 sites</span>
      </div>
      <ul className="divide-y divide-white/5">
        {rows.map(([title, priority, status]) => (
          <li key={title} className="flex items-center gap-3 px-4 py-3">
            <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tone[priority]}`}>{priority}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-white/75">{title}</span>
            <span className="text-xs text-fg-muted">{status}</span>
          </li>
        ))}
      </ul>
      <p className="border-t border-white/10 px-4 py-2 text-[11px] text-fg-muted">Illustrative interface. Not real data.</p>
    </div>
  );
}

export function IntegrityMock() {
  return (
    <div aria-hidden className="rounded-2xl border border-white/10 bg-(--navy-850) p-5 shadow-xl">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-lg bg-white/10 text-(--mk-yellow)"><ShieldCheck className="size-5" /></span>
        <div><p className="text-sm font-semibold text-white">Original · locked</p><p className="text-xs text-fg-muted">Hashed on upload with SHA-256</p></div>
      </div>
      <ol className="mt-5 grid gap-4 border-l border-white/10 pl-5 text-sm">
        {["Uploaded by the officer", "Hash recorded and verified", "Working copy created for review", "Share approved by a supervisor"].map((step) => (
          <li key={step} className="relative text-white/75"><CheckCircle2 className="absolute -left-[30px] top-0.5 size-4 rounded-full bg-(--navy-850) text-(--green-400)" />{step}</li>
        ))}
      </ol>
    </div>
  );
}

export function OfflineMock() {
  return (
    <div aria-hidden className="rounded-2xl border border-border-strong bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-lg bg-(--amber-50) text-(--amber-700)"><WifiOff className="size-5" /></span><div><p className="text-sm font-semibold text-(--vardren-midnight-navy)">No signal in the plant room</p><p className="text-xs text-fg-muted">2 records saved securely on the device</p></div></div>
      <div className="mt-4 grid gap-2 text-sm">
        <div className="flex items-center justify-between rounded-lg bg-surface-sunken px-3 py-2"><span>Patrol check · Level 2</span><Lock className="size-4 text-fg-muted" /></div>
        <div className="flex items-center justify-between rounded-lg bg-surface-sunken px-3 py-2"><span>Incident update</span><Lock className="size-4 text-fg-muted" /></div>
      </div>
      <p className="mt-4 text-xs text-fg-muted">Sent automatically when the connection returns.</p>
    </div>
  );
}
