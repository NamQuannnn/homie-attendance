import { ChevronRight } from "lucide-react";
import type { Employee } from "@/types";
export function EmployeeRow({
  employee,
  subtitle,
  value,
  leaveCounts,
  leaveInfo,
  onClick,
}: {
  employee: Employee;
  subtitle: string;
  value: string;
  leaveInfo?: string;
  leaveCounts?: { paid: number; unpaid: number };
  onClick: () => void;
}) {
  return (
    <button className="employee-row" onClick={onClick}>
      <span className="avatar">
        {employee.name
          .split(" ")
          .slice(-2)
          .map((n) => n[0])
          .join("")}
      </span>
      <span className="row-text">
        <strong>{employee.name}</strong>
        <span>{subtitle}</span>
        {leaveInfo && <span>{leaveInfo}</span>}
        {leaveCounts && (
          <span className="overview-leave-badges">
            <span className="overview-leave-badge paid">
              Có phép: {leaveCounts.paid}
            </span>
            <span className="overview-leave-badge unpaid">
              Không phép: {leaveCounts.unpaid}
            </span>
          </span>
        )}
      </span>
      <span className="row-value">{value}</span>
      <ChevronRight size={16} className="muted" />
    </button>
  );
}
