import { normalizeAbsenceDuration } from "@/lib/attendance/leave";
import type { Employee, Absence, MonthlySettings } from "@/types";
import type {
  EmployeeRow,
  AbsenceRow,
  MonthlySettingsRow,
} from "@/types/database";
export const employeeFromRow = (row: EmployeeRow): Employee => ({
  id: row.id,
  name: row.name,
  active: row.active,
  startDate: row.start_date ?? undefined,
  leaveTrackingStart: row.leave_tracking_start ?? undefined,
  leaveOpeningBalance:
    row.leave_opening_balance == null
      ? undefined
      : Number(row.leave_opening_balance),
});
export const absenceFromRow = (row: AbsenceRow): Absence => ({
  id: row.id,
  employeeId: row.employee_id,
  date: row.date,
  type: row.type,
  duration: row.duration ?? "full",
  note: row.note ?? undefined,
});
export const settingsFromRow = (row: MonthlySettingsRow): MonthlySettings => ({
  month: row.month,
  standardWorkdays: Number(row.standard_workdays),
  paidLeaveAllowance: Number(row.paid_leave_allowance),
});
export const absenceToRow = (value: Absence) => ({
  id: value.id,
  employee_id: value.employeeId,
  date: value.date,
  type: value.type,
  duration: normalizeAbsenceDuration(value.date, value.duration),
  note: value.note ?? null,
});

export const employeeToRow = (employee: Employee) => ({
  id: employee.id,
  name: employee.name,
  active: employee.active,
  start_date: employee.startDate ?? null,
  leave_tracking_start: employee.leaveTrackingStart ?? null,
  leave_opening_balance: employee.leaveTrackingStart
    ? (employee.leaveOpeningBalance ?? 0)
    : null,
});
