import express from "express";
import * as controller from "../controllers/deviceController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.post("/", ...roles("CLIENTE"), asyncRoute(controller.register));
router.delete("/:id", ...roles("CLIENTE"), asyncRoute(controller.remove));

export default router;
