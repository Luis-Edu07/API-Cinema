import prisma from "../utils/prisma.js";
import { Prisma } from "@prisma/client";
import { conflict, requireId } from "./domainSupport.js";

export async function makeOrder(userId, reservationId) {
  if (!reservationId)
    throw Object.assign(new Error("reservationId é obrigatório."), {
      status: 400,
    });
  reservationId = requireId(reservationId, "Reserva");
  return prisma.$transaction(
    async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
        include: { sessionSeats: true, order: true },
      });
      if (
        !reservation ||
        reservation.userId !== userId ||
        reservation.status !== "ATIVA" ||
        reservation.expiresAt <= new Date()
      )
        throw conflict(
          "Reserva inexistente, expirada ou não pertence ao usuário.",
          "RESERVATION_UNAVAILABLE",
        );
      if (reservation.order) return reservation.order;
      const totalAmount = reservation.sessionSeats
        .reduce((sum, seat) => sum.plus(seat.price), new Prisma.Decimal(0))
        .toFixed(2);
      if (
        !reservation.sessionSeats.length ||
        reservation.sessionSeats.some((seat) => seat.status !== "RESERVADO")
      )
        throw conflict("A reserva perdeu seus assentos.");
      return tx.cinemaOrder.create({
        data: { userId, reservationId, totalAmount },
      });
    },
    { isolationLevel: "Serializable" },
  );
}
export async function listOrders(user) {
  return prisma.cinemaOrder.findMany({
    where: user.role === "ADMIN" ? {} : { userId: user.id },
    take: 100,
    include: {
      reservation: true,
      payments: true,
      tickets: { select: { id: true, status: true, issuedAt: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}
export async function getOrder(id) {
  return prisma.cinemaOrder.findUniqueOrThrow({
    where: { id: requireId(id, "Pedido") },
    include: {
      reservation: true,
      payments: true,
      tickets: { select: { id: true, status: true, issuedAt: true } },
    },
  });
}
