import express from "express";
import * as controller from "../controllers/authController.js";
import { asyncRoute } from "../controllers/http.js";
import { authenticate } from "../middleware/auth.js";

const router = express.Router();
router.post("/register", asyncRoute(controller.register));
router.post("/login", asyncRoute(controller.login));
router.post("/refresh", asyncRoute(controller.refresh));
router.post("/logout", authenticate, asyncRoute(controller.logout));
router.get("/me", authenticate, asyncRoute(controller.me));

export default router;
