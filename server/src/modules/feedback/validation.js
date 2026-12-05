import { z } from "zod";

const empty = z.object({});
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");

export const createFeedbackSchema = z.object({
  body: z.object({
    conversationId: objectId,
    messageId: objectId,
    rating: z.enum(["up", "down"]),
    comment: z.string().trim().max(500).optional(),
  }),
  params: empty,
  query: empty,
});
