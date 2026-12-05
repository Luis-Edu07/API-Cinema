import * as auth from "../services/cinemaService.js";
import { success } from "./http.js";

export const register = async (req, res) =>
  success(res, await auth.registerCinemaUser(req.body ?? {}), 201);
export const login = async (req, res) =>
  success(res, await auth.loginCinemaUser(req.body ?? {}));
export const refresh = async (req, res) =>
  success(res, await auth.refreshCinemaSession(req.body?.refreshToken));
export const logout = async (req, res) => {
  await auth.revokeRefreshToken(req.user.id, req.body?.refreshToken);
  return res.status(204).end();
};
export const me = async (req, res) => success(res, req.user);
