import { z } from "zod";

export const analyticsSchema = z.object({
  body: z.object({}),
  params: z.object({}),
  query: z.object({
    days: z.coerce.number().int().min(7).max(90).default(30),
  }),
});
