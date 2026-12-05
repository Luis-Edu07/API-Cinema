import express from "express";
import * as controller from "../controllers/orderController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.post("/", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.create));
router.get("/", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.list));
router.get("/:id", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.get));

export default router;
