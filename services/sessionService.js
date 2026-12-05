import prisma from "../utils/prisma.js";
import {
  audit,
  error,
  conflict,
  money,
  requireId,
} from "./domainSupport.js";

export async function listSessions(filters = {}) {
  const where = {
    ...(filters.movieId ? { movieId: requireId(filters.movieId, "Filme") } : {}),
    ...(filters.roomId ? { roomId: requireId(filters.roomId, "Sala") } : {}),
    ...(filters.status ? { status: filters.status } : { status: "AGENDADA" }),
  };
  if (filters.date) {
    const start = new Date(`${filters.date}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime()))
      throw error("Data da sessão inválida.");
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    where.startAt = { gte: start, lt: end };
  }
  return prisma.cinemaSession.findMany({
    where,
    take: 100,
    include: { movie: true, room: true },
    orderBy: { startAt: "asc" },
  });
}
export async function getSession(id) {
  return prisma.cinemaSession.findUniqueOrThrow({
    where: { id: requireId(id, "Sessão") },
    include: { movie: true, room: true },
  });
}
export async function createSession(payload, actorId) {
  const {
    movieId: rawMovieId,
    roomId: rawRoomId,
    startAt,
    validUntil: rawValidUntil,
    basePrice,
  } = payload ?? {};
  if (!rawMovieId || !rawRoomId || !startAt)
    throw error("Filme, sala, início e preço são obrigatórios.");
  const movieId = requireId(rawMovieId, "Filme");
  const roomId = requireId(rawRoomId, "Sala");
  const movie = await prisma.movie.findUniqueOrThrow({
    where: { id: movieId },
  });
  const room = await prisma.room.findUniqueOrThrow({ where: { id: roomId } });
  if (!movie.active || !room.active) throw error("Filme ou sala inativa.");
  const start = new Date(startAt);
  if (!Number.isFinite(start.getTime()) || start <= new Date())
    throw error("Horário da sessão inválido.");
  const validUntil =
    rawValidUntil === undefined ? start : new Date(rawValidUntil);
  if (
    !Number.isFinite(validUntil.getTime()) ||
    validUntil <= new Date() ||
    validUntil > start
  )
    throw error(
      "A validade deve ser futura e não pode ultrapassar o início da sessão.",
    );
  const end = new Date(
    start.getTime() +
      (movie.durationMinutes + room.cleaningBufferMinutes) * 60_000,
  );
  return prisma.$transaction(async (tx) => {
    const session = await tx.cinemaSession.create({
      data: {
        movieId,
        roomId,
        startAt: start,
        endAt: end,
        validUntil,
        basePrice: money(basePrice),
      },
    });
    const seats = await tx.seat.findMany({ where: { roomId, active: true } });
    if (!seats.length) throw error("A sala não possui assentos ativos.");
    await tx.sessionSeat.createMany({
      data: seats.map((seat) => ({
        sessionId: session.id,
        seatId: seat.id,
        price: money(basePrice),
      })),
    });
    await audit(tx, actorId, "SESSION_CREATED", "Session", session.id);
    return session;
  });
}
export async function updateSession(id, payload, actorId) {
  const sessionId = requireId(id, "Sessão");
  const session = await prisma.cinemaSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { movie: true, room: true },
  });
  if (session.startAt <= new Date() || session.status !== "AGENDADA")
    throw error("Somente sessões futuras podem ser editadas.");
  const movie = payload.movieId
    ? await prisma.movie.findUniqueOrThrow({
        where: { id: requireId(payload.movieId, "Filme") },
      })
    : session.movie;
  const room = payload.roomId
    ? await prisma.room.findUniqueOrThrow({
        where: { id: requireId(payload.roomId, "Sala") },
      })
    : session.room;
  if (!movie.active || !room.active) throw error("Filme ou sala inativa.");
  const startAt = payload.startAt ? new Date(payload.startAt) : session.startAt;
  if (!Number.isFinite(startAt.getTime()) || startAt <= new Date())
    throw error("Horário da sessão inválido.");
  const validUntil =
    payload.validUntil === undefined
      ? session.validUntil
      : new Date(payload.validUntil);
  if (
    !Number.isFinite(validUntil.getTime()) ||
    validUntil <= new Date() ||
    validUntil > startAt
  )
    throw error(
      "A validade deve ser futura e não pode ultrapassar o início da sessão.",
    );
  const basePrice =
    payload.basePrice !== undefined
      ? money(payload.basePrice)
      : session.basePrice.toString();
  const roomChanged = room.id !== session.roomId;
  const movieChanged = movie.id !== session.movieId;
  const data = {
    ...(payload.movieId ? { movieId: movie.id } : {}),
    ...(payload.roomId ? { roomId: room.id } : {}),
    ...(payload.startAt ? { startAt } : {}),
    ...(payload.validUntil !== undefined ? { validUntil } : {}),
    ...(payload.startAt || movieChanged || roomChanged
      ? {
          endAt: new Date(
            startAt.getTime() +
              (movie.durationMinutes + room.cleaningBufferMinutes) * 60_000,
          ),
        }
      : {}),
    ...(payload.basePrice !== undefined ? { basePrice } : {}),
  };
  if (!Object.keys(data).length)
    throw error("Informe horário, filme, sala ou preço para atualizar.");
  return prisma.$transaction(async (tx) => {
    if (roomChanged) {
      const occupied = await tx.sessionSeat.count({
        where: { sessionId, status: { in: ["RESERVADO", "VENDIDO"] } },
      });
      if (occupied)
        throw conflict(
          "Não é possível trocar a sala após iniciar reserva ou venda.",
        );
      await tx.sessionSeat.deleteMany({ where: { sessionId } });
      const seats = await tx.seat.findMany({
        where: { roomId: room.id, active: true },
      });
      if (!seats.length) throw error("A nova sala não possui assentos ativos.");
      await tx.sessionSeat.createMany({
        data: seats.map((seat) => ({
          sessionId,
          seatId: seat.id,
          price: basePrice,
        })),
      });
    }
    const updated = await tx.cinemaSession.update({
      where: { id: sessionId },
      data,
    });
    if (payload.basePrice !== undefined && !roomChanged)
      await tx.sessionSeat.updateMany({
        where: { sessionId, status: "DISPONIVEL" },
        data: { price: basePrice },
      });
    await audit(tx, actorId, "SESSION_UPDATED", "Session", sessionId, {
      movieChanged,
      roomChanged,
      priceChanged: payload.basePrice !== undefined,
    });
    return updated;
  });
}
export async function cancelSession(id, actorId) {
  const sessionId = requireId(id, "Sessão");
  return prisma.$transaction(async (tx) => {
    const session = await tx.cinemaSession.update({
      where: { id: sessionId },
      data: { status: "CANCELADA" },
    });
    await tx.sessionSeat.updateMany({
      where: { sessionId, status: "RESERVADO" },
      data: { status: "DISPONIVEL", reservationId: null, heldUntil: null },
    });
    await tx.ticket.updateMany({
      where: { status: "VALIDO", sessionSeat: { sessionId } },
      data: { status: "CANCELADO" },
    });
    const orders = await tx.cinemaOrder.findMany({
      where: {
        status: "PAGO",
        reservation: { sessionSeats: { some: { sessionId } } },
      },
      select: { userId: true, id: true },
    });
    for (const order of orders)
      await tx.notificationOutbox.create({
        data: {
          userId: order.userId,
          eventType: "SESSION_CANCELLED",
          payload: { sessionId, orderId: order.id },
        },
      });
    await audit(tx, actorId, "SESSION_CANCELLED", "Session", sessionId);
    return session;
  });
}
