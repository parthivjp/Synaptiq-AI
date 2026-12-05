import { z } from "zod";

const credentials = z.object({
  email: z
    .string()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128),
});

export const signupSchema = z.object({ body: credentials, params: z.object({}), query: z.object({}) });
export const loginSchema = z.object({ body: credentials, params: z.object({}), query: z.object({}) });
export const emptyAuthRequestSchema = z.object({
  body: z.object({}).strict(),
  params: z.object({}).strict(),
  query: z.object({}).strict(),
});
