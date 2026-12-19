import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { HttpError } from "@/server/auth-session";
import { context } from "@/server/context";
import { payslipFor } from "@/server/payslips";
import { createPayslipPdf } from "@/server/payslip-pdf";

/** A payslip as a PDF, for the person it belongs to (once published) or for payroll staff. Never cached. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { id } = await params;
    const organizationId = z.uuid().optional().parse(new URL(request.url).searchParams.get("organizationId") ?? undefined);
    const ctx = await context(request.headers, organizationId);
    const payslip = await payslipFor(ctx, id, "downloaded");
    const font = await readFile(path.join(process.cwd(), "public", "fonts", "vardren-poppins.woff"));
    const bytes = await createPayslipPdf(payslip, new Uint8Array(font));
    const name = `payslip-${payslip.periodEnd}-${payslip.employeeNumber}`.replace(/[^A-Za-z0-9._-]+/g, "-");
    return new Response(Buffer.from(bytes), { headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof z.ZodError) return Response.json({ error: "Invalid request." }, { status: 400, headers });
    console.error("Payslip PDF failed", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "The payslip could not be created. Please retry." }, { status: 500, headers });
  }
}
