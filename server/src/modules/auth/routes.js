import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireDatabase } from "../../middleware/requireDatabase.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./controller.js";
import { loginSchema, signupSchema } from "./validation.js";

export const authRouter = Router();

authRouter.use(requireDatabase);
authRouter.post("/signup", validate(signupSchema), controller.signup);
authRouter.post("/login", validate(loginSchema), controller.login);
authRouter.post("/refresh", controller.refresh);
authRouter.post("/logout", controller.logout);
authRouter.get("/me", authenticate, controller.currentUser);
