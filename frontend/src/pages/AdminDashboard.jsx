import React, { useEffect, useState, useContext } from "react";
import api from "../api/axios";
import { AuthContext } from "../contexts/AuthContext";
import { isAdmin } from "../utils/auth";
import CouponCard from "../components/CouponCard";
import toast from "react-hot-toast";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const ADMIN_PAGE_LIMIT = 24;

export default function AdminDashboard() {
  const { user } = useContext(AuthContext);
  const admin = isAdmin(user);

  const [coupons, setCoupons] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    totalCoupons: 0,
    totalSaves: 0,
    totalViews: 0,
    topSavedCoupons: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!admin) return;

    const controller = new AbortController();

    async function fetchAllCoupons() {
      try {
        setLoading(true);
        const res = await api.get("/coupons/admin/all", {
          params: { page, limit: ADMIN_PAGE_LIMIT },
          signal: controller.signal,
        });
        setCoupons(res.data?.coupons || []);
        setTotalPages(Math.max(res.data?.totalPages || 1, 1));
        if (res.data?.summary) {
          setSummary(res.data.summary);
        }
      } catch (err) {
        if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
          return;
        }
        toast.error("Failed to load coupons");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchAllCoupons();
    return () => controller.abort();
  }, [admin, page]);

  if (!admin) {
    return (
      <div className="pt-24 text-center text-muted">
        You are not authorized to view this page.
      </div>
    );
  }

  const { totalCoupons, totalSaves, totalViews, topSavedCoupons } = summary;

  return (
    <div className="container mx-auto px-4 pt-24">
      {/* HEADER */}
      <div className="mb-6">
        <h1 className="text-2xl font-heading font-bold">
          Admin Dashboard
        </h1>
        <p className="text-sm text-muted mt-1">
          Manage all coupons in the system
        </p>
      </div>

      {/* ================= SUMMARY CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="card-default p-5">
          <div className="text-xs text-muted">Total Coupons</div>
          <div
            className="text-2xl font-bold mt-1"
            style={{ color: "var(--accent)" }}
          >
            {totalCoupons}
          </div>
        </div>

        <div className="card-default p-5">
          <div className="text-xs text-muted">Total Saves</div>
          <div
            className="text-2xl font-bold mt-1"
            style={{ color: "var(--accent)" }}
          >
            {totalSaves}
          </div>
        </div>

        <div className="card-default p-5">
          <div className="text-xs text-muted">Total Views</div>
          <div
            className="text-2xl font-bold mt-1"
            style={{ color: "var(--accent)" }}
          >
            {totalViews}
          </div>
        </div>
      </div>

      {/* ================= BAR CHART ================= */}
      {topSavedCoupons.length > 0 && (
        <div className="card-default p-5 mb-10">
          <h2 className="text-lg font-semibold mb-4">
            Top Saved Coupons
          </h2>

          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topSavedCoupons}>
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12 }}
                  interval={0}
                />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar
                  dataKey="saves"
                  fill="var(--accent)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ================= COUPON LIST ================= */}
      {loading ? (
        <p className="text-muted">Loading coupons…</p>
      ) : coupons.length ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {coupons.map((c) => (
              <CouponCard key={c._id} coupon={c} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-4 py-2 rounded-lg border text-sm disabled:opacity-50"
                style={{ borderColor: "var(--border-color)" }}
              >
                Previous
              </button>
              <span className="text-sm text-muted">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-4 py-2 rounded-lg border text-sm disabled:opacity-50"
                style={{ borderColor: "var(--border-color)" }}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-muted">No coupons found.</p>
      )}
    </div>
  );
}
