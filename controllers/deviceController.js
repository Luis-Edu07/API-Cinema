import * as devices from "../services/deviceService.js";
import { notFound, success } from "./http.js";

export const register = async (req, res) =>
  success(res, await devices.registerDevice(req.user.id, req.body), 201);
export const remove = async (req, res) => {
  if (!(await devices.deactivateDevice(req.user.id, req.params.id)))
    throw notFound("Dispositivo não encontrado.");
  return res.status(204).end();
};
