import { randomBytes, createHash } from "node:crypto";
import prisma from "../utils/prisma.js";
import { createToken } from "../utils/index.js";
import { addOnFirebase, authOnFirebase } from "../tools/firebase.js";

export const hashToken = (value) =>
  createHash("sha256").update(value).digest("hex");

const validEmail = (value) =>
  typeof value === "string" &&
  value.length <= 254 &&
  /^\S+@\S+\.\S+$/.test(value);

async function localProfile(firebaseUser, name) {
  const existing = await prisma.usuario.findUnique({
    where: { firebaseUid: firebaseUser.uid },
  });
  if (existing) {
    if (!existing.active)
      throw Object.assign(new Error("Usuário desativado."), { status: 403 });
    if (existing.email.toLowerCase() !== firebaseUser.email.toLowerCase())
      throw Object.assign(
        new Error("O email autenticado no Firebase diverge do perfil local."),
        { status: 403 },
      );
    if (name && name !== existing.name)
      return prisma.usuario.update({
        where: { id: existing.id },
        data: { name },
      });
    return existing;
  }
  const byEmail = await prisma.usuario.findUnique({
    where: { email: firebaseUser.email.toLowerCase() },
  });
  if (byEmail) {
    if (byEmail.firebaseUid && byEmail.firebaseUid !== firebaseUser.uid)
      throw Object.assign(
        new Error("Este email já está associado a outra identidade."),
        { status: 409 },
      );
    return prisma.usuario.update({
      where: { id: byEmail.id },
      data: {
        firebaseUid: firebaseUser.uid,
        ...(name ? { name } : {}),
      },
    });
  }
  return prisma.usuario.create({
    data: {
      name: name?.trim() || firebaseUser.email.split("@")[0],
      email: firebaseUser.email.toLowerCase(),
      firebaseUid: firebaseUser.uid,
    },
  });
}

async function issueSession(user) {
  const access = await createToken({
    sub: String(user.id),
    email: user.email,
    role: user.role,
    firebaseUid: user.firebaseUid,
  });
  const refreshToken = randomBytes(48).toString("base64url");
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 30 * 86400000),
    },
  });
  return {
    token: access.jwt,
    tokenType: "Bearer",
    expiresIn: access.expiresIn,
    refreshToken,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

export async function registerCinemaUser({ name, email, password }) {
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 120 ||
    !validEmail(email) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  ) {
    throw Object.assign(
      new Error(
        "Informe nome, e-mail válido e senha com ao menos 10 caracteres.",
      ),
      { status: 400 },
    );
  }
  const firebaseUser = await addOnFirebase(
    email.trim().toLowerCase(),
    password,
  );
  return issueSession(await localProfile(firebaseUser, name.trim()));
}

export async function loginCinemaUser({ email, password }) {
  if (
    !validEmail(email) ||
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 128
  ) {
    throw Object.assign(new Error("Informe email e senha válidos."), {
      status: 400,
    });
  }
  const identity = await authOnFirebase(email.trim().toLowerCase(), password);
  return issueSession(await localProfile(identity));
}

export async function refreshCinemaSession(token) {
  if (typeof token !== "string" || !token)
    throw Object.assign(new Error("Envie refreshToken."), { status: 400 });
  const row = await prisma.refreshToken.findFirst({
    where: {
      tokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { user: true },
  });
  if (!row?.user.active)
    throw Object.assign(new Error("Refresh token inválido."), { status: 401 });
  const revoked = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() },
  });
  if (revoked.count !== 1)
    throw Object.assign(new Error("Refresh token inválido."), { status: 401 });
  return issueSession(row.user);
}

export async function revokeRefreshToken(userId, token) {
  if (typeof token === "string" && token)
    await prisma.refreshToken.updateMany({
      where: { userId, tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
}
