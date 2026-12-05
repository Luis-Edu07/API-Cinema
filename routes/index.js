import express from "express";

const router = express.Router();

router.get("/", (_req, res) =>
  res.json({ success: true, data: { name: "CineTicket API", status: "online" } }),
);

export default router;
