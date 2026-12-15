"use client";
import { getVietnamToday, parseDateOnly } from "@/lib/date";
import { number } from "@/lib/attendance/calculations";
import {
  absenceLeaveSummary,
  normalizeAbsenceDuration,
} from "@/lib/attendance/leave";
import { dateWeekday } from "@/lib/date";
import { useState } from "react";
import type { Absence, AbsenceType, Employee, MonthlySettings } from "@/types";
export function AbsenceForm({
  employees,
  date,
  record,
  onSave,
  saving,
  absences,
  settings,
  today = getVietnamToday(),
}: {
  employees: Employee[];
  date: string;
  record?: Absence;
  onSave: (a: Absence) => Promise<string>;
  saving: boolean;
  absences: Absence[];
  settings: MonthlySettings[];
  today?: string;
}) {
  const [employeeId, setEmployeeId] = useState(record?.employeeId ?? "");
  const [selectedDate, setSelectedDate] = useState(record?.date ?? date);
  const [duration, setDuration] = useState<"full" | "half">(
    record?.duration ?? "full",
  );
  const [leaveType, setLeaveType] = useState<AbsenceType>(
    record?.type ?? "paid_leave",
  );
  const [error, setError] = useState("");
  const employee = employees.find((e) => e.id === employeeId);
  let validation = "";
  let isSaturday = false;
  try {
    parseDateOnly(selectedDate);
    isSaturday = dateWeekday(selectedDate) === 6;
  } catch {
    validation = "Vui lòng chọn ngày nghỉ hợp lệ.";
  }
  if (employee?.startDate && selectedDate < employee.startDate)
    validation = "Ngày nghỉ phải từ ngày bắt đầu làm việc.";
  if (
    absences.some(
      (a) =>
        a.id !== record?.id &&
        a.employeeId === employeeId &&
        a.date === selectedDate,
    )
  )
    validation = "Nhân viên đã có ghi nhận nghỉ vào ngày này.";
  const candidate: Absence = {
    id: record?.id ?? "preview",
    employeeId,
    date: selectedDate,
    type: leaveType,
    duration: isSaturday ? "full" : duration,
  };
  const leave =
    employee && !validation
      ? absenceLeaveSummary(
          employee,
          absences,
          selectedDate,
          today,
          settings,
          record?.id,
        )
      : null;
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving || !employee || validation) return;
        const form = new FormData(event.currentTarget);
        setError(
          await onSave({
            ...candidate,
            duration: normalizeAbsenceDuration(
              candidate.date,
              candidate.duration,
            ),
            id: record?.id ?? crypto.randomUUID(),
            note: String(form.get("note") ?? "").trim() || undefined,
          }),
        );
      }}
    >
      <fieldset disabled={saving}>
        <label className="field">
          Nhân viên
          <select
            name="employee"
            required
            value={employeeId}
            onChange={(event) => setEmployeeId(event.target.value)}
          >
            <option value="" disabled>
              Chọn nhân viên
            </option>
            {employees
              .filter((e) => e.active || e.id === record?.employeeId)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          Ngày nghỉ
          <input
            name="date"
            type="date"
            required
            min={employee?.startDate}
            max="9999-12-31"
            value={selectedDate}
            onChange={(event) => {
              setSelectedDate(event.target.value);
              try {
                if (dateWeekday(event.target.value) === 6) setDuration("full");
              } catch {
                /* validated above */
              }
            }}
          />
        </label>
        <div className="field">
          <span>Thời lượng nghỉ</span>
          {isSaturday ? (
            <p className="form-help">Cả ca thứ Bảy · 0,5 công</p>
          ) : (
            <div
              className="segmented"
              role="group"
              aria-label="Thời lượng nghỉ"
            >
              {(["half", "full"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={duration === value}
                  className={duration === value ? "active" : ""}
                  onClick={() => setDuration(value)}
                >
                  {value === "half" ? "Nửa ngày" : "Cả ngày"}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="field">
          <span>Loại nghỉ</span>
          <input type="hidden" name="type" value={leaveType} />
          <div
            className="segmented leave-type"
            role="group"
            aria-label="Loại nghỉ"
          >
            {(
              [
                { id: "paid_leave", label: "Nghỉ phép" },
                { id: "unpaid_leave", label: "Nghỉ không phép" },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={leaveType === option.id}
                className={leaveType === option.id ? "active" : ""}
                onClick={() => setLeaveType(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="absence-leave-summary" aria-live="polite">
          <div>
            <span>Phép tích lũy:</span>
            <strong>
              {leave?.balance == null
                ? "Chưa thiết lập"
                : `${number(leave.balance)} ngày`}
            </strong>
          </div>
          <div>
            <span>Phép tháng này:</span>
            <strong>
              {leave?.remaining == null
                ? "Chưa thiết lập"
                : `${number(leave.remaining)} ngày`}
            </strong>
          </div>
        </div>
        <label className="field">
          Ghi chú <span className="muted">· tùy chọn</span>
          <textarea
            name="note"
            rows={3}
            maxLength={500}
            defaultValue={record?.note}
            placeholder="Lý do nghỉ hoặc ghi chú thêm"
          />
        </label>
        {(error || validation) && (
          <p role="alert" className="error">
            {error || validation}
          </p>
        )}
        <button
          className="button primary full sheet-save"
          disabled={saving || !employee || !!validation}
        >
          {saving ? "Đang lưu…" : "Lưu ngày nghỉ"}
        </button>
      </fieldset>
    </form>
  );
}
