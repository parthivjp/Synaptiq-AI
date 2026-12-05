import { z } from "zod";

const empty = z.object({});
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");
const pagination = z.object({
  cursor: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const listConversationsSchema = z.object({ body: empty, params: empty, query: pagination });
export const createConversationSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(80).optional(),
    category: z.enum(["casual", "professional", "creative"]).optional(),
  }),
  params: empty,
  query: empty,
});
export const conversationIdSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: empty,
});
export const updateConversationSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(80).optional(),
      category: z.enum(["casual", "professional", "creative"]).optional(),
    })
    .refine((value) => Object.keys(value).length > 0, "Provide a title or category."),
  params: z.object({ id: objectId }),
  query: empty,
});
export const listMessagesSchema = z.object({
  body: empty,
  params: z.object({ id: objectId }),
  query: pagination,
});
export const createMessageSchema = z.object({
  body: z.object({ content: z.string().trim().min(1).max(12000) }),
  params: z.object({ id: objectId }),
  query: empty,
});
