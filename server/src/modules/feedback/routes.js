import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireDatabase } from "../../middleware/requireDatabase.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./controller.js";
import { createFeedbackSchema } from "./validation.js";

export const feedbackRouter = Router();

feedbackRouter.use(requireDatabase, authenticate);
feedbackRouter.post("/", validate(createFeedbackSchema), controller.rateMessage);
