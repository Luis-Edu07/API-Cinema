import prisma from "../utils/prisma.js";
import { success } from "./http.js";

export const sales = async (_req, res) =>
  success(
    res,
    await prisma.cinemaOrder.aggregate({
      where: { status: "PAGO" },
      _count: { id: true },
      _sum: { totalAmount: true },
    }),
  );

export const occupancy = async (_req, res) =>
  success(
    res,
    await prisma.cinemaSession.findMany({
      include: {
        movie: true,
        room: true,
        _count: { select: { sessionSeats: true } },
        sessionSeats: { where: { status: "VENDIDO" }, select: { id: true } },
      },
      orderBy: { startAt: "desc" },
      take: 100,
    }),
  );

export const sessions = async (_req, res) =>
  success(
    res,
    await prisma.cinemaSession.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
  );
