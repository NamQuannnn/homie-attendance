import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createEmployee, getEmployees, updateEmployee } from "./employees";
import type { EmployeeRow } from "@/types/database";

test("Supabase repository create/update/reload preserves personnel fields and only edits selected employee", async () => {
  const rows = new Map<string, EmployeeRow>();
  const timestamps = {
    created_at: "2026-12-15T00:00:00Z",
    updated_at: "2026-12-15T00:00:00Z",
  };
  rows.set("other", {
    id: "other",
    name: "Other",
    active: true,
    start_date: null,
    leave_tracking_start: null,
    leave_opening_balance: null,
    ...timestamps,
  });
  // Local HTTP transport exercises the real Supabase SDK/repository; never writes to production.
  const server = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/rest/v1/employees") {
      res.statusCode = 404;
      res.end("{}");
      return;
    }
    if (req.method === "GET") {
      res.end(JSON.stringify([...rows.values()]));
      return;
    }
    let body = "";
    for await (const chunk of req) body += String(chunk);
    const value = JSON.parse(body) as EmployeeRow;
    if (req.method === "POST") {
      rows.set(value.id, { ...value, ...timestamps });
      res.end(JSON.stringify(rows.get(value.id)));
      return;
    }
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    if (req.method === "PATCH" && id && rows.has(id)) {
      rows.set(id, { ...rows.get(id)!, ...value });
      res.end(JSON.stringify(rows.get(id)));
      return;
    }
    res.statusCode = 400;
    res.end("{}");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
    oldKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "local-test-publishable";
  try {
    const created = await createEmployee({
      id: "new",
      name: "Huyền",
      active: true,
      startDate: "2026-12-15",
      leaveTrackingStart: "2026-12-01",
      leaveOpeningBalance: 0,
    });
    assert.equal(created.startDate, "2026-12-15");
    assert.equal(created.leaveOpeningBalance, 0);
    const saved = await updateEmployee({
      ...created,
      startDate: "2026-12-14",
      leaveOpeningBalance: 2,
    });
    assert.equal(saved.startDate, "2026-12-14");
    assert.equal(saved.leaveOpeningBalance, 2);
    const reloaded = await getEmployees();
    assert.deepEqual(
      reloaded.find((employee) => employee.id === "new"),
      saved,
    );
    assert.equal(
      reloaded.find((employee) => employee.id === "other")?.startDate,
      undefined,
    );
    assert.equal(
      reloaded.find((employee) => employee.id === "other")?.leaveOpeningBalance,
      undefined,
    );
  } finally {
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = oldKey;
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
