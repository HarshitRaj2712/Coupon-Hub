// backend/models/Coupon.js
const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    store: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      trim: true,
    },

    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    description: {
      type: String,
    },

    discountType: {
      type: String,
      enum: ["percent", "flat", "free-shipping"],
      default: "flat",
    },

    discountValue: {
      type: Number,
      default: 0,
    },

    sourceUrl: {
      type: String,
      default: "",
    },

    expiryDate: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 }, // 🔥 AUTO DELETE
    },

    views: {
      type: Number,
      default: 0,
    },
    savesCount: {
      type: Number,
      default: 0,
    },


    verified: {
      type: Boolean,
      default: false,
    },

    /** 🔐 OWNER (for "My Coupons") */
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    /** ⭐ USERS WHO SAVED THIS COUPON */
    savedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  { timestamps: true }
);

// Preserve expiryDate TTL policy above (expireAfterSeconds: 0) while indexing common query shapes
couponSchema.index({ createdAt: -1, expiryDate: 1 });
couponSchema.index(
  { store: 1, createdAt: -1, expiryDate: 1 },
  { collation: { locale: "en", strength: 2 } }
);
couponSchema.index(
  { category: 1, createdAt: -1, expiryDate: 1 },
  { collation: { locale: "en", strength: 2 } }
);
couponSchema.index({ createdBy: 1, createdAt: -1, expiryDate: 1 });
couponSchema.index({ savedBy: 1, createdAt: -1, expiryDate: 1 });
couponSchema.index({ savesCount: -1 });

module.exports = mongoose.model("Coupon", couponSchema);
