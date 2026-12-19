# Payroll

Vardren prepares payroll. It calculates **gross pay** exactly and hands the figures to a payroll provider. It does not calculate PAYE, National Insurance, pension or student loan (decision of 19 December 2026). Provider-calculated deductions are imported onto the payslip (stage 3).

## Pay runs (stage 1)
- A pay run is a snapshot of one **approved** pay period, one line per employee. States: `draft` → `approved` → `locked`.
- Inputs: approved timesheets wholly inside the period, approved allowances and expenses dated in the period, and approved deductions (agreed, with their written authority recorded). Rates come from Pay rates: employee rate, then role rate (matched to job title), then default; the latest started active rate wins.
- Money is whole pence and time is whole minutes. Each element is rounded half up once. Amounts are never held as floating-point numbers.
- Approval needs `payroll.approve`, no blocking issue (for example no pay rate), and an up-to-date calculation. Approving claims every source record in `pay_run_sources` (one claim per record, enforced by the primary key), so nothing can be paid by two runs. Reopening releases the claims.
- Locking is final. A database trigger refuses any change to a locked run, its lines or its claims. Corrections go into the next run as adjustments, each recorded in the append-only `pay_run_amendments` table with who, when and why.
- Optional company setting: the person who calculated a run cannot approve it.

## Not covered yet
Night premium (timesheets do not record night hours), holiday pay, statutory sick or family pay, minimum wage checks, the first customer's overtime rules (overtime is the timesheet split times the rate's multiplier).

## Export layouts (stage 2)
- A layout is a company's own CSV definition: columns in order, heading, value, number and date format (pounds or pence, decimal hours, minutes, UK or ISO dates), separator, quoting, line endings, byte order mark, and either one row per employee or one row per pay element. Fixed-value columns are supported.
- Two generic layouts ship with Vardren. **No named provider preset is shipped**: the official pages checked (BrightPay's CSV import help) describe fields to map in the provider's own screen and give no fixed header order, so a preset would be a guess. Build a layout to the provider's instructions instead.
- Exporting needs `payroll.approve` and an approved or locked run. A National Insurance number column also needs `hr.sensitive`. Typed text that could run as a spreadsheet formula is made safe; figures are never altered.
- Every export is recorded (layout used, row count, SHA-256). "Download again" regenerates the file from the saved layout and refuses if the run has changed since, so a file and its record cannot drift apart.

## Payslips (stage 3)
- Payslips are created from a **locked** run, one per employee, as a snapshot (employer, employee, period, pay date, every element, gross, expenses, agreed deductions). A published payslip cannot be changed or deleted (database trigger).
- Vardren holds no tax rates. After the provider has run payroll, upload its report: map columns (PAYE, NI, pension, student loan, other, net pay, tax code, year-to-date figures) and check first. The check is a dry run; nothing is saved unless every row is valid. Figures must reconcile to the penny: net pay = gross + expenses − agreed deductions − provider deductions. If net pay is not supplied it is calculated and labelled so. Negative provider amounts (refunds) are refused in this version.
- Publishing makes a payslip visible to the employee (My Workplace → Payslips) and downloadable as a PDF. Only payslips with imported figures can be published. Payroll staff can view and download any payslip; each view or download is audited. The National Insurance number shows only to people with `hr.sensitive`.
- "Gross in Vardren pay runs this tax year" is computed from locked runs (tax year starting 6 April). Provider year-to-date figures are shown separately, labelled as the provider's.
- Not done: email or push notification on publish, tax code and bank details collection, and any claim that the layout meets a legal format; the layout is Vardren's own.
