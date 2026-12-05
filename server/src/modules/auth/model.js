import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["user", "admin"], default: "user", required: true },
    preferences: {
      theme: { type: String, enum: ["light", "dark", "system"], default: "system" },
      chatbotName: { type: String, default: "Synaptiq AI", maxlength: 40 },
    },
  },
  { timestamps: true },
);

const refreshSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jti: { type: String, required: true, unique: true, index: true },
    tokenHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const User = mongoose.models.User ?? mongoose.model("User", userSchema);
export const RefreshSession =
  mongoose.models.RefreshSession ?? mongoose.model("RefreshSession", refreshSessionSchema);
