export function error(message, status = 400, code) {
  const properties = { status };
  if (code) properties.code = code;
  return Object.assign(new Error(message), properties);
}

export function conflict(message, code) {
  return error(message, 409, code);
}

export function requireId(value, label = "ID") {
  if (typeof value === "number") {
    if (Number.isInteger(value) && value > 0 && value <= 2147483647)
      return value;
  } else if (typeof value === "string" && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && parsed <= 2147483647) return parsed;
  }
  throw error(`${label} inválido.`);
}

export function money(value) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0)
    throw error("Valor monetário inválido.");
  return parsed;
}

export async function audit(tx, actorUserId, action, entityType, entityId, metadata) {
  return tx.auditLog.create({
    data: {
      actorUserId: actorUserId ?? null,
      action,
      entityType,
      entityId: entityId === undefined || entityId === null ? null : String(entityId),
      metadata: metadata ?? undefined,
    },
  });
}
