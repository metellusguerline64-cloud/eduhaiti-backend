import assert from "node:assert/strict";
import { makeD1 } from "./d1shim.mjs";
import { hashPin } from "../src/lib/hash.js";
import { apiHub } from "../src/lib/apiHub.js";
import { TENANTS } from "../src/lib/tenants.js";
import { readFileSync } from "node:fs";

for (const [subdomain, tenant] of Object.entries(TENANTS)) {
  const db = makeD1(":memory:");
  db._raw.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  db._raw.exec(readFileSync(new URL("../migrations/0032_password_recovery.sql", import.meta.url), "utf8"));
  const password = "isolated-test-password";
  const admin = tenant.orgId + "-ADMIN";
  await db.prepare("INSERT INTO users(id,user_id,email,username,name,role,password_hash,is_master,active,reset_required) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .bind("test-admin",admin,"admin@example.test","school-admin","Test","ADMIN",await hashPin(password),1,1,0).run();
  const env = { DB: db, ORG_ID: tenant.orgId };
  for (const identifier of [tenant.orgId,admin,"admin@example.test","school-admin"]) {
    const login = await apiHub("attemptSheetLogin", {email:identifier,password}, "", env);
    assert.equal(login.success,true,subdomain+" "+identifier);
    const viewer = await apiHub("getViewerInfo", {}, login.token, env);
    assert.equal(viewer.isMaster,true);
  }
  for (const [email,pw] of [[tenant.orgId,"wrong-password"],["OTHER-ADMIN",password]]) {
    assert.equal((await apiHub("attemptSheetLogin",{email,password:pw},"",env)).success,false);
  }
  const request = await apiHub("requestPasswordRecovery",{identifier:tenant.orgId},"",env);
  assert.equal(request.success,true);
  assert.equal((await apiHub("listPasswordRecovery",{},"",env)).success,false);
  assert.equal((await apiHub("approvePasswordRecovery",{reference:request.reference},"",env)).success,false);
  const login = await apiHub("attemptSheetLogin",{email:tenant.orgId,password},"",env);
  const list = await apiHub("listPasswordRecovery",{},login.token,env);
  assert.equal(list.success,true);
  assert.ok(list.requests.some(x=>x.id===request.reference));
  const approved = await apiHub("approvePasswordRecovery",{reference:request.reference},login.token,env);
  assert.equal(approved.success,true);
  const reset = await apiHub("completePasswordRecovery",{reference:request.reference,code:approved.code,password:"new-test-password"},"",env);
  assert.equal(reset.success,true);
  assert.equal((await apiHub("completePasswordRecovery",{reference:request.reference,code:approved.code,password:"new-test-password"},"",env)).success,false);
  assert.equal((await apiHub("attemptSheetLogin",{email:tenant.orgId,password},"",env)).success,false);
  assert.equal((await apiHub("attemptSheetLogin",{email:tenant.orgId,password:"new-test-password"},"",env)).success,true);
  console.log("Login and recovery contract passed:",subdomain);
}
