import authRouter from "./auth.js";
import devicesRouter from "./devices.js";
import genresRouter from "./genres.js";
import moviesRouter from "./movies.js";
import ordersRouter from "./orders.js";
import paymentsRouter from "./payments.js";
import reportsRouter from "./reports.js";
import reservationsRouter from "./reservations.js";
import roomsRouter from "./rooms.js";
import seatsRouter from "./seats.js";
import sessionsRouter from "./sessions.js";
import ticketsRouter from "./tickets.js";
import usersRouter from "./users.js";

export function setupRoutes(app) {
  app.use("/auth", authRouter);
  app.use("/users", usersRouter);
  app.use("/movies", moviesRouter);
  app.use("/genres", genresRouter);
  app.use("/rooms", roomsRouter);
  app.use("/", seatsRouter);
  app.use("/sessions", sessionsRouter);
  app.use("/reservations", reservationsRouter);
  app.use("/orders", ordersRouter);
  app.use("/", paymentsRouter);
  app.use("/tickets", ticketsRouter);
  app.use("/devices", devicesRouter);
  app.use("/reports", reportsRouter);
}
