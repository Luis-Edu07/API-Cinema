import * as sessions from "../services/sessionService.js";
import { success } from "./http.js";
export const list = async (req, res) =>
  success(
    res,
    await sessions.listSessions({
      movieId: req.query.movieId,
      roomId: req.query.roomId,
      status: req.query.status,
      date: req.query.date,
    }),
  );
export const get = async (req, res) =>
  success(res, await sessions.getSession(req.params.id));
export const create = async (req, res) =>
  success(res, await sessions.createSession(req.body ?? {}, req.user.id), 201);
export const update = async (req, res) =>
  success(
    res,
    await sessions.updateSession(req.params.id, req.body ?? {}, req.user.id),
  );
export const cancel = async (req, res) =>
  success(res, await sessions.cancelSession(req.params.id, req.user.id));
