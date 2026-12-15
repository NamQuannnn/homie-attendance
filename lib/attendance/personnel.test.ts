import { absenceLeaveSummary } from "./leave";
import { test } from "node:test";
import assert from "node:assert/strict";
import { employeeTotalsToDate } from "./calculations";
import type { Absence } from "@/types";
const settings = {
  month: "2026-10",
  standardWorkdays: 24.5,
  paidLeaveAllowance: 1,
};
const employee = {
  id: "e",
  name: "A",
  active: true,
  startDate: "2026-10-15",
  leaveTrackingStart: "2026-10-01",
  leaveOpeningBalance: 0,
};
test("joining midmonth excludes all earlier days from individual standard and actual", () => {
  const t = employeeTotalsToDate("e", [], settings, "2026-10-16", employee);
  assert.equal(t.standard, 13.5);
  assert.equal(t.actual, 2);
  assert.equal(
    employeeTotalsToDate("e", [], settings, "2026-10-03", employee).actual,
    0,
  );
});
test("weekday half day plus Saturday full shift use half-day units", () => {
  const e = { ...employee, startDate: "2026-10-01" };
  const absences: Absence[] = [
    {
      id: "1",
      employeeId: "e",
      date: "2026-10-02",
      type: "unpaid_leave",
      duration: "half",
    },
    {
      id: "2",
      employeeId: "e",
      date: "2026-10-03",
      type: "unpaid_leave",
      duration: "half",
    },
  ];
  assert.equal(
    employeeTotalsToDate("e", absences, settings, "2026-10-04", e).actual,
    1.5,
  );
});
test("carry over balance never bypasses monthly cap and sorts by date", () => {
  const e = {
    ...employee,
    startDate: "2026-08-01",
    leaveTrackingStart: "2026-08-01",
  };
  const absences: Absence[] = [
    { id: "2", employeeId: "e", date: "2026-10-02", type: "paid_leave" },
    { id: "1", employeeId: "e", date: "2026-10-01", type: "paid_leave" },
  ];
  const t = employeeTotalsToDate("e", absences, settings, "2026-10-03", e);
  assert.equal(t.leave.balance, 2);
  assert.equal(t.leave.remaining, 0);
  assert.equal(t.actual, 1.5);
  assert.equal(t.allocations.find((a) => a.id === "1")?.paid, 1);
  assert.equal(t.allocations.find((a) => a.id === "2")?.unpaid, 1);
  const removed = employeeTotalsToDate(
    "e",
    absences.slice(0, 1),
    settings,
    "2026-10-03",
    e,
  );
  assert.equal(removed.allocations[0].paid, 1);
  assert.equal(removed.actual, 2.5);
});
test("two half days and mixed allocation consume at most one paid day", () => {
  const e = { ...employee, startDate: "2026-10-01" };
  const absences: Absence[] = [
    {
      id: "1",
      employeeId: "e",
      date: "2026-10-01",
      type: "paid_leave",
      duration: "half",
    },
    { id: "2", employeeId: "e", date: "2026-10-02", type: "paid_leave" },
  ];
  const t = employeeTotalsToDate("e", absences, settings, "2026-10-03", e);
  assert.equal(t.allocations[1].paid, 0.5);
  assert.equal(t.allocations[1].unpaid, 0.5);
  assert.equal(t.leave.balance, 0);
  absences[1].duration = "half";
  assert.equal(
    employeeTotalsToDate("e", absences, settings, "2026-10-03", e).actual,
    2.5,
  );
});
test("opening balance, year boundary, no future grants and legacy preserve history", () => {
  const e = {
    ...employee,
    startDate: undefined,
    leaveTrackingStart: "2026-12-01",
    leaveOpeningBalance: 2,
  };
  const s = { ...settings, month: "2027-01" };
  assert.equal(
    employeeTotalsToDate("e", [], s, "2027-01-03", e).leave.balance,
    1,
  );
  assert.equal(employeeTotalsToDate("e", [], s, "2026-12-15", e).actual, 0);
  assert.equal(
    employeeTotalsToDate("e", [], s, "2026-12-15", e).leave.balance,
    3,
  );
  const legacy = employeeTotalsToDate("e", [], settings, "2026-11-01", {
    id: "e",
    name: "Old",
    active: true,
  });
  assert.equal(legacy.actual, 24.5);
  assert.equal(legacy.leave.balance, null);
});
test("Sunday does not use leave; editing historical leave recalculates future balance", () => {
  const e = {
    ...employee,
    startDate: "2026-09-01",
    leaveTrackingStart: "2026-09-01",
  };
  const a: Absence[] = [
    { id: "1", employeeId: "e", date: "2026-09-01", type: "paid_leave" },
    { id: "2", employeeId: "e", date: "2026-10-04", type: "paid_leave" },
  ];
  assert.equal(
    employeeTotalsToDate("e", a, settings, "2026-10-04", e).leave.balance,
    1,
  );
  assert.equal(
    employeeTotalsToDate(
      "e",
      [{ ...a[0], type: "unpaid_leave" }, a[1]],
      settings,
      "2026-10-04",
      e,
    ).leave.balance,
    2,
  );
});

test("legacy start date alone never invents an opening balance", () => {
  const t = employeeTotalsToDate("e", [], settings, "2026-10-20", {
    id: "e",
    name: "Legacy",
    active: true,
    startDate: "2026-10-15",
  });
  assert.equal(t.leave.balance, null);
  assert.equal(t.standard, 13.5);
});
test("unused leave carries across months but future leave grants are unavailable", () => {
  const e = {
    ...employee,
    startDate: "2026-01-01",
    leaveTrackingStart: "2026-01-01",
  };
  const t = employeeTotalsToDate("e", [], settings, "2026-10-03", e);
  assert.equal(t.leave.balance, 10);
  assert.equal(t.leave.remaining, 1);
  const future = employeeTotalsToDate(
    "e",
    [],
    { ...settings, month: "2027-01" },
    "2026-10-03",
    e,
  );
  assert.equal(future.leave.balance, 10);
  assert.equal(future.actual, 0);
});

test("Saturday half intent is normalized to a full 0.5 shift, paid or unpaid", () => {
  const e = { ...employee, startDate: "2026-10-01" };
  for (const type of ["paid_leave", "unpaid_leave"] as const) {
    for (const duration of ["half", "full"] as const) {
      const record: Absence = {
        id: "s",
        employeeId: "e",
        date: "2026-10-03",
        type,
        duration,
      };
      const t = employeeTotalsToDate("e", [record], settings, "2026-10-03", e);
      assert.equal(t.allocations[0].weight, 0.5);
      assert.equal(t.allocations[0].duration, "full");
      assert.equal(t.actual, type === "paid_leave" ? 2.5 : 2);
      assert.equal(t.leave.balance, type === "paid_leave" ? 0.5 : 1);
    }
  }
});

test("form summary returns remaining 1, 0.5, 0 and uses actual today balance", () => {
  const e = { ...employee, startDate: "2026-10-01" };
  const base: Absence = {
    id: "p",
    employeeId: "e",
    date: "2026-10-01",
    type: "paid_leave",
    duration: "half",
  };
  assert.deepEqual(absenceLeaveSummary(e, [], "2026-10-02", "2026-10-03"), {
    balance: 1,
    remaining: 1,
  });
  assert.deepEqual(absenceLeaveSummary(e, [base], "2026-10-02", "2026-10-03"), {
    balance: 0.5,
    remaining: 0.5,
  });
  assert.deepEqual(
    absenceLeaveSummary(
      e,
      [{ ...base, duration: "full" }],
      "2026-10-02",
      "2026-10-03",
    ),
    { balance: 0, remaining: 0 },
  );
  const carry = {
    ...e,
    startDate: "2026-09-01",
    leaveTrackingStart: "2026-09-01",
  };
  assert.equal(
    absenceLeaveSummary(carry, [], "2026-09-15", "2026-10-03").balance,
    2,
  );
});
test("unknown legacy dates or opening balance show no fabricated availability", () => {
  assert.deepEqual(
    absenceLeaveSummary(
      { id: "e", name: "Old", active: true },
      [],
      "2026-10-03",
      "2026-10-03",
    ),
    { balance: null, remaining: null },
  );
  assert.deepEqual(
    absenceLeaveSummary(
      { ...employee, leaveOpeningBalance: undefined },
      [],
      "2026-10-20",
      "2026-10-20",
    ),
    { balance: null, remaining: null },
  );
});
