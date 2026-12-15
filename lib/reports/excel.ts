import { normalizeAbsenceDuration } from "@/lib/attendance/leave";
import type { Cell, Sheet } from "write-excel-file/browser";
import type { AppData, MonthlySettings } from "@/types";
import {
  absenceWeight,
  employeeTotalsToDate,
  leaveLedger,
} from "@/lib/attendance/calculations";
import {
  formatVietnamDate,
  getVietnamToday,
  parseDateOnly,
  parseMonthKey,
} from "@/lib/date";
const text = (value: string): Cell => ({
  value,
  type: String,
  wrap: true,
  alignVertical: "top",
});
const numeric = (value: number): Cell => ({
  value,
  type: Number,
  format: "0.##",
  alignVertical: "top",
});
const header = (labels: string[]) =>
  labels.map((value) => ({
    value,
    type: String,
    fontWeight: "bold" as const,
    backgroundColor: "#F2F2F4",
    height: 30,
    wrap: true,
    alignVertical: "center" as const,
  }));
export function buildAttendanceWorkbook(
  data: AppData,
  settings: MonthlySettings,
  today = getVietnamToday(),
): Sheet<Blob>[] {
  parseMonthKey(settings.month);
  const employees = data.employees.filter((e) => e.active);
  const rows = employees.map((employee, index) => {
    const total = employeeTotalsToDate(
      employee.id,
      data.absences,
      settings,
      today,
      employee,
      data.settings,
    );
    const notes = total.records
      .filter((a) => a.note)
      .map((a) => `${formatVietnamDate(a.date, false)}: ${a.note}`)
      .join("\n");
    return [
      numeric(index + 1),
      text(employee.name),
      numeric(total.standard),
      numeric(total.actual),
      numeric(total.totalAbsences),
      numeric(total.paid),
      numeric(total.unpaid),
      text(notes),
      numeric(total.allocatedPaid),
      numeric(total.allocatedUnpaid),
      total.leave.balance === null
        ? text("Chưa thiết lập")
        : numeric(total.leave.balance),
      numeric(total.leave.remaining),
      ...(total.yearEnd
        ? [
            total.yearEnd.leave === null
              ? text("Cần kiểm tra")
              : numeric(total.yearEnd.leave),
            total.yearEnd.payable === null
              ? text("Cần kiểm tra")
              : numeric(total.yearEnd.payable),
            text(
              total.yearEnd.status === "needs_review"
                ? "Cần kiểm tra dữ liệu phép"
                : total.yearEnd.status === "projected"
                  ? "Dự kiến"
                  : "Quyết toán cuối năm",
            ),
          ]
        : []),
    ];
  });
  const names = new Map(employees.map((e) => [e.id, e.name]));
  const absences = data.absences
    .filter(
      (a) => a.date.startsWith(`${settings.month}-`) && names.has(a.employeeId),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (names.get(a.employeeId) ?? "").localeCompare(
          names.get(b.employeeId) ?? "",
          "vi",
        ) ||
        a.id.localeCompare(b.id),
    );
  const allocations = new Map(
    employees.flatMap((employee) =>
      leaveLedger(employee, data.absences, today, [
        ...data.settings.filter((value) => value.month !== settings.month),
        settings,
      ]).allocations.map((record) => [record.id, record] as const),
    ),
  );
  const detail = absences.map((absence, index) => {
    const allocation = allocations.get(absence.id);
    return [
      numeric(index + 1),
      text(names.get(absence.employeeId)!),
      {
        value: parseDateOnly(absence.date).getTime() / 86400000 + 25569,
        type: Number,
        format: "dd/mm/yyyy",
      },
      text(
        allocation?.paid && allocation.unpaid
          ? "Có phép + không phép"
          : allocation?.paid
            ? "Nghỉ phép"
            : "Nghỉ không phép",
      ),
      numeric(absenceWeight(absence)),
      text(absence.note ?? ""),
      text(
        normalizeAbsenceDuration(absence.date, absence.duration) === "half"
          ? "Nửa ngày"
          : "Cả ngày",
      ),
      numeric(allocation?.paid ?? 0),
      numeric(allocation?.unpaid ?? 0),
    ];
  });
  const columns = (content: Cell[][]) =>
    content[0].map((_, i) => ({
      width: Math.min(
        i === content[0].length - 1 ? 55 : 38,
        content.reduce(
          (width, row) =>
            Math.max(
              width,
              String((row[i] as { value?: unknown })?.value ?? "")
                .split("\n")
                .reduce((max, line) => Math.max(max, line.length), 0) + 2,
            ),
          i === 1 ? 25 : 12,
        ),
      ),
    }));
  const summary = [
    header([
      "STT",
      "Tên nhân viên",
      "Công chuẩn",
      "Công thực tế",
      "Tổng ngày nghỉ",
      "Nghỉ phép",
      "Nghỉ không phép",
      "Ghi chú",
      "Phép phân bổ trong tháng",
      "Công không phép trong tháng",
      "Phép tích lũy đến thời điểm báo cáo",
      "Phép còn dùng trong tháng",
      ...(settings.month.endsWith("-12")
        ? [
            `Phép quy đổi cuối năm${today <= `${settings.month}-31` ? " (Dự kiến)" : ""}`,
            `Tổng công thanh toán${today <= `${settings.month}-31` ? " (Dự kiến)" : ""}`,
            "Trạng thái quyết toán",
          ]
        : []),
    ]),
    ...rows,
  ];
  const details = [
    header([
      "STT",
      "Tên nhân viên",
      "Ngày nghỉ",
      "Loại nghỉ",
      "Công của ngày",
      "Ghi chú",
      "Thời lượng",
      "Phép hưởng lương",
      "Công không phép",
    ]),
    ...detail,
  ];
  return [
    {
      sheet: "Bao cao thang",
      data: summary,
      columns: columns(summary),
      stickyRowsCount: 1,
    },
    {
      sheet: "Chi tiet nghi",
      data: details,
      columns: columns(details),
      stickyRowsCount: 1,
    },
  ];
}
export function attendanceFilename(month: string): string {
  parseMonthKey(month);
  return `Homie_Attendance_${month}.xlsx`;
}
