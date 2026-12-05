import express from "express";
import * as controller from "../controllers/ticketController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.get("/", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.list));
router.post("/validate", ...roles("FUNCIONARIO", "ADMIN"), asyncRoute(controller.validate));
router.get("/:id", ...roles("CLIENTE", "FUNCIONARIO", "ADMIN"), asyncRoute(controller.get));

export default router;
