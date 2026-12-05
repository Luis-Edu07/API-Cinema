import express from "express";
import * as controller from "../controllers/reportController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.get("/sales", ...roles("ADMIN"), asyncRoute(controller.sales));
router.get("/occupancy", ...roles("ADMIN"), asyncRoute(controller.occupancy));
router.get("/sessions", ...roles("ADMIN"), asyncRoute(controller.sessions));

export default router;
