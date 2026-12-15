import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAttendanceWorkbook, attendanceFilename } from "./excel";
import { employeeTotalsToDate } from "@/lib/attendance/calculations";
import type { AppData } from "@/types";
const data: AppData = {
  employees: [
    { id: "a", name: "Nguyễn A", active: true },
    { id: "b", name: "Đã ngừng", active: false },
  ],
  absences: [
    {
      id: "2",
      employeeId: "a",
      date: "2026-10-04",
      type: "unpaid_leave",
      note: "Chủ nhật",
    },
    {
      id: "1",
      employeeId: "a",
      date: "2026-10-03",
      type: "paid_leave",
      note: "Thứ bảy",
    },
    {
      id: "3",
      employeeId: "a",
      date: "2026-10-05",
      type: "paid_leave",
      note: "=SUM(A1)",
    },
    { id: "4", employeeId: "b", date: "2026-10-02", type: "unpaid_leave" },
    { id: "5", employeeId: "a", date: "2026-09-01", type: "unpaid_leave" },
  ],
  settings: [],
};
const settings = {
  month: "2026-10",
  standardWorkdays: 24.5,
  paidLeaveAllowance: 1,
};
test("export shares attendance calculations, excludes inactive and other months, sorts dates", () => {
  const workbook = buildAttendanceWorkbook(data, settings, "2026-10-03");
  assert.equal(workbook.length, 2);
  assert.equal(workbook[0].sheet, "Bao cao thang");
  assert.equal(workbook[1].sheet, "Chi tiet nghi");
  assert.equal(workbook[0].data.length, 2);
  assert.equal(workbook[1].data.length, 4);
  const row = workbook[0].data[1];
  assert.equal(
    (row[3] as { value: number }).value,
    employeeTotalsToDate("a", data.absences, settings, "2026-10-03").actual,
  );
  assert.equal((row[4] as { value: number }).value, 3);
  assert.deepEqual(
    workbook[1].data.slice(1).map((row) => (row[4] as { value: number }).value),
    [0.5, 0, 1],
  );
  assert.equal(workbook[0].stickyRowsCount, 1);
  assert.equal(
    (workbook[0].data[0][0] as { fontWeight: string }).fontWeight,
    "bold",
  );
  assert.equal(
    attendanceFilename(settings.month),
    "Homie_Attendance_2026-10.xlsx",
  );
  // User-entered strings remain text cells, never Excel formulas.
  assert.equal((workbook[1].data[3][5] as { type: unknown }).type, String);
});
test("empty workbook retains both sheet headers and month validation", () => {
  const workbook = buildAttendanceWorkbook(
    { employees: [], absences: [], settings: [] },
    settings,
  );
  assert.equal(workbook[0].data.length, 1);
  assert.equal(workbook[1].data.length, 1);
  assert.throws(() => attendanceFilename("2026-13"));
});

test("report/export actual totals agree across current, past and future months", () => {
  const snapshot: AppData = {
    ...data,
    employees: [...data.employees, { id: "c", name: "Nguyễn C", active: true }],
    absences: [
      ...data.absences,
      { id: "6", employeeId: "c", date: "2026-10-02", type: "unpaid_leave" },
    ],
  };
  for (const [today, expected] of [
    ["2026-10-03", 4],
    ["2026-11-01", 47.5],
    ["2026-09-30", 0],
  ] as const) {
    const workbook = buildAttendanceWorkbook(snapshot, settings, today);
    const actual = workbook[0].data
      .slice(1)
      .reduce((sum, row) => sum + (row[3] as { value: number }).value, 0);
    const report = snapshot.employees
      .filter((employee) => employee.active)
      .reduce(
        (sum, employee) =>
          sum +
          employeeTotalsToDate(employee.id, snapshot.absences, settings, today)
            .actual,
        0,
      );
    assert.equal(actual, report);
    assert.equal(report, expected);
    for (const row of workbook[0].data.slice(1)) {
      assert.equal((row[2] as { value: number }).value, 24.5);
    }
  }
});

test("new personnel report and Excel agree on individual standard, half-days and split leave", () => {
  const employee = {
    id: "e",
    name: "New",
    active: true,
    startDate: "2026-10-15",
    leaveTrackingStart: "2026-10-01",
    leaveOpeningBalance: 0,
  };
  const snapshot: AppData = {
    employees: [employee],
    settings: [settings],
    absences: [
      {
        id: "1",
        employeeId: "e",
        date: "2026-10-15",
        type: "paid_leave",
        duration: "half",
      },
      { id: "2", employeeId: "e", date: "2026-10-16", type: "paid_leave" },
      {
        id: "3",
        employeeId: "e",
        date: "2026-10-17",
        type: "unpaid_leave",
        duration: "half",
      },
    ],
  };
  const report = employeeTotalsToDate(
    "e",
    snapshot.absences,
    settings,
    "2026-10-17",
    employee,
    snapshot.settings,
  );
  const workbook = buildAttendanceWorkbook(snapshot, settings, "2026-10-17");
  const row = workbook[0].data[1];
  assert.equal((row[2] as { value: number }).value, 13.5);
  assert.equal((row[3] as { value: number }).value, 1.5);
  assert.equal((row[3] as { value: number }).value, report.actual);
  const split = workbook[1].data[2];
  assert.equal((split[7] as { value: number }).value, 0.5);
  assert.equal((split[8] as { value: number }).value, 0.5);
  assert.equal((workbook[1].data[3][4] as { value: number }).value, 0.5);
});

test("Excel detail allocation uses the same selected legacy allowance as summary", () => {
  const custom = { ...settings, paidLeaveAllowance: 0.5 };
  const workbook = buildAttendanceWorkbook(data, custom, "2026-10-06");
  assert.equal((workbook[1].data[3][8] as { value: number }).value, 1);
});
