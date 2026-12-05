import * as rooms from "../services/roomService.js";
import { success } from "./http.js";

export const list = async (_req, res) => success(res, await rooms.listRooms());
export const get = async (req, res) =>
  success(res, await rooms.getRoom(req.params.id));
export const create = async (req, res) =>
  success(res, await rooms.createRoom(req.body ?? {}, req.user.id), 201);
export const update = async (req, res) =>
  success(
    res,
    await rooms.updateRoom(req.params.id, req.body ?? {}, req.user.id),
  );
export const deactivate = async (req, res) => {
  await rooms.deactivateRoom(req.params.id, req.user.id);
  return res.status(204).end();
};
