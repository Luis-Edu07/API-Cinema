import prisma from "../utils/prisma.js";
import { audit, error, requireId } from "./domainSupport.js";

const publicFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
};
const validRoles = ["CLIENTE", "FUNCIONARIO", "ADMIN"];
const validEmail = (value) =>
  typeof value === "string" && /^\S+@\S+\.\S+$/.test(value);

export async function list({ role } = {}) {
  if (role && !validRoles.includes(role)) throw error("Perfil inválido.");
  return prisma.usuario.findMany({
    take: 100,
    where: role ? { role } : {},
    select: publicFields,
    orderBy: { name: "asc" },
  });
}
export async function get(id) {
  return prisma.usuario.findUniqueOrThrow({
    where: { id: requireId(id) },
    select: { ...publicFields, firebaseUid: true },
  });
}
export async function create({ name, email, firebaseUid, role }, actorId) {
  if (
    !name ||
    name.trim().length < 2 ||
    !validEmail(email) ||
    typeof firebaseUid !== "string" ||
    !firebaseUid.trim()
  )
    throw error("Nome, e-mail e UID do Firebase são obrigatórios.");
  if (role !== undefined && !validRoles.includes(role))
    throw error("Perfil inválido.");
  return prisma.$transaction(async (tx) => {
    const user = await tx.usuario.create({
      data: {
        name: name.trim(),
        email: email.toLowerCase(),
        firebaseUid: firebaseUid.trim(),
        role: role ?? "CLIENTE",
      },
      select: { ...publicFields, firebaseUid: true },
    });
    await audit(tx, actorId, "USER_CREATED", "User", user.id, {
      role: user.role,
    });
    return user;
  });
}
export async function update(id, payload, actorId) {
  const userId = requireId(id);
  const data = {};
  if (payload.name !== undefined) {
    if (typeof payload.name !== "string" || payload.name.trim().length < 2)
      throw error("Nome inválido.");
    data.name = payload.name.trim();
  }
  if (payload.role !== undefined) {
    if (!validRoles.includes(payload.role)) throw error("Perfil inválido.");
    data.role = payload.role;
  }
  if (payload.active !== undefined) {
    if (typeof payload.active !== "boolean")
      throw error("active deve ser booleano.");
    data.active = payload.active;
  }
  if (!Object.keys(data).length) throw error("Informe um campo para atualizar.");
  return prisma.$transaction(async (tx) => {
    const user = await tx.usuario.update({
      where: { id: userId },
      data,
      select: publicFields,
    });
    if (data.active === false)
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    await audit(tx, actorId, "USER_UPDATED", "User", userId);
    return user;
  });
}
export async function deactivate(id, actorId) {
  const userId = requireId(id);
  return prisma.$transaction(async (tx) => {
    const user = await tx.usuario.update({
      where: { id: userId },
      data: { active: false },
      select: publicFields,
    });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(tx, actorId, "USER_DEACTIVATED", "User", userId);
    return user;
  });
}
export async function updateSelf(id, name) {
  const userId = requireId(id);
  if (typeof name !== "string" || name.trim().length < 2)
    throw error("Nome inválido.");
  return prisma.usuario.update({
    where: { id: userId },
    data: { name: name.trim() },
    select: publicFields,
  });
}
