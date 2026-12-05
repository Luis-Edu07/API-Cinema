import express from "express";
import * as controller from "../controllers/reservationController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.post("/", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.create));
router.get("/", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.list));
router.get("/:id", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.get));
router.delete("/:id", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.cancel));

export default router;
