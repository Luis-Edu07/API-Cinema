import { createSign } from "node:crypto";
import prisma from "../utils/prisma.js";

let cachedAccessToken;
let tokenExpiresAt = 0;
function b64url(value) {
  return Buffer.from(value).toString("base64url");
}

async function getAccessToken(credentials) {
  if (cachedAccessToken && Date.now() < tokenExpiresAt - 60_000)
    return cachedAccessToken;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: credentials.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: credentials.token_uri ?? "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signingInput = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const assertion = `${signingInput}.${signer.sign(credentials.private_key).toString("base64url")}`;
  const response = await fetch(
    credentials.token_uri ?? "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    },
  );
  const result = await response.json();
  if (!response.ok || !result.access_token)
    throw new Error("FCM_ACCESS_TOKEN_FAILED");
  cachedAccessToken = result.access_token;
  tokenExpiresAt = Date.now() + Number(result.expires_in ?? 3600) * 1000;
  return cachedAccessToken;
}

async function deliver(event, token, accessToken, projectId) {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token,
          notification: {
            title: titleFor(event.eventType),
            body: bodyFor(event.eventType),
          },
          data: Object.fromEntries(
            Object.entries(event.payload ?? {}).map(([key, value]) => [
              key,
              String(value),
            ]),
          ),
        },
      }),
    },
  );
  if (response.ok) return true;
  const body = await response.json().catch(() => ({}));
  if (
    body.error?.details?.some((detail) => detail.errorCode === "UNREGISTERED")
  )
    await prisma.deviceToken.updateMany({
      where: { token },
      data: { active: false },
    });
  throw new Error(`FCM_${response.status}`);
}

function titleFor(type) {
  return (
    {
      RESERVATION_CREATED: "Reserva criada",
      PAYMENT_APPROVED: "Pagamento aprovado",
      PAYMENT_DECLINED: "Pagamento não aprovado",
      TICKET_ISSUED: "Ingresso disponível",
      SESSION_CANCELLED: "Sessão cancelada",
    }[type] ?? "CineTicket"
  );
}
function bodyFor(type) {
  return (
    {
      RESERVATION_CREATED: "Seus assentos estão reservados por 10 minutos.",
      PAYMENT_APPROVED:
        "Seu pedido foi confirmado. Consulte seus ingressos no CineTicket.",
      PAYMENT_DECLINED:
        "Não foi possível aprovar o pagamento. Consulte o prazo da reserva.",
      TICKET_ISSUED: "Seu ingresso digital está disponível.",
      SESSION_CANCELLED: "Consulte seu pedido para obter orientações.",
    }[type] ?? "Você tem uma atualização no CineTicket."
  );
}

export async function processNotificationOutbox() {
  let credentials;
  try {
    credentials = process.env.FIREBASE_SERVICE_ACCOUNT
      ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
      : null;
  } catch {
    return;
  }
  if (!credentials?.private_key || !credentials.project_id) return;
  const events = await prisma.$transaction(async (tx) => {
    const rows =
      await tx.$queryRaw`SELECT id FROM notification_outbox WHERE (status = 'PENDING' OR (status = 'PROCESSING' AND locked_until < NOW())) AND next_attempt_at <= NOW() ORDER BY created_at LIMIT 25 FOR UPDATE SKIP LOCKED`;
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    await tx.notificationOutbox.updateMany({
      where: { id: { in: ids } },
      data: {
        status: "PROCESSING",
        lockedUntil: new Date(Date.now() + 120_000),
      },
    });
    return tx.notificationOutbox.findMany({ where: { id: { in: ids } } });
  });
  if (!events.length) return;
  let accessToken;
  try {
    accessToken = await getAccessToken(credentials);
  } catch (error) {
    await Promise.all(events.map((event) => retryEvent(event, error.message)));
    return;
  }
  for (const event of events) {
    try {
      if (!event.userId) {
        await prisma.notificationOutbox.update({
          where: { id: event.id },
          data: { status: "SENT", sentAt: new Date(), lockedUntil: null },
        });
        continue;
      }
      const devices = await prisma.deviceToken.findMany({
        where: { userId: event.userId, active: true },
        select: { token: true },
      });
      for (const device of devices)
        await deliver(event, device.token, accessToken, credentials.project_id);
      await prisma.notificationOutbox.update({
        where: { id: event.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          lockedUntil: null,
          lastError: null,
        },
      });
    } catch (error) {
      await retryEvent(event, error.message);
    }
  }
}

async function retryEvent(event, message) {
  const attempts = event.attempts + 1;
  await prisma.notificationOutbox.update({
    where: { id: event.id },
    data: {
      attempts,
      status: attempts >= 5 ? "FAILED" : "PENDING",
      lastError: String(message).slice(0, 500),
      lockedUntil: null,
      nextAttemptAt: new Date(
        Date.now() + Math.min(3600, 30 * 2 ** (attempts - 1)) * 1000,
      ),
    },
  });
}
