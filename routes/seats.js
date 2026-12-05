import express from "express";
import * as controller from "../controllers/seatController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.patch("/seats/:id", ...roles("ADMIN"), asyncRoute(controller.update));
router.get("/sessions/:id/availability", asyncRoute(controller.availability));

export default router;
