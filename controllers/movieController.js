import * as movies from "../services/movieService.js";
import { success } from "./http.js";

export const list = async (req, res) =>
  success(
    res,
    await movies.list({
      title: req.query.title,
      ageRating: req.query.ageRating,
      genreId: req.query.genreId,
    }),
  );
export const get = async (req, res) =>
  success(res, await movies.get(req.params.id));
export const create = async (req, res) =>
  success(res, await movies.create(req.body ?? {}, req.user.id), 201);
export const update = async (req, res) =>
  success(res, await movies.update(req.params.id, req.body ?? {}, req.user.id));
export const deactivate = async (req, res) => {
  await movies.deactivate(req.params.id, req.user.id);
  return res.status(204).end();
};
