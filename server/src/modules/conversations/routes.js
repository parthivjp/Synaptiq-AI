import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authenticatedUserLimiter } from "../../middleware/rateLimiters.js";
import { requireDatabase } from "../../middleware/requireDatabase.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./controller.js";
import {
  conversationIdSchema,
  createConversationSchema,
  createMessageSchema,
  listConversationsSchema,
  listMessagesSchema,
  updateConversationSchema,
} from "./validation.js";

export const conversationsRouter = Router();

conversationsRouter.use(requireDatabase, authenticate, authenticatedUserLimiter);
conversationsRouter.get("/", validate(listConversationsSchema), controller.list);
conversationsRouter.post("/", validate(createConversationSchema), controller.create);
conversationsRouter.get("/:id", validate(conversationIdSchema), controller.get);
conversationsRouter.patch("/:id", validate(updateConversationSchema), controller.update);
conversationsRouter.delete("/:id", validate(conversationIdSchema), controller.remove);
conversationsRouter.get("/:id/messages", validate(listMessagesSchema), controller.listMessages);
conversationsRouter.post("/:id/messages", validate(createMessageSchema), controller.createMessage);
