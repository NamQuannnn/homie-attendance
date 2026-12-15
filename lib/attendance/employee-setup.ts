import { parseDateOnly } from "@/lib/date";
import type { Employee } from "@/types";
/** Suggestions only: editing a legacy employee needs an explicit manager confirmation. */
export function employeeLeaveSetup(
  employee: Employee | undefined,
  startDate: string,
  confirmed = false,
) {
  if ((!employee || confirmed) && startDate) {
    parseDateOnly(startDate);
    return { trackingMonth: startDate.slice(0, 7), opening: "0" };
  }
  return {
    trackingMonth: employee?.leaveTrackingStart?.slice(0, 7) ?? "",
    opening:
      employee?.leaveOpeningBalance == null
        ? ""
        : String(employee.leaveOpeningBalance),
  };
}
