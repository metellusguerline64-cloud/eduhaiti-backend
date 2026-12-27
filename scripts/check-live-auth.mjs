import { listTenants } from "../src/lib/tenants.js";
// No real credentials, account changes, or recovery messages are used.
let failed = false;
for (const tenant of listTenants()) {
  const url = "https://" + tenant.subdomain + ".eduflow.win/api";
  try {
    const call = async (action, data) => {
      const response = await fetch(url, {method:"POST", cache:"no-store",
        headers:{"Content-Type":"application/json"}, body:JSON.stringify({action,data}),
        signal:AbortSignal.timeout(20000)});
      if (!response.ok) throw Error("HTTP " + response.status);
      return response.json();
    };
    const ping = await call("ping", {});
    const recovery = await call("requestPasswordRecovery", {identifier:""});
    const protectedAction = await call("listPasswordRecovery", {});
    if (!ping.success || recovery.success !== false || !/Identifiant invalide/i.test(recovery.error || "") ||
        protectedAction.success !== false || /non reconnue|non implémentée/i.test(protectedAction.error || "")) {
      throw Error("Authentication service contract mismatch");
    }
    console.log(tenant.subdomain + " authentication service OK");
  } catch (error) {
    failed = true;
    console.error(tenant.subdomain + " authentication check failed: " + error.message);
  }
}
if (failed) process.exitCode = 1;
