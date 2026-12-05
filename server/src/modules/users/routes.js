import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authenticatedUserLimiter } from "../../middleware/rateLimiters.js";
import { requireDatabase } from "../../middleware/requireDatabase.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./controller.js";
import { getProfileSchema, updatePreferencesSchema } from "./validation.js";

export const usersRouter = Router();

usersRouter.use(requireDatabase, authenticate, authenticatedUserLimiter);
usersRouter.get("/me", validate(getProfileSchema), controller.getProfile);
usersRouter.patch("/me/preferences", validate(updatePreferencesSchema), controller.updatePreferences);
