import express from "express";
import * as controller from "../controllers/userController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.patch("/me", ...roles("CLIENTE", "FUNCIONARIO", "ADMIN"), asyncRoute(controller.updateSelf));
router.get("/", ...roles("ADMIN"), asyncRoute(controller.list));
router.post("/", ...roles("ADMIN"), asyncRoute(controller.create));
router.get("/:id", ...roles("ADMIN"), asyncRoute(controller.get));
router.patch("/:id", ...roles("ADMIN"), asyncRoute(controller.update));
router.delete("/:id", ...roles("ADMIN"), asyncRoute(controller.deactivate));

export default router;
