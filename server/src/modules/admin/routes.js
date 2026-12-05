import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/authenticate.js";
import { authenticatedUserLimiter } from "../../middleware/rateLimiters.js";
import { requireDatabase } from "../../middleware/requireDatabase.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./controller.js";
import { analyticsSchema } from "./validation.js";

export const adminRouter = Router();

adminRouter.use(requireDatabase, authenticate, authenticatedUserLimiter, requireRole("admin"));
adminRouter.get("/analytics", validate(analyticsSchema), controller.analytics);
