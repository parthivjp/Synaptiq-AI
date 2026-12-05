import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const requestId = z.string().uuid();

export const handshakeSchema = z.object({ token: z.string().min(1).max(8192) });
export const joinSchema = z.object({ conversationId: objectId });
export const sendSchema = z.object({
  conversationId: objectId,
  requestId,
  content: z.string().trim().min(1).max(12000),
  category: z.enum(["casual", "professional", "creative"]).optional(),
});
export const regenerateSchema = z.object({
  conversationId: objectId,
  requestId,
  assistantMessageId: objectId,
});
export const stopSchema = z.object({ requestId });
