import prisma from "../utils/prisma.js";
import { error, requireId } from "./domainSupport.js";

export async function registerDevice(userId, { token, platform }) {
  if (typeof token !== "string" || token.length < 20)
    throw error("Token de dispositivo inválido.");
  return prisma.deviceToken.upsert({
    where: { token },
    create: { userId, token, platform },
    update: { userId, platform, active: true, updatedAt: new Date() },
  });
}
export async function deactivateDevice(userId, id) {
  const deviceId = requireId(id, "Dispositivo");
  const result = await prisma.deviceToken.updateMany({
    where: { id: deviceId, userId },
    data: { active: false },
  });
  return result.count > 0;
}
