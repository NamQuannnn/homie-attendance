import { test } from "node:test";
import assert from "node:assert/strict";
import { employeeTotalsToDate, leaveLedger } from "./calculations";
import { buildAttendanceWorkbook } from "@/lib/reports/excel";
import type { Absence } from "@/types";
const employee = {
  id: "e",
  name: "A",
  active: true,
  startDate: "2026-08-01",
  leaveTrackingStart: "2026-08-01",
  leaveOpeningBalance: 0,
};
const settings = {
  month: "2026-12",
  standardWorkdays: 25,
  paidLeaveAllowance: 1,
};
test("December settles only actual granted leave, separate from actual attendance", () => {
  const result = employeeTotalsToDate(
    "e",
    [],
    settings,
    "2027-01-01",
    employee,
  );
  assert.equal(result.actual, 25);
  assert.deepEqual(result.yearEnd, { status: "final", leave: 5, payable: 30 });
  assert.equal(
    employeeTotalsToDate(
      "e",
      [],
      { ...settings, month: "2026-11" },
      "2027-01-01",
      employee,
    ).yearEnd,
    null,
  );
});
test("December and December 31 remain projected until the month has ended", () => {
  for (const today of ["2026-12-15", "2026-12-31"]) {
    const result = employeeTotalsToDate("e", [], settings, today, employee);
    assert.equal(result.yearEnd?.status, "projected");
    assert.equal(result.yearEnd?.payable, result.actual + 5);
  }
});
test("half-day leaves use at most one day per month and reduce the final settlement", () => {
  const absences: Absence[] = [
    {
      id: "1",
      employeeId: "e",
      date: "2026-12-01",
      type: "paid_leave",
      duration: "half",
    },
    {
      id: "2",
      employeeId: "e",
      date: "2026-12-02",
      type: "paid_leave",
      duration: "half",
    },
  ];
  const result = employeeTotalsToDate(
    "e",
    absences,
    settings,
    "2027-01-01",
    employee,
  );
  assert.equal(result.actual, 25);
  assert.equal(result.yearEnd?.leave, 4);
  assert.equal(result.yearEnd?.payable, 29);
});
test("settled leave does not roll into January or settle twice in the next December", () => {
  const january = leaveLedger(employee, [], "2027-01-15").state("2027-01");
  assert.equal(january.balance, 1);
  const next = employeeTotalsToDate(
    "e",
    [],
    { ...settings, month: "2027-12" },
    "2028-01-01",
    employee,
  );
  assert.equal(next.yearEnd?.leave, 12);
  assert.equal(
    employeeTotalsToDate("e", [], settings, "2028-01-01", employee).yearEnd
      ?.leave,
    5,
  );
  assert.equal(
    leaveLedger(employee, [], "2028-01-01").state("2028-01").balance,
    1,
  );
});
test("editing/deleting old leave recomputes payout while the next year stays independent", () => {
  const absence: Absence = {
    id: "1",
    employeeId: "e",
    date: "2026-09-01",
    type: "paid_leave",
  };
  assert.equal(
    employeeTotalsToDate("e", [absence], settings, "2027-01-01", employee)
      .yearEnd?.leave,
    4,
  );
  assert.equal(
    employeeTotalsToDate(
      "e",
      [{ ...absence, duration: "half" }],
      settings,
      "2027-01-01",
      employee,
    ).yearEnd?.leave,
    4.5,
  );
  assert.equal(
    employeeTotalsToDate("e", [], settings, "2027-01-01", employee).yearEnd
      ?.leave,
    5,
  );
  assert.equal(
    leaveLedger(employee, [absence], "2027-01-15").state("2027-01").balance,
    1,
  );
});
test("unknown or inconsistent leave history requires review rather than a guessed payout", () => {
  for (const person of [
    { id: "e", name: "Old", active: true },
    { ...employee, leaveOpeningBalance: undefined },
  ]) {
    const result = employeeTotalsToDate(
      "e",
      [],
      settings,
      "2027-01-01",
      person,
    );
    assert.deepEqual(result.yearEnd, {
      status: "needs_review",
      leave: null,
      payable: null,
    });
  }
  const bad: Absence = {
    id: "old",
    employeeId: "e",
    date: "2026-07-01",
    type: "paid_leave",
  };
  assert.equal(
    employeeTotalsToDate("e", [bad], settings, "2027-01-01", employee).yearEnd
      ?.status,
    "needs_review",
  );
});
test("December Excel includes separate actual, payout and status columns; other months do not", () => {
  const workbook = buildAttendanceWorkbook(
    { employees: [employee], absences: [], settings: [] },
    settings,
    "2027-01-01",
  );
  const headers = workbook[0].data[0].map(
    (cell) => (cell as { value: string }).value,
  );
  const row = workbook[0].data[1];
  assert.equal((row[3] as { value: number }).value, 25);
  assert.equal(
    (row[headers.indexOf("Phép quy đổi cuối năm")] as { value: number }).value,
    5,
  );
  assert.equal(
    (row[headers.indexOf("Tổng công thanh toán")] as { value: number }).value,
    30,
  );
  const november = buildAttendanceWorkbook(
    { employees: [employee], absences: [], settings: [] },
    { ...settings, month: "2026-11" },
    "2027-01-01",
  );
  assert.ok(
    !november[0].data[0].some(
      (cell) => (cell as { value: string }).value === "Tổng công thanh toán",
    ),
  );
});

test("midyear joining on June 15 grants seven months, not twelve", () => {
  const midyear = {
    ...employee,
    startDate: "2026-06-15",
    leaveTrackingStart: "2026-06-01",
  };
  assert.equal(
    employeeTotalsToDate("e", [], settings, "2027-01-01", midyear).yearEnd
      ?.leave,
    7,
  );
});
test("future-year planned leave cannot spend the previous year settlement", () => {
  const a: Absence = {
    id: "next",
    employeeId: "e",
    date: "2027-01-04",
    type: "paid_leave",
  };
  const ledger = leaveLedger(employee, [a], "2026-12-15");
  assert.equal(ledger.allocations[0].paid, 0);
  assert.equal(ledger.allocations[0].unpaid, 1);
  assert.equal(leaveLedger(employee, [a], "2027-01-04").allocations[0].paid, 1);
});
test("December export visibly marks projections and unverified totals instead of exporting a guess", () => {
  const data = { employees: [employee], absences: [], settings: [] };
  const projected = buildAttendanceWorkbook(data, settings, "2026-12-15")[0];
  const headers = projected.data[0].map(
    (cell) => (cell as { value: string }).value,
  );
  assert.ok(headers.includes("Tổng công thanh toán (Dự kiến)"));
  assert.equal(
    (projected.data[1].at(-1) as { value: string }).value,
    "Dự kiến",
  );
  const unknown = buildAttendanceWorkbook(
    { ...data, employees: [{ id: "e", name: "Old", active: true }] },
    settings,
    "2027-01-01",
  )[0];
  assert.equal(
    (unknown.data[1].at(-2) as { value: string }).value,
    "Cần kiểm tra",
  );
});
