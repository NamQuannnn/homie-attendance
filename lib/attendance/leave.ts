import { dateWeekday, datesInMonth, parseDateOnly } from "@/lib/date";
import type { Absence, Employee, MonthlySettings } from "@/types";
// Integer units preserve exact arithmetic, including legacy settings.
export function dayWeight(date: string): number {
  const day = dateWeekday(date);
  return day === 0 ? 0 : day === 6 ? 0.5 : 1;
}
export function normalizeAbsenceDuration(
  date: string,
  duration: Absence["duration"],
): "full" | "half" {
  return dateWeekday(date) === 6 ? "full" : (duration ?? "full");
}
export function absenceWeight(absence: Absence): number {
  return (
    dayWeight(absence.date) *
    (normalizeAbsenceDuration(absence.date, absence.duration) === "half"
      ? 0.5
      : 1)
  );
}
const monthIndex = (month: string) =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
export function leaveLedger(
  employee: Employee,
  absences: Absence[],
  today: string,
  settings: MonthlySettings[] = [],
) {
  parseDateOnly(today);
  const anchor =
    employee.leaveTrackingStart &&
    employee.leaveOpeningBalance != null &&
    Number.isFinite(employee.leaveOpeningBalance) &&
    employee.leaveOpeningBalance >= 0
      ? employee.leaveTrackingStart
      : undefined;
  const opening = anchor ? employee.leaveOpeningBalance! : 0;
  const openingAt = (date: string) =>
    anchor && date.slice(0, 4) === anchor.slice(0, 4) && date >= anchor
      ? opening * 4
      : 0;
  // Each January starts a new entitlement year: prior December's remaining leave is payable, not carried.
  const creditsAt = (date: string) => {
    const cutoff = date < today ? date : today;
    if (
      !anchor ||
      cutoff < anchor ||
      date.slice(0, 4) !== cutoff.slice(0, 4) ||
      (employee.startDate && cutoff < employee.startDate)
    )
      return 0;
    const start = [
      anchor,
      employee.startDate ?? anchor,
      `${cutoff.slice(0, 4)}-01-01`,
    ]
      .sort()
      .at(-1)!;
    return Math.max(0, monthIndex(cutoff) - monthIndex(start) + 1) * 4;
  };
  const spentByYear = new Map<string, number>();
  const usedByMonth = new Map<string, number>();
  const allocations = absences
    .filter((a) => a.employeeId === employee.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((record) => {
      const month = record.date.slice(0, 7);
      const year = record.date.slice(0, 4);
      const units =
        employee.startDate && record.date < employee.startDate
          ? 0
          : absenceWeight(record) * 4;
      const tracked = !!anchor && record.date >= anchor;
      const cap = tracked
        ? 4
        : (settings.find((s) => s.month === month)?.paidLeaveAllowance ?? 1) *
          4;
      const used = usedByMonth.get(month) ?? 0;
      const available = tracked
        ? Math.max(
            0,
            openingAt(record.date) +
              creditsAt(record.date) -
              (spentByYear.get(year) ?? 0),
          )
        : cap;
      const paid =
        record.type === "paid_leave"
          ? Math.max(0, Math.min(units, cap - used, available))
          : 0;
      usedByMonth.set(month, used + paid);
      if (tracked) spentByYear.set(year, (spentByYear.get(year) ?? 0) + paid);
      return {
        ...record,
        duration: normalizeAbsenceDuration(record.date, record.duration),
        paid: paid / 4,
        unpaid: (units - paid) / 4,
        weight: units / 4,
        tracked,
      };
    });
  function state(month: string, asOf = today, includePlanned = false) {
    const last = datesInMonth(month).at(-1)!;
    const cutoff = (
      includePlanned ? [asOf, last] : [asOf, today, last]
    ).sort()[0];
    const configured = !!anchor && cutoff >= anchor;
    const used = allocations
      .filter((a) => a.date <= cutoff && a.date.startsWith(month))
      .reduce((sum, a) => sum + a.paid * 4, 0);
    const consumed = allocations
      .filter(
        (a) =>
          a.tracked &&
          a.date <= cutoff &&
          a.date.slice(0, 4) === cutoff.slice(0, 4),
      )
      .reduce((sum, a) => sum + a.paid * 4, 0);
    const balance = configured
      ? Math.max(0, openingAt(cutoff) + creditsAt(cutoff) - consumed) / 4
      : null;
    const legacyCap =
      settings.find((s) => s.month === month)?.paidLeaveAllowance ?? 1;
    const remaining = configured
      ? month.slice(0, 4) > cutoff.slice(0, 4)
        ? 0
        : Math.min(balance!, Math.max(0, 1 - used / 4))
      : Math.max(0, legacyCap - used / 4);
    return { balance, remaining, used: used / 4, configured };
  }
  const dates = new Set<string>();
  // Explicit tracking month/opening balance is the existing verified baseline. Never infer it from legacy history.
  const reviewRequired =
    !anchor ||
    opening * 2 !== Math.floor(opening * 2) ||
    absences
      .filter((a) => a.employeeId === employee.id)
      .some((record) => {
        const duplicate = dates.has(record.date);
        dates.add(record.date);
        return (
          duplicate ||
          !!(employee.startDate && record.date < employee.startDate)
        );
      });
  function yearEnd(month: string, actual: number) {
    if (!month.endsWith("-12")) return null;
    const end = `${month}-31`;
    const balance = state(month, end, true).balance;
    if (reviewRequired || balance === null)
      return { status: "needs_review" as const, leave: null, payable: null };
    return {
      status: today <= end ? ("projected" as const) : ("final" as const),
      leave: balance,
      payable: actual + balance,
    };
  }
  return { allocations, state, yearEnd };
}

/** Form values: current real balance, selected-month availability, excluding edited record. */
export function absenceLeaveSummary(
  employee: Employee,
  absences: Absence[],
  date: string,
  today: string,
  settings: MonthlySettings[] = [],
  editingId?: string,
) {
  const current = leaveLedger(employee, absences, today, settings).state(
    today.slice(0, 7),
  );
  if (current.balance === null) return { balance: null, remaining: null };
  const month = date.slice(0, 7);
  const history = absences.filter((record) => record.id !== editingId);
  const selected = leaveLedger(employee, history, today, settings).state(
    month,
    datesInMonth(month).at(-1)!,
    true,
  );
  return {
    balance: current.balance,
    remaining:
      selected.balance === null ? null : Math.min(1, selected.remaining),
  };
}
