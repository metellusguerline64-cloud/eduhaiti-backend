import assert from "node:assert/strict";
import worker from "../src/index.js";
import { makeD1 } from "./d1shim.mjs";
import { hashPin } from "../src/lib/hash.js";
import { listTenants } from "../src/lib/tenants.js";
import { readFileSync } from "node:fs";
const tenant = listTenants()[0];
const db = makeD1(":memory:");
db._raw.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
const password = "isolated-test-password";
await db.prepare("INSERT INTO users(id,user_id,email,username,name,role,password_hash,is_master,active,reset_required) VALUES(?,?,?,?,?,?,?,?,?,?)")
 .bind("test-admin",tenant.orgId+"-ADMIN","admin@example.test","school-admin","Test","ADMIN",await hashPin(password),1,1,0).run();
const env = { [tenant.dbBinding]: db };
async function call(query, body, headers={}) {
 const req = new Request("https://"+tenant.subdomain+".eduflow.win/api"+query, {
  method:"POST", headers:{"Content-Type":"application/json", Host:tenant.subdomain+".eduflow.win", ...headers}, body:JSON.stringify(body)
 });
 const response = await worker.fetch(req,env);
 return {status:response.status, body:await response.json()};
}
const login = await call("?action=attemptSheetLogin", {data:{email:tenant.orgId,password}});
assert.equal(login.body.success,true,JSON.stringify(login.body));
assert.ok(login.body.token);
for (const [body, headers] of [
 [{sessionToken:login.body.token},{}],
 [{},{Authorization:"Bearer "+login.body.token}],
 [{action:"getViewerInfo",sessionToken:login.body.token},{}]
]) {
 const viewer=await call("?action=getViewerInfo",body,headers);
 assert.equal(viewer.body.isMaster,true,JSON.stringify(viewer.body));
}
assert.equal((await call("?action=attemptSheetLogin",{action:"ping"})).status,400);
assert.equal((await call("?action=getViewerInfo",{sessionToken:"one"},{Authorization:"Bearer two"})).status,400);
assert.equal((await call("?action=attemptSheetLogin",{data:{email:tenant.orgId,password:"wrong"}})).body.success,false);
const recovery=await call("?action=requestPasswordRecovery",{data:{identifier:""}});
assert.equal(recovery.body.success,false);
assert.match(recovery.body.error,/Identifiant invalide/i);
const workflow=readFileSync(new URL("../.github/workflows/provision-schools.yml",import.meta.url),"utf8");
const runner=readFileSync(new URL("../scripts/provision-pending-schools.mjs",import.meta.url),"utf8");
assert.doesNotMatch(workflow,/^\s*schedule:/m);
assert.match(runner,/provisionArgs = .*"--defer-deploy"/);
console.log("HTTP login, session, recovery and provisioning guard passed");
