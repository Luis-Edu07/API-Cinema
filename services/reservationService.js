import prisma from "../utils/prisma.js";
import { Prisma } from "@prisma/client";
import {
  audit,
  conflict,
  error,
  requireId,
} from "./domainSupport.js";

export async function createReservation(userId, { sessionId, seatIds }) {
  if (
    !sessionId ||
    !Array.isArray(seatIds) ||
    !seatIds.length ||
    seatIds.length > 10
  )
    throw error("Informe sessionId e de 1 a 10 seatIds únicos.");
  sessionId = requireId(sessionId, "Sessão");
  const ids = seatIds.map((id) => requireId(id, "Assento"));
  if (new Set(ids).size !== ids.length)
    throw error("Informe sessionId e de 1 a 10 seatIds únicos.");
  return prisma.$transaction(
    async (tx) => {
      const session = await tx.cinemaSession.findUnique({
        where: { id: sessionId },
        include: { room: true, movie: true },
      });
      if (
        !session ||
        session.status !== "AGENDADA" ||
        session.startAt <= new Date() ||
        session.validUntil <= new Date() ||
        !session.room.active ||
        !session.movie.active
      )
        throw conflict("Sessão indisponível.", "SESSION_UNAVAILABLE");
      ids.sort((a, b) => a - b);
      const locked =
        await tx.$queryRaw`SELECT id FROM session_seats WHERE session_id = ${sessionId} AND seat_id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      if (locked.length !== ids.length)
        throw conflict(
          "Um ou mais assentos não pertencem à sessão.",
          "SEAT_UNAVAILABLE",
        );
      await tx.sessionSeat.updateMany({
        where: { sessionId, status: "RESERVADO", heldUntil: { lte: new Date() } },
        data: { status: "DISPONIVEL", reservationId: null, heldUntil: null },
      });
      const seats = await tx.sessionSeat.findMany({
        where: { sessionId, seatId: { in: ids } },
        include: { seat: true },
      });
      if (
        seats.some((seat) => !seat.seat.active || seat.status !== "DISPONIVEL")
      )
        throw conflict(
          "Um ou mais assentos não estão disponíveis.",
          "SEAT_UNAVAILABLE",
        );
      const createdAt = new Date();
      const expiresAt = new Date(createdAt.getTime() + 10 * 60 * 1000);
      const reservation = await tx.reservation.create({
        data: { userId, expiresAt, updatedAt: createdAt },
      });
      await tx.sessionSeat.updateMany({
        where: {
          id: { in: seats.map((seat) => seat.id) },
          status: "DISPONIVEL",
        },
        data: {
          status: "RESERVADO",
          reservationId: reservation.id,
          heldUntil: expiresAt,
        },
      });
      await audit(
        tx,
        userId,
        "RESERVATION_CREATED",
        "Reservation",
        reservation.id,
        { seatCount: ids.length },
      );
      await tx.notificationOutbox.create({
        data: {
          userId,
          eventType: "RESERVATION_CREATED",
          payload: {
            reservationId: reservation.id,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
      return {
        ...reservation,
        seats: seats.map((seat) => ({
          seatId: seat.seatId,
          row: seat.seat.rowLabel,
          number: seat.seat.seatNumber,
          price: seat.price.toString(),
        })),
      };
    },
    { isolationLevel: "Serializable", timeout: 10000 },
  );
}

export async function expireReservations() {
  return prisma.$transaction(async (tx) => {
    const expired =
      await tx.$queryRaw`SELECT id FROM reservations WHERE status = 'ACTIVE' AND expires_at <= NOW() ORDER BY expires_at LIMIT 200 FOR UPDATE SKIP LOCKED`;
    for (const { id } of expired) {
      await tx.sessionSeat.updateMany({
        where: { reservationId: id, status: "RESERVADO" },
        data: { status: "DISPONIVEL", reservationId: null, heldUntil: null },
      });
      await tx.reservation.updateMany({
        where: { id, status: "ATIVA" },
        data: { status: "EXPIRADA" },
      });
    }
    return expired.length;
  });
}

export async function cancelReservation(userId, id) {
  const reservationId = requireId(id, "Reserva");
  return prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findUnique({
      where: { id: reservationId },
    });
    if (!reservation || reservation.userId !== userId)
      throw Object.assign(new Error("Reserva não encontrada."), {
        status: 404,
      });
    if (reservation.status !== "ATIVA")
      throw conflict("Somente reservas ativas podem ser canceladas.");
    await tx.sessionSeat.updateMany({
      where: { reservationId, status: "RESERVADO" },
      data: { status: "DISPONIVEL", reservationId: null, heldUntil: null },
    });
    return tx.reservation.update({
      where: { id: reservationId },
      data: { status: "CANCELADA" },
    });
  });
}
export async function listReservations(user, filters = {}) {
  const owner =
    user.role === "ADMIN" && filters.userId
      ? requireId(filters.userId, "Usuário")
      : user.id;
  return prisma.reservation.findMany({
    where: { userId: owner },
    take: 100,
    include: {
      sessionSeats: {
        include: {
          seat: true,
          session: { include: { movie: true, room: true } },
        },
      },
      order: true,
    },
    orderBy: { createdAt: "desc" },
  });
}
export async function getReservation(id) {
  return prisma.reservation.findUniqueOrThrow({
    where: { id: requireId(id, "Reserva") },
    include: {
      sessionSeats: {
        include: {
          seat: true,
          session: { include: { movie: true, room: true } },
        },
      },
      order: true,
    },
  });
}
