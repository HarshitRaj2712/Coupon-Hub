const jwt = require("jsonwebtoken");

function getAccessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("JWT_ACCESS_SECRET is required in production");
  }
  return secret || "dev_access_secret";
}

function requireAuth(req, res, next) {
  const auth = req.headers.authorization;

  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const token = auth.split(" ")[1];
    const payload = jwt.verify(token, getAccessSecret());

    // ✅ Normalize user payload
    req.user = {
      id: payload.id,
      roles: payload.roles || ["user"], // default safety
    };

    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

function optionalAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return next();
  }

  try {
    const token = auth.split(" ")[1];
    const payload = jwt.verify(token, getAccessSecret());
    req.user = {
      id: payload.id,
      roles: payload.roles || ["user"],
    };
  } catch {
    // Ignore invalid optional token on public endpoints
  }

  next();
}

module.exports = { requireAuth, optionalAuth, getAccessSecret };
