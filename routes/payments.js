import express from "express";
import * as controller from "../controllers/paymentController.js";
import { asyncRoute, roles } from "./helpers.js";

const router = express.Router();
router.post(
  "/orders/:id/payments",
  ...roles("CLIENTE", "ADMIN"),
  asyncRoute(controller.create),
);
router.get("/orders/:id/payments", ...roles("CLIENTE", "ADMIN"), asyncRoute(controller.list));

export default router;
