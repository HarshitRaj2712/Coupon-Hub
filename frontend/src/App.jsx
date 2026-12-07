import React, { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";

import Home from "./pages/Home";

/* Layout components */
import Navbar from "./components/Navbar";
import SecondaryNav from "./components/SecondaryNav";
import ProtectedRoute from "./components/ProtectedRoute";
import FooterPro from "./components/FooterPro";
import AdminRoute from "./components/AdminRoute";

import "./App.css";

/* Lazy-loaded secondary routes */
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AddCoupon = lazy(() => import("./pages/AddCoupon"));
const EditCoupon = lazy(() => import("./pages/EditCoupon"));
const AdminReports = lazy(() => import("./pages/AdminReports"));
const SearchResults = lazy(() => import("./pages/SearchResults"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));

/* Lazy-loaded footer pages */
const About = lazy(() => import("./pages/footer/About"));
const Contact = lazy(() => import("./pages/footer/Contact"));
const Privacy = lazy(() => import("./pages/footer/Privacy"));
const HowToFindDeals = lazy(() => import("./pages/footer/HowToFindDeals"));
const HowListingWorks = lazy(() => import("./pages/footer/HowListingWorks"));
const Terms = lazy(() => import("./pages/footer/Terms"));
const FAQ = lazy(() => import("./pages/footer/FAQ"));

function PageLoader() {
  return (
    <div className="py-20 text-center text-sm text-muted">
      Loading page…
    </div>
  );
}

/* ================= LAYOUT WRAPPER ================= */
function LayoutWrapper({ children }) {
  const location = useLocation();

  const hideFooter = ["/login", "/signup"].includes(location.pathname);
  const isAuthPage = ["/login", "/signup"].includes(location.pathname);

  const [topOffset, setTopOffset] = useState(64);

  useEffect(() => {
    function measure() {
      const nav = document.getElementById("main-navbar");
      const sec = document.getElementById("secondary-nav");

      const navH = nav?.getBoundingClientRect().height || 0;
      const secH = sec?.getBoundingClientRect().height || 0;

      setTopOffset(Math.ceil(navH + secH));
    }

    measure();
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("scroll", measure, { passive: true });

    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      {/* HEADER */}
      <Navbar />
      <SecondaryNav />

      {/* MAIN CONTENT */}
      <main className="flex-1 mt-18">
        <div
          className={isAuthPage ? "" : "container mx-auto p-4"}
          style={{ paddingTop: `${topOffset}px` }}
        >
          {children}
        </div>
      </main>

      {/* FOOTER */}
      {!hideFooter && <FooterPro />}
    </div>
  );
}

/* ================= APP ================= */
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LayoutWrapper>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* PUBLIC */}
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/search" element={<SearchResults />} />

              {/* PROTECTED */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/add-coupon"
                element={
                  <ProtectedRoute>
                    <AddCoupon />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/edit-coupon/:id"
                element={
                  <ProtectedRoute>
                    <EditCoupon />
                  </ProtectedRoute>
                }
              />

              {/* ADMIN */}
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboard />
                  </AdminRoute>
                }
              />

              <Route
                path="/admin/reports"
                element={
                  <AdminRoute>
                    <AdminReports />
                  </AdminRoute>
                }
              />

              {/* FOOTER PAGES */}
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/how-to-find-deals" element={<HowToFindDeals />} />
              <Route path="/how-listing-works" element={<HowListingWorks />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/faq" element={<FAQ />} />
            </Routes>
          </Suspense>
        </LayoutWrapper>
      </AuthProvider>
    </BrowserRouter>
  );
}
