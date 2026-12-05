import * as orders from "../services/orderService.js";
import { notFound, success } from "./http.js";

const owned = (order, user) => {
  if (user.role !== "ADMIN" && order.userId !== user.id)
    throw notFound("Pedido não encontrado.");
  return order;
};
export const create = async (req, res) =>
  success(
    res,
    await orders.makeOrder(req.user.id, req.body?.reservationId),
    201,
  );
export const list = async (req, res) =>
  success(res, await orders.listOrders(req.user));
export const get = async (req, res) =>
  success(res, owned(await orders.getOrder(req.params.id), req.user));
