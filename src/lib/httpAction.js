// Shared query and JSON action transport contract.
export async function parseHttpAction(request, url = new URL(request.url)) {
  let action = url.searchParams.get("action") || "";
  let token = url.searchParams.get("token") || url.searchParams.get("auth") || url.searchParams.get("sessionToken") || "";
  const data = {};
  for (const [key, value] of url.searchParams) {
    if (!["action", "token", "auth", "sessionToken"].includes(key)) data[key] = value;
  }
  if (request.method === "POST") {
    let body;
    try { body = await request.json(); }
    catch { return { error: "Corps de requête JSON invalide." }; }
    if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Corps de requête invalide." };
    if (action && body.action && action !== body.action) return { error: "Actions incompatibles." };
    action ||= body.action || "";
    if (body.data && typeof body.data === "object" && !Array.isArray(body.data)) Object.assign(data, body.data);
    if (body.sessionToken && token && body.sessionToken !== token) return { error: "Session incompatible." };
    token = body.sessionToken || token;
  }
  const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get("Authorization") || "");
  if (bearer) {
    if (token && token !== bearer[1]) return { error: "Session incompatible." };
    token = bearer[1];
  }
  return { action, token, data };
}
