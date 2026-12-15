import { dayWeight, absenceWeight, leaveLedger } from "./leave";
export { dayWeight, absenceWeight, leaveLedger } from "./leave";
import { datesInMonth, getVietnamToday } from "@/lib/date";
import type { Absence, Employee, MonthlySettings } from "@/types";
export const number = (n: number) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(n);
export { datesInMonth, shiftMonth, monthLabel } from "@/lib/date";
export function standardWorkdays(month: string): number {
  return datesInMonth(month).reduce((sum, date) => sum + dayWeight(date), 0);
}
export function employeeTotals(
  employeeId: string,
  absences: Absence[],
  settings: MonthlySettings,
) {
  const records = absences
    .filter(
      (a) => a.employeeId === employeeId && a.date.startsWith(settings.month),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const paid = records.filter((a) => a.type === "paid_leave");
  const unpaid = records.filter((a) => a.type === "unpaid_leave");
  let allowance = settings.paidLeaveAllowance;
  const deducted = records.reduce((total, a) => {
    const weight = absenceWeight(a);
    if (a.type === "unpaid_leave") return total + weight;
    const covered = Math.min(allowance, weight);
    allowance -= covered;
    return total + weight - covered;
  }, 0);
  return {
    records,
    totalAbsences: records.length,
    paid: paid.length,
    unpaid: unpaid.length,
    deducted,
    actual: Math.max(0, settings.standardWorkdays - deducted),
  };
}

/** Reuse monthly leave deductions, limited to elapsed Vietnam business dates. */
export function calculateAccruedWorkdaysToDate(
  employeeId: string,
  absences: Absence[],
  settings: MonthlySettings,
  today = getVietnamToday(),
  employee?: Employee,
  settingsHistory: MonthlySettings[] = [],
): number {
  return employeeTotalsToDate(
    employeeId,
    absences,
    settings,
    today,
    employee,
    settingsHistory,
  ).actual;
}

/** Shared displayed/exported totals: monthly absence counts, actual work accrued to date. */
export function employeeTotalsToDate(
  employeeId: string,
  absences: Absence[],
  settings: MonthlySettings,
  today = getVietnamToday(),
  employee?: Employee,
  settingsHistory: MonthlySettings[] = [],
) {
  const person = employee ?? { id: employeeId, name: "", active: true };
  const legacy = employeeTotals(employeeId, absences, settings);
  const ledger = leaveLedger(person, absences, today, [
    ...settingsHistory.filter((s) => s.month !== settings.month),
    settings,
  ]);
  const allocations = ledger.allocations.filter((a) =>
    a.date.startsWith(settings.month),
  );
  const dates = datesInMonth(settings.month);
  const eligibleDates = dates.filter(
    (date) => !person.startDate || date >= person.startDate,
  );
  const standard =
    person.startDate && person.startDate > dates[0]
      ? eligibleDates.reduce((sum, date) => sum + dayWeight(date), 0)
      : settings.standardWorkdays;
  const cutoff = today.slice(0, 7) < settings.month ? "" : today;
  const baseline =
    settings.month < today.slice(0, 7)
      ? standard
      : eligibleDates
          .filter((date) => date <= cutoff)
          .reduce((sum, date) => sum + dayWeight(date), 0);
  const deducted =
    allocations
      .filter((a) => a.date <= cutoff)
      .reduce((sum, a) => sum + a.unpaid * 4, 0) / 4;
  return {
    ...legacy,
    standard,
    actual: Math.max(0, baseline - deducted),
    deducted,
    allocations,
    allocatedPaid:
      allocations.reduce((sum, value) => sum + value.paid * 4, 0) / 4,
    allocatedUnpaid:
      allocations.reduce((sum, value) => sum + value.unpaid * 4, 0) / 4,
    leave: ledger.state(settings.month),
    yearEnd: ledger.yearEnd(settings.month, Math.max(0, baseline - deducted)),
  };
}

/** UI lookup always supplies the complete employee; rows cannot omit startDate. */
export function employeeTotalsMap(
  employees: Employee[],
  absences: Absence[],
  settings: MonthlySettings,
  today = getVietnamToday(),
  settingsHistory: MonthlySettings[] = [],
) {
  return new Map(
    employees.map((employee) => [
      employee.id,
      employeeTotalsToDate(
        employee.id,
        absences,
        settings,
        today,
        employee,
        settingsHistory,
      ),
    ]),
  );
}
