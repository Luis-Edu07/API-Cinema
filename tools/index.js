import { addOnFirebase } from "./firebase.js";

function apiKeyMiddleware(req, res, next) {
  const apiKey = process.env.INTERNAL_API_KEY;
  if (!apiKey) {
    return next(
      Object.assign(new Error("INTERNAL_API_KEY não está configurada."), {
        status: 500,
      }),
    );
  }
  if (req.get("x-api-key") !== apiKey) {
    return res
      .status(401)
      .json({ success: false, error: { code: "UNAUTHORIZED" } });
  }
  return next();
}

function criarUsuarioFirebase(email, senha) {
  return addOnFirebase(email, senha);
}

export { apiKeyMiddleware, criarUsuarioFirebase };
