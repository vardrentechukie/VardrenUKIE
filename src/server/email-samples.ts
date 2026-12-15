import type { TemplateData, TemplateId } from "./email-templates";

const U = "https://app.vardren.example/acme";
const soon = "2026-12-22T12:00:00Z";
/** Example data for every template. Used by the preview gallery and the tests, so a new template must be added here. */
export const samples: { [K in TemplateId]: TemplateData<K> } = {
  invitation: { inviter: "Kyle Robb", role: "Supervisor", url: `${U}/invite#sample`, expires: soon },
  accountReady: { name: "Sam Taylor", url: `${U}/workplace` },
  passwordChanged: { name: "Sam Taylor", when: "2026-12-15T09:30:00Z", url: `${U}/profile` },
  newDevice: { name: "Sam Taylor", device: "Chrome on Windows", when: "2026-12-15T09:30:00Z", url: `${U}/profile` },
  accountCredentials: { name: "Sam Taylor", email: "sam.taylor@example.com", password: "Kd7m-Qx4p-Hn9w-Tr2c", url: `${U}/`, expires: soon },
  recoveryCode: { name: "Sam Taylor", code: "482 913", minutes: 15 },
  statementReview: { name: "Alex Morgan", reference: "STM-000142", url: "https://app.vardren.example/statement/approve#sample", expires: soon },
  statementSigned: { reference: "STM-000142", signer: "Alex Morgan", url: `${U}/operations/statements` },
  statementCorrection: { reference: "STM-000142", url: `${U}/operations/statements` },
  leaveRequested: { manager: "Priya Shah", employee: "Sam Taylor", leaveType: "Annual leave", start: "2026-12-28", end: "2027-01-02", days: 4, url: `${U}/hr/leave-requests` },
  leaveDecision: { name: "Sam Taylor", leaveType: "Annual leave", start: "2026-12-28", end: "2027-01-02", decision: "approved", url: `${U}/workplace/leave-requests` },
  onboardingTasks: { name: "Jordan Lee", remaining: 5, startDate: "2027-01-05", url: `${U}/workplace` },
  documentToSign: { name: "Sam Taylor", title: "Lone working policy", due: "2026-12-31", url: `${U}/workplace/documents` },
  qualificationExpiring: { name: "Sam Taylor", item: "SIA licence", expires: "2027-01-09", days: 25, url: `${U}/workplace/documents` },
  trainingBooked: { name: "Sam Taylor", course: "Emergency first aid at work", date: "2027-01-14", location: "Stranraer depot", url: `${U}/workplace` },
  shiftAssigned: { name: "Sam Taylor", site: "Cairnryan Port", date: "2026-12-20", start: "19:00", end: "07:00", role: "Gatehouse", url: `${U}/workplace/shifts` },
  shiftChanged: { name: "Sam Taylor", site: "Cairnryan Port", date: "2026-12-20", start: "19:00", end: "07:00", change: "cancelled", url: `${U}/workplace/shifts` },
  openShifts: { name: "Sam Taylor", count: 3, url: `${U}/workplace/shifts` },
  timesheetDecision: { name: "Sam Taylor", period: "1 to 14 December 2026", decision: "approved", url: `${U}/workplace/timesheets` },
  payslipReady: { name: "Sam Taylor", period: "December 2026", url: `${U}/workplace` },
  approvalWaiting: { name: "Priya Shah", label: "Leave requests", count: 4, url: `${U}` },
  incidentEscalation: { name: "Priya Shah", site: "Cairnryan Port", level: "Supervisor", url: `${U}/operations/incidents` },
  weeklyDigest: { name: "Sam Taylor", lines: ["You are on shift Monday, Tuesday and Friday.", "Your SIA licence is due for renewal in 25 days.", "2 open shifts match your availability."], url: `${U}/workplace` },
  applicationReceived: { name: "Jordan Lee", role: "Security Officer", company: "Acme Security" },
  interviewInvite: { name: "Jordan Lee", role: "Security Officer", when: "2026-12-18T10:00:00Z", where: "Acme Security, 12 Harbour Street, Stranraer", url: `${U}/careers` },
  offerExtended: { name: "Jordan Lee", role: "Security Officer", company: "Acme Security", url: `${U}/offer#sample`, expires: "2026-12-23" },
  demoRequestReceived: { name: "Jordan Lee", company: "Acme Security" },
  demoRequestInternal: { name: "Jordan Lee", email: "jordan@acme.example", company: "Acme Security", role: "Operations Director", size: "101-500", message: "We run rostering in spreadsheets and want to see the compliance matrix." },
  companyWelcome: { name: "Kyle", company: "Acme Security", url: `${U}`, expires: soon },
  companySuspended: { name: "Kyle", company: "Acme Security", reason: "The subscription is overdue.", contact: "support@vardren.example" },
  companyReinstated: { name: "Kyle", company: "Acme Security", url: `${U}` },
  supportAccess: { name: "Kyle", company: "Acme Security", minutes: 30, reason: "Help with the rota import" },
};
