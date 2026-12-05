import * as seats from "../services/seatService.js";
import { success } from "./http.js";

export const availability = async (req, res) =>
  success(res, await seats.availability(req.params.id));
export const createForRoom = async (req, res) =>
  success(
    res,
    await seats.createForRoom(req.params.id, req.body?.seats, req.user.id),
    201,
  );
export const update = async (req, res) =>
  success(res, await seats.update(req.params.id, req.body ?? {}, req.user.id));
