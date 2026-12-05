import * as reservations from "../services/reservationService.js";
import { notFound, success } from "./http.js";

const owned = (reservation, user) => {
  if (user.role !== "ADMIN" && reservation.userId !== user.id)
    throw notFound("Reserva não encontrada.");
  return reservation;
};
export const create = async (req, res) =>
  success(
    res,
    await reservations.createReservation(req.user.id, req.body),
    201,
  );
export const list = async (req, res) =>
  success(res, await reservations.listReservations(req.user, req.query));
export const get = async (req, res) =>
  success(
    res,
    owned(await reservations.getReservation(req.params.id), req.user),
  );
export const cancel = async (req, res) => {
  const row = owned(await reservations.getReservation(req.params.id), req.user);
  return success(res, await reservations.cancelReservation(row.userId, row.id));
};
