import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 80, default: "New conversation" },
    category: { type: String, enum: ["casual", "professional", "creative"], default: "casual" },
  },
  { timestamps: true },
);

conversationSchema.index({ userId: 1, updatedAt: -1, _id: -1 });

const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 12000 },
    tokenUsage: {
      input: { type: Number, min: 0, default: 0 },
      output: { type: Number, min: 0, default: 0 },
    },
    responseTimeMs: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });

export const Conversation =
  mongoose.models.Conversation ?? mongoose.model("Conversation", conversationSchema);
export const Message = mongoose.models.Message ?? mongoose.model("Message", messageSchema);
