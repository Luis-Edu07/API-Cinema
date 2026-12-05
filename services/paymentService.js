import prisma from "../utils/prisma.js";
import { createHash, randomBytes } from "node:crypto";
import { audit, error, conflict, requireId } from "./domainSupport.js";
import { ticketCodeFor } from "./ticketService.js";

export async function payOrder(userId, orderId, method, key) {
  orderId = requireId(orderId, "Pedido");
  if (
    !key ||
    key.length > 100 ||
    typeof method !== "string" ||
    !/^[A-Z_]{2,30}$/.test(method)
  )
    throw error("Envie Idempotency-Key e método válido.");
  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey: key },
  });
  if (existing) {
    if (existing.orderId !== orderId)
      throw conflict(
        "Idempotency-Key já usada em outro pedido.",
        "IDEMPOTENCY_CONFLICT",
      );
    const issued =
      existing.status === "APROVADO"
        ? await prisma.ticket.findMany({
            where: { orderId },
            select: { id: true },
          })
        : [];
    return {
      payment: existing,
      replayed: true,
      tickets: issued.map((ticket) => ({
        id: ticket.id,
        code: ticketCodeFor(ticket.id),
      })),
    };
  }
  return prisma.$transaction(
    async (tx) => {
      const order = await tx.cinemaOrder.findUnique({
        where: { id: orderId },
        include: { reservation: { include: { sessionSeats: true } } },
      });
      if (!order || order.userId !== userId)
        throw Object.assign(new Error("Pedido não encontrado."), {
          status: 404,
        });
      if (
        order.status !== "PENDENTE" ||
        order.reservation.status !== "ATIVA" ||
        order.reservation.expiresAt <= new Date()
      )
        throw conflict(
          "Pedido ou reserva não está mais válido.",
          "ORDER_UNAVAILABLE",
        );
      const reservation = order.reservation;
      const locked =
        await tx.$queryRaw`SELECT id FROM session_seats WHERE reservation_id = ${reservation.id} ORDER BY id FOR UPDATE`;
      if (
        locked.length !== reservation.sessionSeats.length ||
        reservation.sessionSeats.some((seat) => seat.status !== "RESERVADO")
      )
        throw conflict("Assentos reservados indisponíveis.");
      const approved = process.env.PAYMENT_SIMULATOR_RESULT !== "DECLINED";
      const attemptNumber =
        (await tx.payment.count({ where: { orderId } })) + 1;
      const payment = await tx.payment.create({
        data: {
          orderId,
          amount: order.totalAmount,
          method,
          idempotencyKey: key,
          attemptNumber,
          status: approved ? "APROVADO" : "RECUSADO",
          transactionId: randomBytes(18).toString("hex"),
        },
      });
      if (!approved) {
        await tx.notificationOutbox.create({
          data: { userId, eventType: "PAYMENT_DECLINED", payload: { orderId } },
        });
        return { payment, replayed: false, tickets: [] };
      }
      await tx.cinemaOrder.update({
        where: { id: orderId },
        data: { status: "PAGO" },
      });
      await tx.reservation.update({
        where: { id: reservation.id },
        data: { status: "CONFIRMADA" },
      });
      await tx.sessionSeat.updateMany({
        where: { reservationId: reservation.id, status: "RESERVADO" },
        data: { status: "VENDIDO", heldUntil: null },
      });
      const tickets = [];
      for (const seat of reservation.sessionSeats) {
        const [{ id }] =
          await tx.$queryRaw`SELECT nextval(pg_get_serial_sequence('tickets', 'id'))::INTEGER AS id`;
        const code = ticketCodeFor(id);
        const ticket = await tx.ticket.create({
          data: {
            id,
            orderId,
            sessionSeatId: seat.id,
            codeHash: createHash("sha256").update(code).digest("hex"),
            pricePaid: seat.price,
          },
          select: { id: true },
        });
        tickets.push({ id: ticket.id, code });
      }
      await tx.notificationOutbox.createMany({
        data: [
          { userId, eventType: "PAYMENT_APPROVED", payload: { orderId } },
          { userId, eventType: "TICKET_ISSUED", payload: { orderId } },
        ],
      });
      await audit(tx, userId, "PAYMENT_APPROVED", "Order", orderId);
      return { payment, replayed: false, tickets };
    },
    { isolationLevel: "Serializable", timeout: 15000 },
  );
}
export async function listPayments(orderId) {
  return prisma.payment.findMany({
    where: { orderId: requireId(orderId, "Pedido") },
    orderBy: { attemptNumber: "asc" },
    take: 100,
  });
}
