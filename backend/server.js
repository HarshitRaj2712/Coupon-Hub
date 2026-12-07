// backend/server.js
const express = require("express");
const compression = require("compression");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const morgan = require("morgan");
require("dotenv").config();

const authRoutes = require("./routes/auth");
const couponRoutes = require("./routes/coupons");

const app = express();

// Trust Render / reverse-proxy headers so secure cookies work behind TLS termination
app.set("trust proxy", 1);

const defaultOrigins = [
  "http://localhost:5173",
  "https://coupon-hub-six.vercel.app",
];
const envOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins]));

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser / same-origin requests with no Origin header
      if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ""))) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);

app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(compression());
app.use(express.json());
app.use(cookieParser());

// routes
app.use("/api/auth", authRoutes);
app.use("/api/coupons", couponRoutes);

// health checks
app.get("/", (req, res) => {
  res.send("API is running");
});

app.get("/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    ok: dbConnected,
    db: dbConnected ? "connected" : "disconnected",
  });
});

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  const status = err.status || 500;
  res.status(status).json({ message: err.message || "Internal server error" });
});

function validateConfig() {
  if (process.env.NODE_ENV !== "production") return;

  const missing = [];
  if (!process.env.MONGO_URI || !process.env.MONGO_URI.trim()) {
    missing.push("MONGO_URI");
  }
  if (!process.env.JWT_ACCESS_SECRET || !process.env.JWT_ACCESS_SECRET.trim()) {
    missing.push("JWT_ACCESS_SECRET");
  }

  if (missing.length > 0) {
    console.error(
      `Startup aborted: missing required production environment variable(s): ${missing.join(", ")}`
    );
    process.exit(1);
  }
}

const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/couponwala";

async function startServer() {
  validateConfig();

  try {
    await mongoose.connect(MONGO_URI);
    console.log("MongoDB connected");
  } catch (err) {
    console.error("MongoDB connection error:", err.message);
    process.exit(1);
  }

  return new Promise((resolve) => {
    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server started on 0.0.0.0:${PORT}`);
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer, validateConfig };
