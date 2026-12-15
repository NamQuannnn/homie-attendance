"use client";
import { useState } from "react";
import { parseDateOnly } from "@/lib/date";
import { employeeLeaveSetup } from "@/lib/attendance/employee-setup";
import type { Employee, Absence } from "@/types";
export function EmployeeForm({
  employee,
  absences,
  saving,
  onSave,
}: {
  employee?: Employee;
  absences: Absence[];
  saving: boolean;
  onSave: (employee: Employee) => Promise<string>;
}) {
  const [error, setError] = useState("");
  const [startDateValue, setStartDateValue] = useState(
    employee?.startDate ?? "",
  );
  const [trackingMonthValue, setTrackingMonthValue] = useState(
    employee?.leaveTrackingStart?.slice(0, 7) ?? "",
  );
  const [openingValue, setOpeningValue] = useState(
    employee?.leaveOpeningBalance == null
      ? ""
      : String(employee.leaveOpeningBalance),
  );
  const [trackingEdited, setTrackingEdited] = useState(false);
  const [openingEdited, setOpeningEdited] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving) return;
        const form = new FormData(event.currentTarget);
        const startDate = String(form.get("startDate") || "");
        const trackingMonth = String(form.get("trackingMonth") || "");
        const opening = String(form.get("opening") || "");
        try {
          if (!employee && !startDate)
            throw new Error("Vui lòng chọn ngày bắt đầu làm việc.");
          if (startDate) parseDateOnly(startDate);
          if (!employee && (!trackingMonth || opening === ""))
            throw new Error(
              "Vui lòng chọn tháng theo dõi phép và số dư đầu kỳ cho nhân viên mới.",
            );
          if (
            startDate &&
            absences.some(
              (a) => a.employeeId === employee?.id && a.date < startDate,
            )
          )
            throw new Error(
              "Có ngày nghỉ trước ngày vào làm này. Hãy kiểm tra lại ngày và lịch sử nghỉ.",
            );
          if (Boolean(trackingMonth) !== Boolean(opening))
            throw new Error(
              "Hãy nhập đủ tháng bắt đầu theo dõi và số dư đầu kỳ (có thể là 0).",
            );
          if (trackingMonth) {
            parseDateOnly(`${trackingMonth}-01`);
            if (startDate && trackingMonth < startDate.slice(0, 7))
              throw new Error("Tháng theo dõi không được trước tháng vào làm.");
          }
          const balance = Number(opening);
          if (
            opening &&
            (!Number.isFinite(balance) ||
              balance < 0 ||
              balance * 2 !== Math.floor(balance * 2))
          )
            throw new Error("Số dư đầu kỳ phải từ 0, theo bước 0,5 ngày.");
          setError(
            await onSave({
              id: employee?.id ?? crypto.randomUUID(),
              name: String(form.get("name")).trim(),
              active: form.get("active") === "on",
              startDate: startDate || undefined,
              leaveTrackingStart: trackingMonth
                ? `${trackingMonth}-01`
                : undefined,
              leaveOpeningBalance: trackingMonth ? balance : undefined,
            }),
          );
        } catch (error) {
          setError(
            error instanceof Error ? error.message : "Thông tin chưa hợp lệ.",
          );
        }
      }}
    >
      <fieldset disabled={saving}>
        <label className="field">
          Họ và tên
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={employee?.name}
            placeholder="Nhập họ và tên"
          />
        </label>
        <label className="field">
          Ngày bắt đầu làm việc
          <input
            name="startDate"
            type="date"
            max="9999-12-31"
            required={!employee}
            value={startDateValue}
            onChange={(event) => {
              const date = event.target.value;
              setStartDateValue(date);
              if (!employee || confirmed) {
                const proposal = employeeLeaveSetup(employee, date, confirmed);
                if (!trackingEdited)
                  setTrackingMonthValue(proposal.trackingMonth);
                if (!openingEdited) setOpeningValue(proposal.opening);
              }
            }}
          />
        </label>
        {employee && !employee.startDate && (
          <p className="form-help">
            Chưa có ngày vào làm. Để trống để giữ kết quả cũ; chỉ bổ sung ngày
            đã xác minh.
          </p>
        )}
        {employee &&
          !employee.leaveTrackingStart &&
          employee.leaveOpeningBalance == null && (
            <label className="checkbox">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={!startDateValue}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setConfirmed(checked);
                  const proposal = employeeLeaveSetup(
                    employee,
                    startDateValue,
                    checked,
                  );
                  setTrackingMonthValue(proposal.trackingMonth);
                  setOpeningValue(proposal.opening);
                  setTrackingEdited(false);
                  setOpeningEdited(false);
                }}
              />
              Bắt đầu theo dõi phép từ tháng vào làm, số dư đầu kỳ 0
            </label>
          )}
        <label className="field">
          Tháng bắt đầu theo dõi phép <span className="muted">· tùy chọn</span>
          <input
            name="trackingMonth"
            type="month"
            max="9999-12"
            value={trackingMonthValue}
            onChange={(event) => {
              setTrackingMonthValue(event.target.value);
              setTrackingEdited(true);
            }}
          />
        </label>
        <label className="field">
          Số dư phép đầu kỳ
          <input
            name="opening"
            type="number"
            min="0"
            max="99999999"
            step="0.5"
            value={openingValue}
            onChange={(event) => {
              setOpeningValue(event.target.value);
              setOpeningEdited(true);
            }}
            placeholder="Chỉ nhập số dư đã xác minh"
          />
        </label>
        <p className="form-help">
          Số dư đầu kỳ là số phép còn lại trước khi cấp 1 ngày của tháng bắt đầu
          theo dõi. Lịch sử trước mốc không bị trừ lần nữa. Nhân viên mới mặc
          định theo dõi từ tháng vào làm với số dư ban đầu 0. Nhân viên cũ cần
          khai báo mốc và số dư đã xác minh để bật cộng dồn.
        </p>
        <label className="checkbox">
          <input
            name="active"
            type="checkbox"
            defaultChecked={employee?.active ?? true}
          />{" "}
          Đang hoạt động
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full" disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu nhân viên"}
        </button>
      </fieldset>
    </form>
  );
}
