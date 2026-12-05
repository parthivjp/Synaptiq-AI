import mongoose from "mongoose";
import { getRatings } from "../feedback/service.js";
import { Conversation, Message } from "./model.js";

function encodeCursor(date, id) {
  return Buffer.from(`${date.toISOString()}|${id}`).toString("base64url");
}

function decodeCursor(cursor) {
  if (!cursor) return null;
  try {
    const [date, id, ...extra] = Buffer.from(cursor, "base64url").toString().split("|");
    const parsedDate = new Date(date);
    if (extra.length || Number.isNaN(parsedDate.getTime()) || !mongoose.isValidObjectId(id)) return null;
    return { date: parsedDate, id: new mongoose.Types.ObjectId(id) };
  } catch {
    return null;
  }
}

function cursorFilter(cursor, field = "updatedAt") {
  if (!cursor) return null;
  const parsed = decodeCursor(cursor);
  if (!parsed) {
    const error = new Error("Pagination cursor is invalid.");
    error.status = 400;
    error.code = "INVALID_CURSOR";
    throw error;
  }
  return {
    $or: [{ [field]: { $lt: parsed.date } }, { [field]: parsed.date, _id: { $lt: parsed.id } }],
  };
}

function paginationResult(rows, limit, field) {
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page,
    nextCursor: hasMore && last ? encodeCursor(last[field], last._id) : null,
  };
}

function toConversation(conversation) {
  return {
    id: conversation._id.toString(),
    title: conversation.title,
    category: conversation.category,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
}

function toMessage(message) {
  return {
    id: message._id.toString(),
    role: message.role,
    content: message.content,
    tokenUsage: message.tokenUsage,
    responseTimeMs: message.responseTimeMs,
    createdAt: message.createdAt,
  };
}

function notFound() {
  const error = new Error("Conversation was not found.");
  error.status = 404;
  error.code = "CONVERSATION_NOT_FOUND";
  return error;
}

export async function listConversations(userId, { cursor, limit }) {
  const filter = { userId };
  const before = cursorFilter(cursor);
  if (before) Object.assign(filter, before);
  const rows = await Conversation.find(filter)
    .sort({ updatedAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const result = paginationResult(rows, limit, "updatedAt");
  return { items: result.items.map(toConversation), nextCursor: result.nextCursor };
}

export async function createConversation(userId, data) {
  const conversation = await Conversation.create({ userId, ...data });
  return toConversation(conversation);
}

export async function getConversation(userId, id) {
  const conversation = await Conversation.findOne({ _id: id, userId }).lean();
  if (!conversation) throw notFound();
  return toConversation(conversation);
}

export async function updateConversation(userId, id, updates) {
  const conversation = await Conversation.findOneAndUpdate(
    { _id: id, userId },
    { $set: updates },
    { new: true, runValidators: true },
  ).lean();
  if (!conversation) throw notFound();
  return toConversation(conversation);
}

export async function deleteConversation(userId, id) {
  const conversation = await Conversation.findOneAndDelete({ _id: id, userId });
  if (!conversation) throw notFound();
  await Message.deleteMany({ conversationId: conversation._id, userId });
}

export async function listMessages(userId, conversationId, { cursor, limit }) {
  const conversation = await Conversation.findOne({ _id: conversationId, userId }).select("_id").lean();
  if (!conversation) throw notFound();

  const filter = { userId, conversationId };
  const before = cursorFilter(cursor, "createdAt");
  if (before) Object.assign(filter, before);
  const rows = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const result = paginationResult(rows, limit, "createdAt");
  const ratings = await getRatings(
    userId,
    conversationId,
    result.items.map((message) => message._id),
  );
  return {
    items: result.items
      .map((message) => ({
        ...toMessage(message),
        feedback: ratings.get(message._id.toString()) ?? null,
      }))
      .reverse(),
    nextCursor: result.nextCursor,
  };
}

export async function createMessage(userId, conversationId, content) {
  const conversation = await Conversation.findOne({ _id: conversationId, userId });
  if (!conversation) throw notFound();

  const message = await Message.create({ userId, conversationId, role: "user", content });
  if (conversation.title === "New conversation") {
    const hasEarlierMessage = await Message.exists({
      conversationId,
      role: "user",
      _id: { $ne: message._id },
    });
    if (!hasEarlierMessage) {
      const title = content.replace(/\s+/g, " ").trim().slice(0, 60) || "New conversation";
      conversation.title = title;
    }
  }
  conversation.updatedAt = new Date();
  await conversation.save();
  return { message: toMessage(message), conversation: toConversation(conversation) };
}
