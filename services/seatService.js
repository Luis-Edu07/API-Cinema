import prisma from "../utils/prisma.js";
import { audit, error, money, requireId } from "./domainSupport.js";

const seatTypes = ["PADRAO", "PREFERENCIAL", "ESPECIAL", "ACESSIVEL"];

export async function createForRoom(roomId, items, actorId) {
  roomId = requireId(roomId, "Sala");
  if (!Array.isArray(items) || !items.length)
    throw error("Envie uma lista de assentos.");
  if (
    items.some(
      (seat) =>
        typeof seat.rowLabel !== "string" ||
        !seat.rowLabel.trim() ||
        seat.rowLabel.length > 5 ||
        !Number.isInteger(Number(seat.seatNumber)) ||
        Number(seat.seatNumber) < 1 ||
        !seatTypes.includes(seat.seatType ?? "PADRAO"),
    )
  )
    throw error("Um ou mais assentos têm dados inválidos.");
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUniqueOrThrow({ where: { id: roomId } });
    const activeCount = await tx.seat.count({
      where: { roomId, active: true },
    });
    if (activeCount + items.length > room.capacity)
      throw error("A quantidade de assentos excede a capacidade da sala.");
    const result = await tx.seat.createMany({
      data: items.map((seat) => ({
        roomId,
        rowLabel: seat.rowLabel.trim().toUpperCase(),
        seatNumber: Number(seat.seatNumber),
        seatType: seat.seatType ?? "PADRAO",
      })),
    });
    const newSeats = await tx.seat.findMany({
      where: {
        roomId,
        OR: items.map((seat) => ({
          rowLabel: seat.rowLabel.trim().toUpperCase(),
          seatNumber: Number(seat.seatNumber),
        })),
      },
    });
    const futureSessions = await tx.cinemaSession.findMany({
      where: { roomId, status: "AGENDADA", startAt: { gt: new Date() } },
      select: { id: true, basePrice: true },
    });
    for (const session of futureSessions)
      await tx.sessionSeat.createMany({
        data: newSeats.map((seat) => ({
          sessionId: session.id,
          seatId: seat.id,
          price: money(session.basePrice),
        })),
      });
    await audit(tx, actorId, "SEATS_CREATED", "Room", roomId, {
      count: result.count,
    });
    return tx.seat.findMany({
      where: { roomId },
      orderBy: [{ rowLabel: "asc" }, { seatNumber: "asc" }],
    });
  });
}

export async function update(id, payload, actorId) {
  const seatId = requireId(id, "Assento");
  if (payload.seatType !== undefined && !seatTypes.includes(payload.seatType))
    throw error("Tipo de assento inválido.");
  if (payload.active !== undefined && typeof payload.active !== "boolean")
    throw error("active deve ser booleano.");
  if (payload.seatType === undefined && payload.active === undefined)
    throw error("Informe o tipo ou a situação do assento.");
  return prisma.$transaction(async (tx) => {
    const seat = await tx.seat.update({
      where: { id: seatId },
      data: {
        ...(payload.seatType ? { seatType: payload.seatType } : {}),
        ...(payload.active !== undefined ? { active: payload.active } : {}),
      },
    });
    if (payload.active !== undefined)
      await tx.sessionSeat.updateMany({
        where: {
          seatId,
          status: payload.active ? "BLOQUEADO" : "DISPONIVEL",
          session: { startAt: { gt: new Date() }, status: "AGENDADA" },
        },
        data: { status: payload.active ? "DISPONIVEL" : "BLOQUEADO" },
      });
    await audit(
      tx,
      actorId,
      payload.active === false ? "SEAT_BLOCKED" : "SEAT_UPDATED",
      "Seat",
      seatId,
    );
    return seat;
  });
}

export async function availability(sessionId) {
  sessionId = requireId(sessionId, "Sessão");
  const seats = await prisma.sessionSeat.findMany({
    where: { sessionId },
    include: { seat: true, reservation: { select: { expiresAt: true } } },
    orderBy: [{ seat: { rowLabel: "asc" } }, { seat: { seatNumber: "asc" } }],
  });
  return seats.map((seat) => ({
    id: seat.seatId,
    row: seat.seat.rowLabel,
    number: seat.seat.seatNumber,
    type: seat.seat.seatType,
    price: seat.price.toString(),
    status:
      seat.status === "RESERVADO" && seat.reservation?.expiresAt <= new Date()
        ? "DISPONIVEL"
        : seat.status,
  }));
}
