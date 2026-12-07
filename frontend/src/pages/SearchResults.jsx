import React, { useEffect, useState, useContext } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getAccessToken } from "../api/axios";
import CouponCard from "../components/CouponCard";
import CouponSkeleton from "../components/CouponSkeleton";
import CouponModal from "../components/CouponModal";
import LoginRequiredModal from "../components/LoginRequiredModal";
import { AuthContext } from "../contexts/AuthContext";

const PAGE_LIMIT = 12;

export default function SearchResults() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get("q") || "";
  const page = Math.max(parseInt(searchParams.get("page") || "1", 10) || 1, 1);

  const { user, token } = useContext(AuthContext);
  const accessToken = token || getAccessToken();

  const [coupons, setCoupons] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [activeCoupon, setActiveCoupon] = useState(null);
  const [showLogin, setShowLogin] = useState(false);

  /* ================= FETCH SEARCH RESULTS ================= */
  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setCoupons([]);
      setTotal(0);
      setTotalPages(0);
      setError("");
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function fetchResults() {
      try {
        setLoading(true);
        setError("");
        const res = await api.get("/coupons", {
          params: { search: trimmed, page, limit: PAGE_LIMIT },
          signal: controller.signal,
        });
        setCoupons(res.data?.coupons || []);
        setTotal(res.data?.total ?? 0);
        setTotalPages(res.data?.totalPages ?? 0);
      } catch (err) {
        if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
          return;
        }
        console.error("Search fetch failed", err);
        setCoupons([]);
        setError("Failed to fetch search results. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchResults();
    return () => controller.abort();
  }, [q, page, reloadTick]);

  const goToPage = (nextPage) => {
    setSearchParams({ q, page: String(nextPage) });
  };

  /* ================= SHOW COUPON ================= */
  const handleShowCoupon = (coupon) => {
    if (!user) {
      setShowLogin(true);
      return;
    }
    setActiveCoupon(coupon);
  };

  /* ================= SAVE / UNSAVE SYNC ================= */
  const handleSaveChange = (id, saved) => {
    setCoupons((prev) =>
      prev.map((c) => (c._id === id ? { ...c, isSaved: saved } : c))
    );
    setActiveCoupon((prev) =>
      prev && prev._id === id ? { ...prev, isSaved: saved } : prev
    );
  };

  const handleSave = async (id) => {
    if (!accessToken) {
      setShowLogin(true);
      return;
    }

    try {
      await api.post(`/coupons/${id}/save`);
      handleSaveChange(id, true);
    } catch (err) {
      console.error("Save coupon failed", err);
    }
  };

  const handleUnsave = async (id) => {
    if (!accessToken) {
      setShowLogin(true);
      return;
    }

    try {
      await api.delete(`/coupons/${id}/save`);
      handleSaveChange(id, false);
    } catch (err) {
      console.error("Unsave coupon failed", err);
    }
  };

  return (
    <div className="container mx-auto px-4 pt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h1 className="text-xl font-semibold">
          Search results for “{q}”
        </h1>
        {!loading && !error && total > 0 && (
          <span className="text-sm text-muted">
            {total} {total === 1 ? "result" : "results"}
          </span>
        )}
      </div>

      {loading ? (
        <CouponSkeleton />
      ) : error ? (
        <div className="card-default p-8 text-center space-y-3">
          <p className="text-red-500 text-sm">{error}</p>
          <button
            onClick={() => setReloadTick((t) => t + 1)}
            className="btn-gradient px-4 py-2 rounded-lg text-sm"
          >
            Retry
          </button>
        </div>
      ) : coupons.length ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {coupons.map((c) => (
              <CouponCard
                key={c._id}
                coupon={c}
                onShow={() => handleShowCoupon(c)}
                onSave={() => handleSave(c._id)}
                onUnsave={() => handleUnsave(c._id)}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button
                onClick={() => goToPage(page - 1)}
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
                onClick={() => goToPage(page + 1)}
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
        <p className="text-muted">No results found.</p>
      )}

      {/* LOGIN REQUIRED MODAL */}
      <LoginRequiredModal
        open={showLogin}
        onClose={() => setShowLogin(false)}
      />

      {/* COUPON MODAL */}
      {activeCoupon && (
        <CouponModal
          coupon={activeCoupon}
          onClose={() => setActiveCoupon(null)}
          onSaveChange={handleSaveChange}
        />
      )}
    </div>
  );
}
