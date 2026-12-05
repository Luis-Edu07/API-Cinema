import prisma from "../utils/prisma.js";
import { audit, error, conflict, requireId } from "./domainSupport.js";

export async function listRooms() {
  return prisma.room.findMany({
    where: { active: true },
    include: { _count: { select: { seats: true } } },
    orderBy: { name: "asc" },
    take: 100,
  });
}
export async function getRoom(id) {
  return prisma.room.findUniqueOrThrow({
    where: { id: requireId(id, "Sala") },
    include: {
      seats: {
        where: { active: true },
        orderBy: [{ rowLabel: "asc" }, { seatNumber: "asc" }],
      },
    },
  });
}
export async function createRoom(payload, actorId) {
  const capacity = Number(payload?.capacity),
    buffer = Number(payload?.cleaningBufferMinutes ?? 20);
  if (
    typeof payload?.name !== "string" ||
    !payload.name.trim() ||
    payload.name.length > 80 ||
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    !Number.isInteger(buffer) ||
    buffer < 0
  )
    throw error("Sala, capacidade ou intervalo de limpeza inválido.");
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.create({
      data: {
        name: payload.name.trim(),
        capacity,
        cleaningBufferMinutes: buffer,
      },
    });
    await audit(tx, actorId, "ROOM_CREATED", "Room", room.id);
    return room;
  });
}
export async function updateRoom(id, payload, actorId) {
  const roomId = requireId(id, "Sala");
  const data = {};
  if (payload.name !== undefined) {
    if (
      typeof payload.name !== "string" ||
      !payload.name.trim() ||
      payload.name.length > 80
    )
      throw error("Nome da sala inválido.");
    data.name = payload.name.trim();
  }
  if (payload.capacity !== undefined) {
    const capacity = Number(payload.capacity);
    if (!Number.isInteger(capacity) || capacity < 1)
      throw error("Capacidade inválida.");
    data.capacity = capacity;
  }
  if (payload.cleaningBufferMinutes !== undefined) {
    const buffer = Number(payload.cleaningBufferMinutes);
    if (!Number.isInteger(buffer) || buffer < 0)
      throw error("Intervalo de limpeza inválido.");
    data.cleaningBufferMinutes = buffer;
  }
  if (!Object.keys(data).length)
    throw error("Informe dados da sala para atualizar.");
  if (data.capacity !== undefined) {
    const currentSeats = await prisma.seat.count({
      where: { roomId, active: true },
    });
    if (data.capacity < currentSeats)
      throw conflict(
        "A capacidade não pode ser inferior à quantidade de assentos ativos.",
      );
  }
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.update({ where: { id: roomId }, data });
    await audit(tx, actorId, "ROOM_UPDATED", "Room", roomId);
    return room;
  });
}
export async function deactivateRoom(id, actorId) {
  const roomId = requireId(id, "Sala");
  const upcoming = await prisma.cinemaSession.count({
    where: {
      roomId,
      status: "AGENDADA",
      startAt: { gt: new Date() },
    },
  });
  if (upcoming)
    throw conflict("Cancele as sessões futuras antes de desativar a sala.");
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.update({
      where: { id: roomId },
      data: { active: false },
    });
    await audit(tx, actorId, "ROOM_DEACTIVATED", "Room", roomId);
    return room;
  });
}
