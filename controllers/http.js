const timestampFields = new Set([
  "startAt",
  "endAt",
  "expiresAt",
  "validUntil",
]);

function serializeResponse(value, fieldName) {
  if (Array.isArray(value))
    return value.map((item) => serializeResponse(item));
  if (value instanceof Date) {
    if (timestampFields.has(fieldName)) return value.toISOString();
    const day = String(value.getUTCDate()).padStart(2, "0");
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    return `${day}/${month}/${value.getUTCFullYear()}`;
  }
  if (value === null || typeof value !== "object") return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key]) =>
          key !== "createdAt" &&
          key !== "created_at" &&
          key !== "heldUntil",
      )
      .map(([key, nestedValue]) => [
        key,
        serializeResponse(nestedValue, key),
      ]),
  );
}

export const success = (res, data, status = 200) =>
  res.status(status).json({ success: true, data: serializeResponse(data) });
export const asyncRoute = (controller) => (req, res, next) =>
  Promise.resolve(controller(req, res, next)).catch(next);
export const notFound = (message) =>
  Object.assign(new Error(message), { status: 404, code: "NOT_FOUND" });
