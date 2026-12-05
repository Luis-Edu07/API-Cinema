import * as genres from "../services/genreService.js";
import { success } from "./http.js";

export const list = async (_req, res) => success(res, await genres.list());
export const get = async (req, res) =>
  success(res, await genres.get(req.params.id));
export const create = async (req, res) =>
  success(res, await genres.create(req.body ?? {}), 201);
export const update = async (req, res) =>
  success(res, await genres.update(req.params.id, req.body ?? {}));
export const remove = async (req, res) => {
  await genres.remove(req.params.id);
  return res.status(204).end();
};
