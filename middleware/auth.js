import prisma from "../utils/prisma.js";
import { asyncRoute } from "../controllers/http.js";
import { openTokenJWT } from "../utils/index.js";
import { requireId } from "../services/domainSupport.js";

const authError = () =>
  Object.assign(new Error("Token ausente, inválido ou expirado."), {
    status: 401,
    code: "UNAUTHORIZED",
  });

export const authenticate = asyncRoute(async (req, _res, next) => {
  const [scheme, token, extra] = (req.get("authorization") ?? "").split(/\s+/);
  if (scheme !== "Bearer" || !token || extra) throw authError();

  let payload;
  try {
    payload = await openTokenJWT(token);
  } catch {
    throw authError();
  }
  const subject =
    typeof payload.sub === "string"
      ? payload.sub
      : Number.isSafeInteger(payload.sub)
        ? String(payload.sub)
        : null;
  if (subject === null) throw authError();

  let where;
  if (typeof payload.firebaseUid === "string" && payload.firebaseUid) {
    where = { firebaseUid: payload.firebaseUid };
  } else {
    try {
      where = { id: requireId(subject) };
    } catch {
      throw authError();
    }
  }
  const user = await prisma.usuario.findUnique({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      createdAt: true,
    },
  });
  if (!user?.active) throw authError();

  req.user = user;
  next();
});

export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) return next(authError());
    if (!roles.includes(req.user.role)) {
      return next(
        Object.assign(new Error("Permissão insuficiente."), {
          status: 403,
          code: "FORBIDDEN",
        }),
      );
    }
    return next();
  };
