import type { Employee, Absence, MonthlySettings } from "@/types";
import { employeeTotalsToDate, number } from "@/lib/attendance/calculations";
export function ReportCard({
  employee,
  absences,
  settings,
  today,
  settingsHistory,
}: {
  employee: Employee;
  absences: Absence[];
  settings: MonthlySettings;
  today: string;
  settingsHistory: MonthlySettings[];
}) {
  const t = employeeTotalsToDate(
    employee.id,
    absences,
    settings,
    today,
    employee,
    settingsHistory,
  );
  return (
    <div className="card report-card">
      <div className="report-top">
        <strong>{employee.name}</strong>
        <b>
          {number(t.actual)} <small>công</small>
        </b>
      </div>
      <div className="report-metrics">
        <span>
          Chuẩn<strong>{number(t.standard)}</strong>
        </span>
        <span>
          Nghỉ phép<strong>{t.paid}</strong>
        </span>
        <span>
          Không phép<strong>{t.unpaid}</strong>
        </span>
      </div>
      {t.yearEnd && (
        <>
          <p className="footnote">
            {t.yearEnd.status === "projected"
              ? "Quyết toán dự kiến"
              : "Quyết toán cuối năm"}
          </p>
          <div className="report-metrics">
            <span>
              Công thực tế<strong>{number(t.actual)}</strong>
            </span>
            <span>
              Phép quy đổi cuối năm
              <strong>
                {t.yearEnd.leave === null
                  ? "Cần kiểm tra"
                  : number(t.yearEnd.leave)}
              </strong>
            </span>
            <span>
              Tổng công thanh toán
              <strong>
                {t.yearEnd.payable === null
                  ? "Cần kiểm tra"
                  : number(t.yearEnd.payable)}
              </strong>
            </span>
          </div>
        </>
      )}
      <p className="footnote">
        Phân bổ tháng: {number(t.allocatedPaid)} có phép ·{" "}
        {number(t.allocatedUnpaid)} không phép
      </p>
    </div>
  );
}
