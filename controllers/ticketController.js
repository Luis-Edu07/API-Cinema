import * as tickets from "../services/ticketService.js";
import { notFound, success } from "./http.js";
const checkOwner = (ticket, user) => {
  if (user.role === "CLIENTE" && ticket.order.userId !== user.id)
    throw notFound("Ingresso não encontrado.");
  return ticket;
};
export const list = async (req, res) =>
  success(
    res,
    await tickets.listTickets(req.user, {
      userId: req.query.userId,
    }),
  );
export const get = async (req, res) => {
  const ticket = checkOwner(await tickets.getTicket(req.params.id), req.user);
  const { userId: _ownerId, ...order } = ticket.order;
  return success(res, { ...ticket, order });
};
export const validate = async (req, res) =>
  success(res, await tickets.validateTicket(req.user.id, req.body?.code));
