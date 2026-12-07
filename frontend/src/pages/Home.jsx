// src/pages/Home.jsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";
import CouponList from "../components/CouponList";
import HeroSlider from "../components/HeroSlider";
import TopStores from "../components/TopStores";
import CouponSkeleton from "../components/CouponSkeleton";
import DealsOfTheDay from "../components/DealsOfDay";
import RecentlyViewed from "../components/RecentlyViewed";
import CouponModal from "../components/CouponModal";

export default function Home() {
  const [coupons, setCoupons] = useState([]);
  const [highlights, setHighlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalCoupon, setModalCoupon] = useState(null);

  const [filters, setFilters] = useState({
    store: null,
    category: null,
  });
  const [reloadTick, setReloadTick] = useState(0);

  const highlightsRef = useRef([]);
  const couponsRef = useRef([]);

  useEffect(() => {
    couponsRef.current = coupons;
  }, [coupons]);

  /* ---------------- FETCH COUPONS ---------------- */
  useEffect(() => {
    const controller = new AbortController();

    async function fetchCoupons() {
      try {
        setLoading(true);
        setError("");

        const params = { limit: 10, skipCount: 1 };
        if (filters.store) params.store = filters.store;
        if (filters.category) params.category = filters.category;

        const res = await api.get("/coupons", {
          params,
          signal: controller.signal,
        });

        const nextCoupons = res.data?.coupons || [];
        setCoupons(nextCoupons);

        // Preserve initial unfiltered batch for Deal of the Day and Top Stores
        if (!filters.store && !filters.category && highlightsRef.current.length === 0) {
          highlightsRef.current = nextCoupons;
          setHighlights(nextCoupons);
        }
      } catch (err) {
        if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
          return;
        }
        console.error(err);
        setError("Failed to load coupons. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchCoupons();
    return () => controller.abort();
  }, [filters.store, filters.category, reloadTick]);

  /* ---------------- GLOBAL EVENTS ---------------- */
  useEffect(() => {
    const onFilter = (e) =>
      setFilters((prev) => ({
        ...prev,
        ...(e.detail?.store !== undefined ? { store: e.detail.store } : {}),
        ...(e.detail?.category !== undefined ? { category: e.detail.category } : {}),
      }));

    const onShowDeal = (e) => {
      const targetId = e.detail?.couponId;
      if (!targetId) return;
      const match =
        couponsRef.current.find((c) => c._id === targetId) ||
        highlightsRef.current.find((c) => c._id === targetId);
      if (match) setModalCoupon(match);
    };

    window.addEventListener("filters", onFilter);
    window.addEventListener("showDeal", onShowDeal);

    return () => {
      window.removeEventListener("filters", onFilter);
      window.removeEventListener("showDeal", onShowDeal);
    };
  }, []);

  const handleSaveChange = useCallback((id, saved) => {
    const updateList = (list) =>
      list.map((c) => (c._id === id ? { ...c, isSaved: saved } : c));
    setCoupons(updateList);
    setHighlights((prev) => {
      const next = updateList(prev);
      highlightsRef.current = next;
      return next;
    });
    setModalCoupon((prev) => (prev && prev._id === id ? { ...prev, isSaved: saved } : prev));
  }, []);

  const dealSource = highlights.length ? highlights : coupons;

  return (
    <div className="space-y-10">
      {/* DEAL OF THE DAY (HIGHLIGHT STRIP) */}
      <DealsOfTheDay coupons={dealSource} />

      {/* HERO (always visible during loading and errors) */}
      <HeroSlider />

      {/* TOP STORES */}
      <TopStores coupons={dealSource} />

      {/* COUPONS */}
      <section id="coupons-section">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">
            Top Coupons
          </h2>

          {(filters.store || filters.category) && (
            <button
              onClick={() => setFilters({ store: null, category: null })}
              className="text-sm text-indigo-600 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <CouponSkeleton count={6} />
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
        ) : (
          <CouponList coupons={coupons} onSaveChange={handleSaveChange} />
        )}
      </section>

      {/* RECENTLY VIEWED */}
      <RecentlyViewed />

      {modalCoupon && (
        <CouponModal
          coupon={modalCoupon}
          onClose={() => setModalCoupon(null)}
          onSaveChange={handleSaveChange}
        />
      )}
    </div>
  );
}
