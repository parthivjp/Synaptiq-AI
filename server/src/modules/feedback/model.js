import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: "Message", required: true },
    rating: { type: String, enum: ["up", "down"], required: true },
    comment: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true },
);

feedbackSchema.index({ userId: 1, messageId: 1 }, { unique: true });
feedbackSchema.index({ userId: 1, createdAt: -1 });
feedbackSchema.index({ rating: 1, createdAt: -1 });

export const Feedback = mongoose.models.Feedback ?? mongoose.model("Feedback", feedbackSchema);
