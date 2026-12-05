import * as users from "../services/userService.js";
import { success } from "./http.js";

export const list = async (req, res) =>
  success(res, await users.list({ role: req.query.role }));
export const get = async (req, res) =>
  success(res, await users.get(req.params.id));
export const create = async (req, res) =>
  success(res, await users.create(req.body ?? {}, req.user.id), 201);
export const update = async (req, res) =>
  success(res, await users.update(req.params.id, req.body ?? {}, req.user.id));
export const deactivate = async (req, res) => {
  await users.deactivate(req.params.id, req.user.id);
  return res.status(204).end();
};
export const updateSelf = async (req, res) =>
  success(res, await users.updateSelf(req.user.id, req.body?.name));
