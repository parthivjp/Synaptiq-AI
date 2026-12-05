import { Message, Conversation } from "../conversations/model.js";
import { Feedback } from "./model.js";

function notFound() {
  const error = new Error("Assistant response was not found.");
  error.status = 404;
  error.code = "MESSAGE_NOT_FOUND";
  return error;
}

export async function rateMessage(userId, { conversationId, messageId, rating, comment = "" }) {
  const ownsConversation = await Conversation.exists({ _id: conversationId, userId });
  if (!ownsConversation) throw notFound();

  const message = await Message.exists({
    _id: messageId,
    conversationId,
    userId,
    role: "assistant",
  });
  if (!message) throw notFound();

  const feedback = await Feedback.findOneAndUpdate(
    { userId, messageId },
    { $set: { conversationId, rating, comment } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  return {
    id: feedback._id.toString(),
    messageId: feedback.messageId.toString(),
    rating: feedback.rating,
    comment: feedback.comment,
    updatedAt: feedback.updatedAt,
  };
}

export async function getRatings(userId, conversationId, messageIds) {
  const feedback = await Feedback.find({ userId, conversationId, messageId: { $in: messageIds } })
    .select("messageId rating")
    .lean();
  return new Map(feedback.map((item) => [item.messageId.toString(), item.rating]));
}
