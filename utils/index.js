import { jwtVerify, SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import { version } from "../versao.js";

const corsOptions = {
  origin: ["http://localhost:8080", "https://meuservidor.com.br"],
  optionsSuccessStatus: 200, // some legacy browsers (IE11, various SmartTVs) choke on 204
  credentials: true,
};

const validadeToken = 900;

const api_key = process.env.api_key;
const tokenSecret = process.env.JWT_SECRET ?? process.env.tokenSecret;

function getSecret() {
  if (!tokenSecret || Buffer.byteLength(tokenSecret) < 32) {
    throw Object.assign(
      new Error("JWT_SECRET deve conter pelo menos 32 caracteres."),
      { status: 500, code: "JWT_SECRET_MISSING" },
    );
  }
  return new TextEncoder().encode(tokenSecret);
}

//Middleware para testar API Key
const APIKeyMiddleware = (req, res, next) => {
  if (req.get("ApiKey") != api_key) {
    res.sendStatus(401);
    return false;
  } else {
    next();
  }
};

//Descriptador de Token JWT
const openTokenJWT = async (jwt) => {
  const { payload } = await jwtVerify(jwt, getSecret(), {
    algorithms: ["HS256"],
  });
  return payload;
};

//Middleware para testar presença do Token JWT
const TokenMiddleware = (req, res, next) => {
  const [scheme, token, extra] = (req.get("Authorization") ?? "").split(/\s+/);
  if (scheme !== "Bearer" || !token || extra) {
    return res
      .status(401)
      .json({ success: false, error: { code: "UNAUTHORIZED" } });
  }
  openTokenJWT(token)
    .then((payload) => {
      req.auth = payload;
      next();
    })
    .catch(() => {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED" } });
    });
};

const TokenIsAdminMiddleware = (req, res, next) => {
  if (req.auth?.role === "ADMIN") return next();
  return res.status(403).json({ success: false, error: { code: "FORBIDDEN" } });
};

const createToken = async (data) => {
  const jti = data.jti ?? randomUUID();
  const jwt = await new SignJWT({ ...data, jti })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${validadeToken}s`)
    .sign(getSecret());
  return { jwt, jti, expiresIn: validadeToken };
};

// converte um array de object Javascript em CSV
function toCSV(objectsArray) {
  let attr = Object.keys(objectsArray[0]);
  let ret = attr.join(";") + "\n";
  objectsArray.forEach((item) => {
    let values = [];
    attr.forEach((key) => {
      values.push(item[key] ? item[key] : "");
    });
    ret += values.join(";") + "\n";
  });
  return ret;
}
//Middleware para adicionar a versão no header da resposta
function versionMiddleware(req, res, next) {
  res.setHeader("X-Powered-By", `Nossa API v${version}`);
  res.setHeader("X-API-Version", version);
  next();
}

export {
  corsOptions,
  api_key,
  tokenSecret,
  validadeToken,
  createToken,
  APIKeyMiddleware,
  TokenMiddleware,
  TokenIsAdminMiddleware,
  openTokenJWT,
  toCSV,
  versionMiddleware,
};
