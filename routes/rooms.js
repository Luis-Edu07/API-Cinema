import express from "express";
import * as controller from "../controllers/roomController.js";
import * as seats from "../controllers/seatController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.get("/", asyncRoute(controller.list));
router.post("/", ...roles("ADMIN"), asyncRoute(controller.create));
router.get("/:id", asyncRoute(controller.get));
router.patch("/:id", ...roles("ADMIN"), asyncRoute(controller.update));
router.delete("/:id", ...roles("ADMIN"), asyncRoute(controller.deactivate));
router.post("/:id/seats", ...roles("ADMIN"), asyncRoute(seats.createForRoom));

export default router;
