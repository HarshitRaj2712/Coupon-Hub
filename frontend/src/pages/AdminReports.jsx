// src/pages/AdminReports.jsx
import React, { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import toast from "react-hot-toast";
import { readEvents, clearEvents, trackEvent } from "../utils/analytics";

/* ---------- helpers (browser-localStorage based) ---------- */
function getReportedStatus(id) {
  try {
    return localStorage.getItem(`coupon_reported_${id}`) === "1";
  } catch {
    return false;
  }
}

function getWorkingCount(id) {
  try {
    return parseInt(localStorage.getItem(`coupon_works_${id}`) || "0", 10);
  } catch {
    return 0;
  }
}

function collectLocalCouponIds() {
  const ids = new Set();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith("coupon_reported_") && localStorage.getItem(key) === "1") {
        ids.add(key.slice("coupon_reported_".length));
      } else if (key.startsWith("coupon_works_")) {
        const val = parseInt(localStorage.getItem(key) || "0", 10);
        if (val > 0) {
          ids.add(key.slice("coupon_works_".length));
        }
      }
    }
  } catch {
    // ignore storage read errors
  }
  return Array.from(ids);
}

function buildReportedList(couponsList) {
  return couponsList
    .map((c) => ({
      ...c,
      reported: getReportedStatus(c._id),
      workingCount: getWorkingCount(c._id),
    }))
    .filter((c) => c.reported || c.workingCount > 0);
}

function clearReportFor(id) {
  try {
    localStorage.removeItem(`coupon_reported_${id}`);
    trackEvent("admin_clear_report", id, {});
    return true;
  } catch {
    return false;
  }
}

function resetWorkingCountFor(id) {
  try {
    localStorage.removeItem(`coupon_works_${id}`);
    trackEvent("admin_reset_works", id, {});
    return true;
  } catch {
    return false;
  }
}

/* ---------- component ---------- */
export default function AdminReports() {
  const [coupons, setCoupons] = useState([]);
  const [reportedList, setReportedList] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const syncFromLocal = useCallback((sourceCoupons) => {
    setReportedList(buildReportedList(sourceCoupons));
    setEvents(readEvents());
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      try {
        setLoading(true);
        const targetIds = collectLocalCouponIds();

        let fetchedCoupons = [];
        if (targetIds.length > 0) {
          const res = await api.get("/coupons/admin/all", {
            params: { ids: targetIds.join(",") },
            signal: controller.signal,
          });
          fetchedCoupons = res.data?.coupons || [];
        }

        setCoupons(fetchedCoupons);
        syncFromLocal(fetchedCoupons);
      } catch (err) {
        if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
          return;
        }
        console.error("AdminReports fetch error:", err);
        toast.error("Failed to load reports");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => controller.abort();
  }, [syncFromLocal]);

  const onClearReport = (id) => {
    if (clearReportFor(id)) {
      toast.success("Report cleared");
      syncFromLocal(coupons);
    } else {
      toast.error("Failed to clear report");
    }
  };

  const onResetWorks = (id) => {
    if (resetWorkingCountFor(id)) {
      toast.success("Working count reset");
      syncFromLocal(coupons);
    } else {
      toast.error("Failed to reset working count");
    }
  };

  const onClearAllEvents = () => {
    clearEvents();
    setEvents([]);
    toast.success("Cleared analytics events");
  };

  const onResetAll = () => {
    collectLocalCouponIds().forEach((id) => {
      try {
        localStorage.removeItem(`coupon_reported_${id}`);
        localStorage.removeItem(`coupon_works_${id}`);
      } catch {
        // ignore storage errors
      }
    });
    clearEvents();
    syncFromLocal(coupons);
    toast.success("Reset reports and working counts");
  };

  if (loading) {
    return (
      <div className="text-center py-20 text-gray-500">
        Loading admin reports…
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div>
          <h1 className="text-2xl font-semibold">Admin / Reports</h1>
          <p className="text-xs text-muted mt-1">
            Reports, working counts, and analytics events shown here are stored locally in this browser (localStorage).
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onClearAllEvents}
            className="px-3 py-1 border rounded"
          >
            Clear Events
          </button>
          <button
            onClick={onResetAll}
            className="px-3 py-1 bg-red-500 text-white rounded"
          >
            Reset All
          </button>
        </div>
      </div>

      {/* Reported coupons */}
      <section className="mb-8 mt-6">
        <h2 className="text-lg font-medium mb-3">
          Reported Coupons & Working Counts (Browser-Local)
        </h2>

        {reportedList.length === 0 ? (
          <div className="text-gray-500">
            No reported coupons or activity found in this browser.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reportedList.map((c) => (
              <div
                key={c._id}
                className="bg-white border rounded p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <div className="font-semibold">
                    {c.title || c.store}
                  </div>
                  <div className="text-xs text-gray-500">
                    {c.store} • Code:{" "}
                    <span className="font-mono">{c.code}</span>
                  </div>
                  <div className="mt-2 text-sm">
                    {c.reported && (
                      <span className="mr-2 text-red-600">Reported</span>
                    )}
                    <span className="text-gray-600">
                      Working: <strong>{c.workingCount}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 items-center">
                  <button
                    onClick={() => onClearReport(c._id)}
                    className="px-3 py-1 border rounded text-sm"
                  >
                    Clear Report
                  </button>
                  <button
                    onClick={() => onResetWorks(c._id)}
                    className="px-3 py-1 border rounded text-sm"
                  >
                    Reset Working
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Analytics */}
      <section>
        <h2 className="text-lg font-medium mb-3">
          Analytics Events (Browser-Local, latest first)
        </h2>

        <div className="mb-3 text-sm text-gray-500">
          Count: <strong>{events.length}</strong>
        </div>

        {events.length === 0 ? (
          <div className="text-gray-500">
            No analytics events found.
          </div>
        ) : (
          <div className="bg-black text-white rounded p-3 max-h-[50vh] overflow-auto">
            <pre className="text-xs whitespace-pre-wrap">
              {JSON.stringify(events.slice().reverse(), null, 2)}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
