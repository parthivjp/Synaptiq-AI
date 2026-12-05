import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authAttemptLimiter, authenticatedUserLimiter } from "../../middleware/rateLimiters.js";
import { requireDatabase } from "../../middleware/requireDatabase.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./controller.js";
import { emptyAuthRequestSchema, loginSchema, signupSchema } from "./validation.js";

export const authRouter = Router();

authRouter.use(requireDatabase);
authRouter.post("/signup", authAttemptLimiter, validate(signupSchema), controller.signup);
authRouter.post("/login", authAttemptLimiter, validate(loginSchema), controller.login);
authRouter.post("/refresh", validate(emptyAuthRequestSchema), controller.refresh);
authRouter.post("/logout", validate(emptyAuthRequestSchema), controller.logout);
authRouter.get("/me", authenticate, authenticatedUserLimiter, controller.currentUser);
