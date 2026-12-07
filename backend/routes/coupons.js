const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Coupon = require("../models/Coupon");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const requireAdmin = require("../middleware/requireAdmin");

const ALLOWED_COUPON_FIELDS = [
  "title",
  "store",
  "category",
  "code",
  "description",
  "discountType",
  "discountValue",
  "sourceUrl",
  "expiryDate",
];

const PUBLIC_FIELDS =
  "title store category code description discountType discountValue sourceUrl expiryDate verified views savesCount createdAt";

function pickCouponFields(body = {}) {
  const data = {};
  for (const field of ALLOWED_COUPON_FIELDS) {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  }
  return data;
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeCoupon(coupon, userId) {
  const { savedBy, ...rest } = coupon;
  if (!userId) {
    return rest;
  }
  const isSaved = Array.isArray(savedBy)
    ? savedBy.some((id) => String(id) === String(userId))
    : false;
  return { ...rest, isSaved };
}

/* ============================
   ADD COUPON
   POST /api/coupons
============================ */
router.post("/", requireAuth, async (req, res) => {
  try {
    const coupon = new Coupon({
      ...pickCouponFields(req.body),
      createdBy: req.user.id,
    });

    await coupon.save();
    res.status(201).json({ coupon: serializeCoupon(coupon.toObject(), req.user.id) });
  } catch (err) {
    console.error("Add coupon error:", err);
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: err.message });
    }
    res.status(500).json({ message: "Failed to add coupon" });
  }
});

/* ============================
   GET ALL PUBLIC COUPONS
   GET /api/coupons
============================ */
router.get("/", optionalAuth, async (req, res) => {
  try {
    const {
      search = "",
      store = "",
      category = "",
      page = 1,
      limit = 20,
      skipCount = "",
    } = req.query;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const parsedLimit = parseInt(limit, 10);
    const limitNum = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 20, 1), 100);
    const shouldSkipCount = skipCount === "1" || skipCount === "true";

    const trimmedSearch = String(search).trim().slice(0, 100);
    const trimmedStore = String(store).trim().slice(0, 60);
    const trimmedCategory = String(category).trim().slice(0, 60);

    const query = {
      expiryDate: { $gte: new Date() },
    };

    if (trimmedStore) {
      query.store = trimmedStore;
    }

    if (trimmedCategory) {
      query.category = trimmedCategory;
    }

    if (trimmedSearch) {
      const safeSearch = escapeRegex(trimmedSearch);
      query.$or = [
        { title: { $regex: safeSearch, $options: "i" } },
        { store: { $regex: safeSearch, $options: "i" } },
        { code: { $regex: safeSearch, $options: "i" } },
      ];
    }

    const userId = req.user?.id || null;
    const projection = userId ? `${PUBLIC_FIELDS} savedBy` : PUBLIC_FIELDS;

    // Keep authenticated responses out of shared caches
    res.set("Vary", "Authorization");
    if (req.headers.authorization) {
      res.set("Cache-Control", "private, no-store");
    } else {
      res.set("Cache-Control", "public, max-age=30");
    }

    const useCollation = Boolean(trimmedStore || trimmedCategory);

    if (shouldSkipCount) {
      let findQuery = Coupon.find(query, projection)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum + 1)
        .lean();

      if (useCollation) {
        findQuery = findQuery.collation({ locale: "en", strength: 2 });
      }

      const rows = await findQuery;
      const hasMore = rows.length > limitNum;
      const coupons = (hasMore ? rows.slice(0, limitNum) : rows).map((c) =>
        serializeCoupon(c, userId)
      );

      return res.json({ coupons, page: pageNum, hasMore });
    }

    let countQuery = Coupon.countDocuments(query);
    let findQuery = Coupon.find(query, projection)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    if (useCollation) {
      countQuery = countQuery.collation({ locale: "en", strength: 2 });
      findQuery = findQuery.collation({ locale: "en", strength: 2 });
    }

    const [total, rawCoupons] = await Promise.all([countQuery, findQuery]);
    const coupons = rawCoupons.map((c) => serializeCoupon(c, userId));
    const totalPages = Math.ceil(total / limitNum);

    return res.json({ coupons, total, page: pageNum, totalPages });
  } catch (err) {
    console.error("Fetch coupons error:", err);
    res.status(500).json({ message: "Failed to fetch coupons" });
  }
});

/* ============================
   MY COUPONS
   GET /api/coupons/my/list
============================ */
router.get("/my/list", requireAuth, async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");
    const pageNum = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const parsedLimit = parseInt(req.query.limit, 10);
    const limitNum = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 50, 1), 100);

    const query = {
      createdBy: req.user.id,
      expiryDate: { $gte: new Date() },
    };

    const [total, rows] = await Promise.all([
      Coupon.countDocuments(query),
      Coupon.find(query, PUBLIC_FIELDS)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
    ]);

    res.json({
      coupons: rows,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    console.error("Fetch my coupons error:", err);
    res.status(500).json({ message: "Failed to fetch my coupons" });
  }
});

/* ============================
   SAVED COUPONS
   GET /api/coupons/saved/list
============================ */
router.get("/saved/list", requireAuth, async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");
    const pageNum = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const parsedLimit = parseInt(req.query.limit, 10);
    const limitNum = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 50, 1), 100);

    const query = {
      savedBy: req.user.id,
      expiryDate: { $gte: new Date() },
    };

    const [total, rows] = await Promise.all([
      Coupon.countDocuments(query),
      Coupon.find(query, PUBLIC_FIELDS)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
    ]);

    const coupons = rows.map((c) => ({ ...c, isSaved: true }));

    res.json({
      coupons,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    console.error("Fetch saved coupons error:", err);
    res.status(500).json({ message: "Failed to fetch saved coupons" });
  }
});

/* ============================
   ADMIN: GET ALL COUPONS
   GET /api/coupons/admin/all
============================ */
router.get("/admin/all", requireAuth, requireAdmin, async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");

    // Optional targeted lookup by IDs (used by AdminReports for localStorage report IDs)
    if (req.query.ids) {
      const idList = String(req.query.ids)
        .split(",")
        .map((id) => id.trim())
        .filter((id) => isValidObjectId(id))
        .slice(0, 100);

      if (!idList.length) {
        return res.json({ coupons: [] });
      }

      const coupons = await Coupon.find({ _id: { $in: idList } }, PUBLIC_FIELDS)
        .sort({ createdAt: -1 })
        .lean();

      return res.json({ coupons });
    }

    const pageNum = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const parsedLimit = parseInt(req.query.limit, 10);
    const limitNum = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 24, 1), 100);

    const [total, rawCoupons, aggregateResult] = await Promise.all([
      Coupon.countDocuments({}),
      Coupon.find({}, `${PUBLIC_FIELDS} createdBy`)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate("createdBy", "name email")
        .lean(),
      Coupon.aggregate([
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalCoupons: { $sum: 1 },
                  totalSaves: { $sum: { $ifNull: ["$savesCount", 0] } },
                  totalViews: { $sum: { $ifNull: ["$views", 0] } },
                },
              },
            ],
            topSaved: [
              { $match: { savesCount: { $gt: 0 } } },
              { $sort: { savesCount: -1 } },
              { $limit: 5 },
              {
                $project: {
                  _id: 0,
                  name: { $ifNull: ["$title", "$store"] },
                  saves: "$savesCount",
                },
              },
            ],
          },
        },
      ]),
    ]);

    const summaryDoc = aggregateResult?.[0]?.totals?.[0] || {
      totalCoupons: 0,
      totalSaves: 0,
      totalViews: 0,
    };
    const topSavedCoupons = aggregateResult?.[0]?.topSaved || [];

    res.json({
      coupons: rawCoupons,
      page: pageNum,
      total,
      totalPages: Math.ceil(total / limitNum),
      summary: {
        totalCoupons: summaryDoc.totalCoupons,
        totalSaves: summaryDoc.totalSaves,
        totalViews: summaryDoc.totalViews,
        topSavedCoupons,
      },
    });
  } catch (err) {
    console.error("Admin fetch all coupons error:", err);
    res.status(500).json({ message: "Failed to fetch all coupons" });
  }
});

/* ============================
   ADMIN DELETE ANY COUPON
   DELETE /api/coupons/admin/:id
============================ */
router.delete("/admin/:id", requireAuth, requireAdmin, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid coupon ID" });
  }

  try {
    const deleted = await Coupon.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({ message: "Coupon not found" });
    }

    res.json({ message: "Coupon deleted by admin" });
  } catch (err) {
    console.error("Admin delete error:", err);
    res.status(500).json({ message: "Admin delete failed" });
  }
});

/* ============================
   GET SINGLE COUPON (EDIT)
   GET /api/coupons/:id
============================ */
router.get("/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid coupon ID" });
  }

  try {
    res.set("Cache-Control", "private, no-store");
    const coupon = await Coupon.findOne(
      {
        _id: req.params.id,
        createdBy: req.user.id,
      },
      PUBLIC_FIELDS
    ).lean();

    if (!coupon) {
      return res.status(404).json({ message: "Coupon not found" });
    }

    if (coupon.expiryDate < new Date()) {
      return res.status(400).json({ message: "Coupon has expired" });
    }

    await Coupon.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });

    res.json({ coupon });
  } catch (err) {
    console.error("Fetch coupon error:", err);
    res.status(500).json({ message: "Failed to fetch coupon" });
  }
});

/* ============================
   UPDATE COUPON
   PUT /api/coupons/:id
============================ */
router.put("/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid coupon ID" });
  }

  try {
    const coupon = await Coupon.findOne({
      _id: req.params.id,
      createdBy: req.user.id,
    });

    if (!coupon) {
      return res.status(404).json({ message: "Coupon not found" });
    }

    if (coupon.expiryDate < new Date()) {
      return res
        .status(400)
        .json({ message: "Coupon has expired and cannot be edited" });
    }

    Object.assign(coupon, pickCouponFields(req.body));
    await coupon.save();

    res.json({ coupon: serializeCoupon(coupon.toObject(), req.user.id) });
  } catch (err) {
    console.error("Update coupon error:", err);
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: err.message });
    }
    res.status(500).json({ message: "Update failed" });
  }
});

/* ============================
   DELETE COUPON
   DELETE /api/coupons/:id
============================ */
router.delete("/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid coupon ID" });
  }

  try {
    const deleted = await Coupon.findOneAndDelete({
      _id: req.params.id,
      createdBy: req.user.id,
    });

    if (!deleted) {
      return res.status(404).json({ message: "Coupon not found" });
    }

    res.json({ message: "Coupon deleted" });
  } catch (err) {
    console.error("Delete coupon error:", err);
    res.status(500).json({ message: "Delete failed" });
  }
});

/* ============================
   SAVE / UNSAVE COUPON
============================ */
router.post("/:id/save", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid coupon ID" });
  }

  try {
    const exists = await Coupon.exists({ _id: req.params.id });
    if (!exists) {
      return res.status(404).json({ message: "Coupon not found" });
    }

    await Coupon.updateOne(
      { _id: req.params.id, savedBy: { $ne: req.user.id } },
      { $addToSet: { savedBy: req.user.id }, $inc: { savesCount: 1 } }
    );

    res.json({ saved: true });
  } catch (err) {
    console.error("Save coupon error:", err);
    res.status(500).json({ message: "Failed to save coupon" });
  }
});

router.delete("/:id/save", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid coupon ID" });
  }

  try {
    const exists = await Coupon.exists({ _id: req.params.id });
    if (!exists) {
      return res.status(404).json({ message: "Coupon not found" });
    }

    await Coupon.updateOne(
      { _id: req.params.id, savedBy: req.user.id },
      {
        $pull: { savedBy: req.user.id },
        $inc: { savesCount: -1 },
      }
    );

    res.json({ saved: false });
  } catch (err) {
    console.error("Unsave coupon error:", err);
    res.status(500).json({ message: "Failed to unsave coupon" });
  }
});

module.exports = router;
