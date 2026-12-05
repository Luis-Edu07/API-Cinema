import express from "express";
import cors from "cors";

import indexRouter from "./routes/index.js";
import { setupRoutes } from "./routes/setup.js";

const app = express();
const allowedOrigins = (
  process.env.CORS_ORIGINS ?? "http://localhost:3000,http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(cors({ origin: allowedOrigins, credentials: false }));
app.use(express.json({ limit: "1mb" }));

app.use("/", indexRouter);
setupRoutes(app);

app.use((req, _res, next) => {
  next(
    Object.assign(new Error("Rota não encontrada."), {
      status: 404,
      code: "NOT_FOUND",
    }),
  );
});

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);

  const prismaStatus = {
    P2002: 409,
    P2025: 404,
    P2003: 409,
  }[error.code];
  const status = prismaStatus ?? error.status ?? 500;
  const clientError = status >= 400 && status < 500;

  if (!clientError) console.error(error);
  return res.status(status).json({
    success: false,
    error: {
      code: error.code ?? (clientError ? "REQUEST_ERROR" : "INTERNAL_ERROR"),
      message: clientError ? error.message : "Erro interno do servidor.",
    },
  });
});

export default app;
