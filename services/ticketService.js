import prisma from "../utils/prisma.js";
import { createHash, createHmac } from "node:crypto";
import {
  audit,
  error,
  conflict,
  requireId,
} from "./domainSupport.js";

export const ticketCodeFor = (id) =>
  createHmac(
    "sha256",
    process.env.TICKET_CODE_SECRET ?? process.env.tokenSecret,
  )
    .update(String(id))
    .digest("base64url")
    .slice(0, 16);
export async function listTickets(user, filters = {}) {
  const userId =
    user.role === "ADMIN" && filters.userId
      ? requireId(filters.userId, "Usuário")
      : user.id;
  return prisma.ticket.findMany({
    where: { order: { userId } },
    take: 100,
    select: {
      id: true,
      orderId: true,
      sessionSeatId: true,
      status: true,
      pricePaid: true,
      issuedAt: true,
      validatedAt: true,
      validatedBy: true,
      sessionSeat: {
        include: {
          seat: true,
          session: { include: { movie: true, room: true } },
        },
      },
    },
    orderBy: { issuedAt: "desc" },
  });
}
export async function getTicket(id) {
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: requireId(id, "Ingresso") },
    include: {
      order: { select: { id: true, userId: true } },
      sessionSeat: {
        include: {
          seat: true,
          session: { include: { movie: true, room: true } },
        },
      },
    },
  });
  const { codeHash, legacyId, ...publicTicket } = ticket;
  return publicTicket;
}
export async function ticketQrCode(id) {
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: requireId(id, "Ingresso") },
    select: { id: true, legacyId: true },
  });
  return ticketCodeFor(ticket.legacyId ?? ticket.id);
}

export async function validateTicket(actor, code) {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{16}$/.test(code))
    throw error("Código do ingresso inválido.");
  const codeHash = createHash("sha256").update(code).digest("hex");
  return prisma.$transaction(async (tx) => {
    const result = await tx.ticket.updateMany({
      where: { codeHash, status: "VALIDO" },
      data: { status: "UTILIZADO", validatedAt: new Date(), validatedBy: actor },
    });
    if (!result.count)
      throw conflict(
        "Ingresso inválido, cancelado ou já utilizado.",
        "TICKET_UNAVAILABLE",
      );
    const ticket = await tx.ticket.findUnique({
      where: { codeHash },
      select: { id: true, status: true, validatedAt: true },
    });
    await audit(tx, actor, "TICKET_VALIDATED", "Ticket", ticket.id);
    return ticket;
  });
}
