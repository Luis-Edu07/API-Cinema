import express from "express";
import * as controller from "../controllers/sessionController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.get("/", asyncRoute(controller.list));
router.post("/", ...roles("ADMIN"), asyncRoute(controller.create));
router.get("/:id", asyncRoute(controller.get));
router.patch("/:id", ...roles("ADMIN"), asyncRoute(controller.update));
router.post("/:id/cancel", ...roles("ADMIN"), asyncRoute(controller.cancel));

export default router;
