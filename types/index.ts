export type Employee = {
  id: string;
  name: string;
  active: boolean;
  startDate?: string;
  leaveTrackingStart?: string;
  leaveOpeningBalance?: number;
};
export type AbsenceType = "paid_leave" | "unpaid_leave";
export type Absence = {
  id: string;
  employeeId: string;
  date: string;
  type: AbsenceType;
  duration?: "full" | "half";
  note?: string;
};
export type MonthlySettings = {
  month: string;
  standardWorkdays: number;
  paidLeaveAllowance: number;
};
export type AppData = {
  employees: Employee[];
  absences: Absence[];
  settings: MonthlySettings[];
};
