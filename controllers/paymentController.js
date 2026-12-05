import * as payments from "../services/paymentService.js";
import * as orders from "../services/orderService.js";
import { notFound, success } from "./http.js";

export const create = async (req, res) =>
  success(
    res,
    await payments.payOrder(
      req.user.id,
      req.params.id,
      req.body?.method,
      req.get("Idempotency-Key"),
    ),
    201,
  );
export const list = async (req, res) => {
  const order = await orders.getOrder(req.params.id);
  if (req.user.role !== "ADMIN" && order.userId !== req.user.id)
    throw notFound("Pedido não encontrado.");
  return success(res, await payments.listPayments(order.id));
};
