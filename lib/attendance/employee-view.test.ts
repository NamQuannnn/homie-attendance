import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { employeeTotalsMap } from "./calculations";
import { employeeLeaveSetup } from "./employee-setup";
import { ReportCard } from "@/components/reports/report-card";
import { buildAttendanceWorkbook } from "@/lib/reports/excel";
const employee = {
  id: "h",
  name: "Lê Minh Ngọc Huyền",
  active: true,
  startDate: "2026-12-15",
};
const settings = {
  month: "2026-12",
  standardWorkdays: 25,
  paidLeaveAllowance: 1,
};
test("15 December join on 15 December is one workday across shared screen totals and report/export", () => {
  const totals = employeeTotalsMap([employee], [], settings, "2026-12-15", []);
  // Overview, employee row and detail consume this same entry, including start_date.
  assert.equal(totals.get("h")?.actual, 1);
  const report = renderToStaticMarkup(
    createElement(ReportCard, {
      employee,
      absences: [],
      settings,
      today: "2026-12-15",
      settingsHistory: [],
    }),
  );
  assert.ok(report.includes("1 <small>công</small>"));
  const workbook = buildAttendanceWorkbook(
    { employees: [employee], absences: [], settings: [] },
    settings,
    "2026-12-15",
  );
  assert.equal((workbook[0].data[1][3] as { value: number }).value, 1);
  const edited = employeeTotalsMap(
    [{ ...employee, startDate: "2026-12-14" }],
    [],
    settings,
    "2026-12-15",
    [],
  );
  assert.equal(edited.get("h")?.actual, 2);
});
test("new employee defaults tracking to joining month with zero opening and one monthly credit", () => {
  assert.deepEqual(employeeLeaveSetup(undefined, "2026-12-15"), {
    trackingMonth: "2026-12",
    opening: "0",
  });
  const t = employeeTotalsMap(
    [{ ...employee, leaveTrackingStart: "2026-12-01", leaveOpeningBalance: 0 }],
    [],
    settings,
    "2026-12-15",
    [],
  ).get("h")!;
  assert.equal(t.leave.balance, 1);
  assert.equal(t.leave.remaining, 1);
});
test("legacy setup stays empty unless explicitly confirmed, and existing balances are preserved", () => {
  assert.deepEqual(employeeLeaveSetup(employee, "2026-12-15"), {
    trackingMonth: "",
    opening: "",
  });
  assert.deepEqual(employeeLeaveSetup(employee, "2026-12-15", true), {
    trackingMonth: "2026-12",
    opening: "0",
  });
  const known = {
    ...employee,
    leaveTrackingStart: "2026-12-01",
    leaveOpeningBalance: 3,
  };
  assert.deepEqual(employeeLeaveSetup(known, "2026-12-16"), {
    trackingMonth: "2026-12",
    opening: "3",
  });
});
