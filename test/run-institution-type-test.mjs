import assert from "node:assert/strict";
import fs from "node:fs";
import { makeD1 } from "./d1shim.mjs";
import { registerAccount } from "../src/actions/accounts.js";
import { mapOrgRowToMasterData } from "../src/lib/orgBilling.js";
import { normalizeInstitutionType, defaultInstitutionLevels } from "../src/lib/institutionType.js";
import { getSaaSSettings } from "../src/actions/settings.js";
import { storeSessionToken } from "../src/lib/session.js";

for (const [type, count] of [["classique",19],["university",6],["vocational",4],["seminary",4],["general",29]]) {
  assert.equal(normalizeInstitutionType(" " + type.toUpperCase() + " "), type);
  assert.equal(defaultInstitutionLevels(type).length, count);
}
assert.equal(normalizeInstitutionType("invalid"), null);
assert.equal(defaultInstitutionLevels("invalid"), null);
const master = makeD1(":memory:");
master._raw.exec(fs.readFileSync(new URL("../master-schema.sql", import.meta.url),"utf8"));
const request = {businessName:"Université Test",orgType:"SCHOOL",email:"test@example.ht",phone:"50946256973",department:"Ouest",town:"Port-au-Prince",institutionType:"university"};
assert.equal((await registerAccount({...request,institutionType:"invalid"},null,{MASTER_DB:master})).success,false);
const created = await registerAccount(request,null,{MASTER_DB:master});
assert.equal(created.success,true);
const row = await master.prepare("SELECT * FROM orgs WHERE business_id=?").bind(created.businessId).first();
assert.equal(JSON.parse(row.design_json).general.institutionType,"university");
assert.equal(mapOrgRowToMasterData(row).INSTITUTION_TYPE,"university");
assert.equal(mapOrgRowToMasterData({...row,org_type:"CHURCH"}).INSTITUTION_TYPE,undefined);
const db = makeD1(":memory:");
db._raw.exec(fs.readFileSync(new URL("../schema.sql",import.meta.url),"utf8"));
await db.prepare("INSERT INTO users(id,user_id,email,name,role,active,password_hash,permissions_json,is_master,is_god_mode) VALUES('u1','u1','admin@test','Admin','ADMIN',1,'x','{}',0,0)").run();
await storeSessionToken(db,"profile-token",{userId:"u1",email:"admin@test"},3600);
const env = {DB:db,MASTER_DB:master,ORG_ID:created.businessId};
let result = await getSaaSSettings({}, {token:"profile-token"}, env);
assert.equal(result.success,true,JSON.stringify(result));
assert.equal(result.data.INSTITUTION_TYPE,"university");
assert.equal(result.data.ACTIVE_LEVELS.length,6);
await db.prepare("UPDATE settings SET value=? WHERE key='ACTIVE_LEVELS'").bind('[{"id":"custom","label":"Custom"}]').run();
result = await getSaaSSettings({}, {token:"profile-token"}, env);
assert.equal(result.data.ACTIVE_LEVELS[0].id,"custom");
console.log("institution type tests passed");
