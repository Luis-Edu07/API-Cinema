const firebaseApiKey = process.env.FIREBASE_API_KEY ?? process.env.apiKey;
const identityToolkitUrl = "https://identitytoolkit.googleapis.com/v1/accounts";

const statusByFirebaseCode = {
  EMAIL_EXISTS: 409,
  INVALID_EMAIL: 400,
  WEAK_PASSWORD: 400,
  MISSING_EMAIL: 400,
  MISSING_PASSWORD: 400,
  EMAIL_NOT_FOUND: 401,
  INVALID_PASSWORD: 401,
  INVALID_LOGIN_CREDENTIALS: 401,
  USER_DISABLED: 401,
  TOO_MANY_ATTEMPTS_TRY_LATER: 429,
  OPERATION_NOT_ALLOWED: 503,
  API_KEY_INVALID: 500,
};

// Envia cadastro ou login ao Firebase e converte erros em códigos HTTP.
async function firebaseRequest(action, email, password) {
  if (!firebaseApiKey) {
    throw Object.assign(
      new Error("A variável apiKey do Firebase não está configurada."),
      { status: 500 },
    );
  }

  let response;
  try {
    response = await fetch(
      `${identityToolkitUrl}:${action}?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch {
    throw Object.assign(
      new Error("Não foi possível conectar ao Firebase Authentication."),
      { status: 502 },
    );
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw Object.assign(
      new Error("Resposta inválida do Firebase Authentication."),
      { status: 502 },
    );
  }
  if (!response.ok) {
    const code =
      result.error?.message?.split(" : ")[0] ?? "FIREBASE_AUTH_ERROR";
    const status = statusByFirebaseCode[code] ?? 502;
    const message =
      status === 401
        ? "Email ou senha inválidos."
        : status === 409
          ? "Este email já está cadastrado no Firebase."
          : status === 400
            ? "Email ou senha inválidos para o Firebase."
            : status === 429
              ? "Muitas tentativas; aguarde antes de tentar novamente."
              : status === 503
                ? "Habilite o provedor Email/Senha nas configurações do Firebase Authentication."
                : status === 500
                  ? "A chave de API do Firebase está inválida."
                  : "Falha na comunicação com Firebase Authentication.";
    throw Object.assign(new Error(message), { status, code });
  }

  if (typeof result.localId !== "string" || typeof result.email !== "string") {
    throw Object.assign(
      new Error("Resposta incompleta do Firebase Authentication."),
      { status: 502 },
    );
  }
  return { uid: result.localId, email: result.email };
}

// Cria uma conta de email e senha no Firebase Authentication.
export async function addOnFirebase(email, senha) {
  return firebaseRequest("signUp", email, senha);
}

// Confirma email e senha no Firebase e retorna o UID autenticado.
export async function authOnFirebase(email, senha) {
  const user = await firebaseRequest("signInWithPassword", email, senha);
  return { uid: user.uid, email: user.email };
}
