import { z } from "zod";

const empty = z.object({});
const preferences = z
  .object({
    theme: z.enum(["light", "dark", "system"]).optional(),
    chatbotName: z.string().trim().min(1).max(40).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Provide at least one preference to update.");

export const getProfileSchema = z.object({ body: empty, params: empty, query: empty });
export const updatePreferencesSchema = z.object({
  body: preferences,
  params: empty,
  query: empty,
});
