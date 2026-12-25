const __name = (fn) => fn;
const __name2 = (fn) => fn;
const __name22 = (fn) => fn;
const __name222 = (fn) => fn;
var reply2 = /* @__PURE__ */ __name222((body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } }), "reply");
var codePattern = /^[A-Z0-9][A-Z0-9_-]{0,127}$/;
var privateField = /(?:pin|password|secret|token|credential|salt|hash|session|permission)/i;
var columns = {
  last_name: ["Nom", "LastName", "nom"],
  first_name: ["Pr\xE9nom", "Prenom", "FirstName", "prenom"],
  phone: ["T\xE9l\xE9phone", "Telephone", "Phone"],
  gender: ["Genre", "Gender"],
  birth_date: ["Date de Naissance", "BirthDate"],
  address: ["Adresse", "Address"],
  photo_url: ["PhotoURL"],
  current_level: ["Classe", "Niveau", "CurrentLevel"],
  section: ["Section"]
};
var aliases = new Set(Object.values(columns).flat());
var system = /^(?:code|id|orgid|school id|status|statut|rosterstatus|createdat|updated[ _]at|phot[o]?|generated_source|generated_org_id)$/i;
function cleanFields(input) {
  const out = {};
  for (const [key3, value] of Object.entries(input || {})) {
    if (key3.length > 100 || privateField.test(key3) || typeof value !== "string" || value.length > 1e4 || value.startsWith("data:")) continue;
    out[key3] = value;
  }
  return out;
}
__name(cleanFields, "cleanFields");
__name2(cleanFields, "cleanFields");
__name22(cleanFields, "cleanFields");
__name222(cleanFields, "cleanFields");
function schoolRosterKind(fields3 = {}, level = "") {
  const norm9 = /* @__PURE__ */ __name222((v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(), "norm");
  const role = norm9(fields3.Fonction || fields3.fonction || fields3.Function || fields3.Role || fields3["R\xF4le"] || fields3.role || fields3.Profession);
  if (/enseign|ensagn|ensegn|teacher|professeur|professeure|professor|lecturer|formateur|formatrice|instructeur|instructrice/.test(role)) return "teacher";
  if (/staff|personnel|administrat|secretaire|surveill|surveillence|surveillant|direction|directeur|directrice|censeur|sancaire|comptable|gardien|cuisin|technicien|responsable|intendent|intendant|reception|bibliothec|infirm|prefet|prefete|discipline|support/.test(role)) return "staff";
  if (/eleve|etudiant|etudiante|student|apprenant|apprenante|pupil/.test(role)) return "student";
  if (role) return "unknown";
  return String(level || "").trim() && !/^(n\/a|non inscrit|aucun|-)$/i.test(String(level).trim()) ? "student" : "unknown";
}
__name(schoolRosterKind, "schoolRosterKind");
__name2(schoolRosterKind, "schoolRosterKind");
__name22(schoolRosterKind, "schoolRosterKind");
__name222(schoolRosterKind, "schoolRosterKind");
function schoolBadgeGenerated(fields3 = {}) {
  return [fields3.Status, fields3.Statut, fields3.rosterStatus, fields3.status].some((v) => /^(?:[\s✅]*)(?:g[ée]n[ée]r[ée]e?|generated)(?:[\s✅]*)$/i.test(String(v || "").trim()));
}
__name(schoolBadgeGenerated, "schoolBadgeGenerated");
__name2(schoolBadgeGenerated, "schoolBadgeGenerated");
__name22(schoolBadgeGenerated, "schoolBadgeGenerated");
__name222(schoolBadgeGenerated, "schoolBadgeGenerated");
function unpack(row2) {
  let extra = {};
  try {
    extra = JSON.parse(row2.custom_fields || "{}");
  } catch {
  }
  const out = cleanFields(extra);
  for (const [col, names2] of Object.entries(columns)) if (row2[col] != null) out[names2[0]] = String(row2[col]);
  return { Status: row2.enrollment_status || "ACTIVE", ...out, RosterKind: schoolRosterKind(out, row2.current_level), BadgeGenerated: schoolBadgeGenerated(out), GeneratedSource: row2.generated_source || "", GeneratedOrgId: row2.generated_org_id || "", Code: row2.student_code, ID: row2.student_code, "School ID": row2.org_id };
}
__name(unpack, "unpack");
__name2(unpack, "unpack");
__name22(unpack, "unpack");
__name222(unpack, "unpack");
function pack(fields3, old = {}) {
  let extra = {};
  try {
    extra = JSON.parse(old.custom_fields || "{}");
  } catch {
  }
  const values = {};
  for (const [col, names2] of Object.entries(columns)) {
    const name2 = names2.find((k) => Object.prototype.hasOwnProperty.call(fields3, k));
    values[col] = name2 ? fields3[name2] : old[col] || (col === "section" ? "A" : "");
  }
  for (const [key3, value] of Object.entries(fields3)) if (!aliases.has(key3) && !system.test(key3)) extra[key3] = value;
  return { ...values, custom_fields: JSON.stringify(extra) };
}
__name(pack, "pack");
__name2(pack, "pack");
__name22(pack, "pack");
__name222(pack, "pack");
async function verify(secret, envelope) {
  if (!secret || !/^\d{13}$/.test(String(envelope.timestamp)) || Math.abs(Date.now() - Number(envelope.timestamp)) > 3e5 || !/^[a-f0-9]{64}$/.test(envelope.signature || "")) return false;
  const enc10 = new TextEncoder();
  const key3 = await crypto.subtle.importKey("raw", enc10.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = Uint8Array.from(envelope.signature.match(/../g), (x) => parseInt(x, 16));
  return crypto.subtle.verify("HMAC", key3, sig, enc10.encode("school-idgen-v1." + envelope.timestamp + "." + envelope.payloadJson));
}
__name(verify, "verify");
__name2(verify, "verify");
__name22(verify, "verify");
__name222(verify, "verify");
async function handleSchoolIdgen(request, env, tenants) {
  if (request.method !== "POST") return reply2({ success: false }, 405);
  if (!env.BADGE_INGEST_KEY && !env.IDGEN_SCHOOL_CLOUD_SECRET) return reply2({ success: false, error: "Liaison scolaire non configur\xE9e." }, 503);
  if (Number(request.headers.get("content-length") || 0) > 2e6) return reply2({ success: false }, 413);
  let p, staffSigned = false;
  try {
    const raw = await request.text();
    if (raw.length > 2e6) return reply2({ success: false }, 413);
    const e = JSON.parse(raw);
    staffSigned = await verify(env.IDGEN_SCHOOL_CLOUD_SECRET, e);
    if (!staffSigned && !await verify(env.BADGE_INGEST_KEY, e)) return reply2({ success: false, error: "Signature invalide." }, 401);
    p = JSON.parse(e.payloadJson);
  } catch {
    return reply2({ success: false, error: "Requ\xEAte invalide." }, 400);
  }
  const org = String(p.orgId || "").trim().toUpperCase();
  if (!codePattern.test(org)) return reply2({ success: false }, 400);
  const tenant = Object.values(tenants).find((t) => t.orgId === org);
  let binding = tenant?.dbBinding;
  if (!binding && env.MASTER_DB) {
    const registered = await env.MASTER_DB.prepare("SELECT org_type,status,provisioning_status FROM orgs WHERE business_id=? AND deleted_at IS NULL LIMIT 1").bind(org).first();
    if (registered && /^(SCHOOL|ECOLE|ÉCOLE)$/i.test(registered.org_type)) {
      const correction = staffSigned && p.staffCorrection === true && ["list", "update"].includes(p.action);
      if (!correction && (registered.status !== "ACTIVE" || registered.provisioning_status !== "ACTIVE")) return reply2({ success: false, error: "\xC9cole non activ\xE9e." }, 409);
      binding = "DB_" + org.replace(/[^A-Z0-9]+/g, "_");
    }
  }
  if (!binding) return reply2({ success: false, code: "NOT_EDUHAITI_D1" }, 404);
  const db = env[binding];
  if (!db) return reply2({ success: false, error: "D1 scolaire indisponible." }, 503);
  try {
    if (p.action === "list") {
      const cursor = String(p.cursor || "");
      if (cursor && !codePattern.test(cursor)) return reply2({ success: false }, 400);
      const rows = (await db.prepare("SELECT * FROM students WHERE org_id=? AND deleted_at IS NULL AND student_code>? ORDER BY student_code LIMIT 101").bind(org, cursor).all()).results || [];
      return reply2({ success: true, source: "D1", data: rows.slice(0, 100).map(unpack), nextCursor: rows.length > 100 ? rows[99].student_code : "" });
    }
    if (p.action === "receipt") {
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(String(p.requestId || ""))) return reply2({ success: false }, 400);
      await db.prepare("CREATE TABLE IF NOT EXISTS idgen_school_receipts (request_id TEXT PRIMARY KEY, result_json TEXT NOT NULL)").run();
      const prior = await db.prepare("SELECT result_json FROM idgen_school_receipts WHERE request_id=?").bind(p.requestId).first();
      return reply2({ success: true, result: prior ? JSON.parse(prior.result_json) : null });
    }
    if (!["create", "update"].includes(p.action) || !Array.isArray(p.items) || !p.items.length || p.items.length > 20) return reply2({ success: false, error: "Lot invalide." }, 400);
    const seen = /* @__PURE__ */ new Set(), statements = [], updateIndexes = [], now2 = (/* @__PURE__ */ new Date()).toISOString();
    const yearRow = p.action === "create" ? await db.prepare("SELECT value FROM settings WHERE key='ACADEMIC_YEAR'").first() : null;
    if (p.action === "create") {
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(String(p.requestId || ""))) return reply2({ success: false, error: "Identifiant de demande invalide." }, 400);
      await db.prepare("CREATE TABLE IF NOT EXISTS idgen_school_receipts (request_id TEXT PRIMARY KEY, result_json TEXT NOT NULL)").run();
      const prior = await db.prepare("SELECT result_json FROM idgen_school_receipts WHERE request_id=?").bind(p.requestId).first();
      if (prior) return reply2({ ...JSON.parse(prior.result_json), deduped: true });
      const result2 = { success: true, source: "D1", codes: p.items.map((i) => String(i.code || "").toUpperCase()), familyId: p.familyId || "" };
      statements.push(db.prepare("INSERT INTO idgen_school_receipts (request_id,result_json) VALUES (?,?)").bind(p.requestId, JSON.stringify(result2)));
    }
    for (const item of p.items) {
      const code = String(item.code || "").trim().toUpperCase();
      if (!codePattern.test(code) || seen.has(code)) return reply2({ success: false, error: "Code invalide ou r\xE9p\xE9t\xE9." }, 400);
      seen.add(code);
      const old = await db.prepare("SELECT * FROM students WHERE org_id=? AND student_code=?").bind(org, code).first();
      if (p.action === "create" && old || p.action === "update" && (!old || old.deleted_at)) return reply2({ success: false, error: old ? "Code d\xE9j\xE0 utilis\xE9." : "Fiche introuvable." }, 409);
      const fields3 = cleanFields(item.fields);
      if (p.action === "create" && (!String(fields3.Nom || fields3.LastName || "").trim() || !String(fields3["Pr\xE9nom"] || fields3.Prenom || fields3.FirstName || "").trim())) return reply2({ success: false, error: "Nom et pr\xE9nom requis." }, 400);
      if (item.markGenerated === true) {
        if (!(fields3.PhotoURL || old?.photo_url)) return reply2({ success: false, error: "Une photo est requise pour g\xE9n\xE9rer le badge." }, 409);
        const previous = { ...JSON.parse(old?.custom_fields || "{}"), ...fields3 };
        const paid = ["Statut paiement", "Statut du paiement", "Paiement", "PaymentStatus", "Payment Status", "Pay\xE9", "Paye", "Paid"].some((k) => /^(paye|payee|paid|true|oui|yes|regle|reglee|settled)$/i.test(String(previous[k] ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()));
        if (!paid) return reply2({ success: false, error: "Paiement du badge non confirm\xE9." }, 409);
        fields3.Status = fields3.Statut = fields3.rosterStatus = "G\xE9n\xE9r\xE9";
      }
      const v = pack(fields3, old || {});
      if (item.markGenerated === true) {
        const extra = JSON.parse(v.custom_fields);
        extra.Status = extra.Statut = extra.rosterStatus = "G\xE9n\xE9r\xE9";
        v.custom_fields = JSON.stringify(extra);
      }
      const vals = Object.values(v);
      if (p.action === "create") {
        statements.push(db.prepare(`INSERT INTO students (id,student_code,org_id,last_name,first_name,phone,gender,birth_date,address,photo_url,current_level,section,custom_fields,enrollment_status,active,generated_source,generated_org_id,created_at,version,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'ACTIVE',1,'IDGenerator',?,?,1,?)`).bind(crypto.randomUUID(), code, org, ...vals, org, now2, now2));
        if (yearRow?.value && yearRow.value !== "ANNEE_NON_CONFIGUREE") {
          statements.push(db.prepare(`INSERT INTO student_history (id,history_id,student_id,org_id,school_year,grade_level_id,section,status,updated_at) VALUES (?,?,?,?,?,?,?,'ACTIVE',?)`).bind(crypto.randomUUID(), "HIS-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8), code, org, yearRow.value, v.current_level || "N/A", v.section, now2));
        }
      } else {
        updateIndexes.push(statements.length);
        statements.push(db.prepare(`UPDATE students SET last_name=?,first_name=?,phone=?,gender=?,birth_date=?,address=?,photo_url=?,current_level=?,section=?,custom_fields=?,version=version+1,updated_at=? WHERE org_id=? AND student_code=? AND version=?`).bind(...vals, now2, org, code, old.version));
      }
      statements.push(db.prepare("INSERT INTO audit_log (id,table_name,row_id,op,diff,created_at) VALUES (?,'students',?,?,?,?)").bind(crypto.randomUUID(), code, "idgen_" + p.action, JSON.stringify({ source: "IDGenerator" }), now2));
    }
    const result = await db.batch(statements);
    if (p.action === "update" && updateIndexes.some((i) => result[i].meta?.changes !== 1)) return reply2({ success: false, error: "Modification concurrente, rechargez la fiche." }, 409);
    return reply2({ success: true, source: "D1", codes: [...seen], familyId: p.familyId || "" });
  } catch (e) {
    console.error("[school-idgen]", org, String(e.message || e));
    return reply2({ success: false, error: "\xC9criture D1 impossible." }, 500);
  }
}
__name(handleSchoolIdgen, "handleSchoolIdgen");
__name2(handleSchoolIdgen, "handleSchoolIdgen");
__name22(handleSchoolIdgen, "handleSchoolIdgen");
__name222(handleSchoolIdgen, "handleSchoolIdgen");
var replyStaff = /* @__PURE__ */ __name222((body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } }), "replyStaff");
var staffKind = /* @__PURE__ */ __name222((fields3) => {
  const n2 = /* @__PURE__ */ __name222((v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), "n");
  const role = n2(fields3.Fonction || fields3.fonction || fields3.Function || fields3.Role || fields3["R\xF4le"] || fields3.role || fields3.Profession);
  if (/enseign|ensagn|ensegn|teacher|professeur|professeure|professor|lecturer|formateur|formatrice|instructeur|instructrice/.test(role)) return "teacher";
  if (/staff|personnel|administrat|secretaire|surveill|direction|directeur|directrice|censeur|sancaire|comptable|gardien|cuisin|technicien|responsable|intendent|intendant|reception|bibliothec|infirm|prefet|prefete|discipline|support/.test(role)) return "staff";
  return "";
}, "staffKind");
async function staffVerified(env, e) {
  if (!env.IDGEN_SCHOOL_CLOUD_SECRET || !/^\d{13}$/.test(String(e.timestamp)) || Math.abs(Date.now() - Number(e.timestamp)) > 3e5 || !/^[a-f0-9]{64}$/.test(e.signature || "")) return false;
  const enc10 = new TextEncoder(), key3 = await crypto.subtle.importKey("raw", enc10.encode(env.IDGEN_SCHOOL_CLOUD_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key3, Uint8Array.from(e.signature.match(/../g), (x) => parseInt(x, 16)), enc10.encode("school-idgen-v1." + e.timestamp + "." + e.payloadJson));
}
__name(staffVerified, "staffVerified");
__name2(staffVerified, "staffVerified");
__name22(staffVerified, "staffVerified");
__name222(staffVerified, "staffVerified");
var staffTableExists = /* @__PURE__ */ __name222(async (db) => !!await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='idgen_staff_badges'").first(), "staffTableExists");
var staffRow = /* @__PURE__ */ __name222((r) => ({ ...JSON.parse(r.fields_json), Code: r.code, ID: r.code, "School ID": r.org_id, RosterKind: r.kind, BadgeGenerated: /^Généré$/i.test(JSON.parse(r.fields_json).Status || ""), GeneratedSource: "IDGenerator", GeneratedOrgId: r.org_id }), "staffRow");
async function handleSchoolWithStaff(request, env, tenants, legacy) {
  if (request.method !== "POST") return legacy(request, env, tenants);
  let e, p;
  try {
    e = await request.clone().json();
    if (!await staffVerified(env, e)) return legacy(request, env, tenants);
    p = JSON.parse(e.payloadJson);
  } catch {
    return legacy(request, env, tenants);
  }
  const org = String(p.orgId || "").trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,127}$/.test(org)) return legacy(request, env, tenants);
  const tenant = Object.values(tenants).find((t) => t.orgId === org);
  const registered = await env.MASTER_DB.prepare("SELECT org_type FROM orgs WHERE business_id=? AND deleted_at IS NULL").bind(org).first();
  if (!registered || !/^(SCHOOL|ECOLE|ÉCOLE)$/i.test(registered.org_type)) return legacy(request, env, tenants);
  const db = env[tenant?.dbBinding || "DB_" + org.replace(/[^A-Z0-9]+/g, "_")];
  if (!db) return legacy(request, env, tenants);
  const exists = await staffTableExists(db);
  if (p.action === "archives") {
    const students = (await db.prepare("SELECT student_code AS code,last_name AS name FROM students WHERE org_id=? AND deleted_at IS NOT NULL AND json_extract(custom_fields,'$._idgenArchived')=1 ORDER BY student_code").bind(org).all()).results || [];
    const staff = exists ? (await db.prepare("SELECT code,fields_json FROM idgen_staff_badges WHERE org_id=? AND json_extract(fields_json,'$._archived')=1").bind(org).all()).results || [] : [];
    return replyStaff({ success: true, data: [...students, ...staff.map((r) => ({ code: r.code, name: JSON.parse(r.fields_json).Nom || r.code }))] });
  }
  if (["archive", "restore"].includes(p.action)) {
    const code2 = String(p.code || "").trim().toUpperCase(), now2 = (/* @__PURE__ */ new Date()).toISOString();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,127}$/.test(code2)) return replyStaff({ success: false, error: "Code invalide." }, 400);
    const student = await db.prepare("SELECT id,deleted_at,custom_fields FROM students WHERE org_id=? AND student_code=?").bind(org, code2).first();
    if (student) {
      const fields4 = JSON.parse(student.custom_fields || "{}");
      if (student.deleted_at && !fields4._idgenArchived) return replyStaff({ success: false, error: "Cette fiche est d\xE9j\xE0 supprim\xE9e du registre." }, 409);
      fields4._idgenArchived = p.action === "archive";
      await db.prepare("UPDATE students SET deleted_at=?,custom_fields=?,updated_at=?,version=version+1 WHERE org_id=? AND student_code=?").bind(p.action === "archive" ? student.deleted_at || now2 : null, JSON.stringify(fields4), now2, org, code2).run();
      return replyStaff({ success: true, source: "D1", archived: p.action === "archive" });
    }
    const staff = exists ? await db.prepare("SELECT fields_json FROM idgen_staff_badges WHERE org_id=? AND code=?").bind(org, code2).first() : null;
    if (!staff) return replyStaff({ success: false, error: "Fiche introuvable." }, 404);
    const fields3 = JSON.parse(staff.fields_json);
    fields3._archived = p.action === "archive";
    await db.prepare("UPDATE idgen_staff_badges SET fields_json=?,updated_at=?,version=version+1 WHERE org_id=? AND code=?").bind(JSON.stringify(fields3), now2, org, code2).run();
    return replyStaff({ success: true, source: "D1", archived: p.action === "archive" });
  }
  if (p.action === "delete") {
    const code2 = String(p.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,127}$/.test(code2)) return replyStaff({ success: false, error: "Code invalide." }, 400);
    const student = await db.prepare("SELECT id FROM students WHERE org_id=? AND student_code=?").bind(org, code2).first();
    const staff = exists ? await db.prepare("SELECT code FROM idgen_staff_badges WHERE org_id=? AND code=?").bind(org, code2).first() : null;
    if (!student && !staff) return replyStaff({ success: false, error: "Fiche introuvable." }, 404);
    const now2 = (/* @__PURE__ */ new Date()).toISOString(), statements = [];
    if (student) statements.push(db.prepare("DELETE FROM students WHERE org_id=? AND student_code=? AND id=?").bind(org, code2, student.id));
    if (staff) statements.push(db.prepare("DELETE FROM idgen_staff_badges WHERE org_id=? AND code=?").bind(org, code2));
    statements.push(db.prepare("INSERT INTO audit_log (id,table_name,row_id,op,diff,created_at) VALUES (?,'students',?,?,?,?)").bind(crypto.randomUUID(), code2, "idgen_delete", JSON.stringify({ source: "IDGenerator", student: !!student, staff: !!staff }), now2));
    await db.batch(statements);
    return replyStaff({ success: true, source: "D1", code: code2, deleted: true });
  }
  if (p.action === "list") {
    const response = await legacy(request, env, tenants);
    if (!response.ok || p.cursor) return response;
    const result = await response.json();
    const rows = exists ? (await db.prepare("SELECT * FROM idgen_staff_badges WHERE org_id=? ORDER BY code").bind(org).all()).results || [] : [];
    result.data.push(...rows.filter((r) => !JSON.parse(r.fields_json)._deleted).map(staffRow));
    const users = (await db.prepare("SELECT user_id,name,role,is_teacher,photo_url,phone,email FROM users WHERE deleted_at IS NULL AND user_id IS NOT NULL").all()).results || [];
    const used = /* @__PURE__ */ new Set([...result.data.map((r) => String(r.Code || "").toUpperCase()), ...rows.map((r) => r.code)]);
    for (const u of users) {
      const kind2 = staffKind({ Fonction: u.role }) || (u.is_teacher ? "teacher" : "");
      const code2 = String(u.user_id || "").toUpperCase();
      if (!kind2 || used.has(code2)) continue;
      result.data.push({ Code: code2, ID: code2, Nom: u.name, Fonction: u.role, PhotoURL: u.photo_url || "", T\u00E9l\u00E9phone: u.phone || "", Email: u.email || "", RosterKind: kind2, BadgeGenerated: false, "School ID": org });
      used.add(code2);
    }
    return replyStaff(result);
  }
  if (!["create", "update"].includes(p.action) || !Array.isArray(p.items) || p.items.length !== 1) return legacy(request, env, tenants);
  const item = p.items[0], code = String(item.code || "").trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,127}$/.test(code)) return legacy(request, env, tenants);
  const old = exists ? await db.prepare("SELECT * FROM idgen_staff_badges WHERE org_id=? AND code=?").bind(org, code).first() : null;
  const clean8 = Object.fromEntries(Object.entries(item.fields || {}).filter(([k, v]) => k.length <= 100 && typeof v === "string" && v.length <= 1e4 && !/(pin|password|secret|token|credential|salt|hash|session|permission)/i.test(k) && !v.startsWith("data:")));
  const user = !old && p.action === "update" ? await db.prepare("SELECT user_id,name,role,is_teacher,photo_url,phone,email FROM users WHERE deleted_at IS NULL AND UPPER(user_id)=?").bind(code).first() : null;
  const userKind = user && (staffKind({ Fonction: user.role }) || (user.is_teacher ? "teacher" : ""));
  const kind = old?.kind || userKind || staffKind(clean8);
  if (p.action === "create" && !kind || p.action === "update" && !old && !userKind) return legacy(request, env, tenants);
  if (p.action === "create") {
    if (!/^[A-Za-z0-9_-]{8,100}$/.test(p.requestId || "")) return replyStaff({ success: false, error: "Demande invalide." }, 400);
    const prior = exists ? await db.prepare("SELECT code FROM idgen_staff_badges WHERE org_id=? AND request_id=?").bind(org, p.requestId).first() : null;
    if (prior) return replyStaff({ success: true, source: "D1", codes: [prior.code], deduped: true });
    const student = await db.prepare("SELECT 1 FROM students WHERE org_id=? AND student_code=?").bind(org, code).first();
    if (old || student) return replyStaff({ success: false, error: "Code d\xE9j\xE0 utilis\xE9." }, 409);
    if (!String(clean8.Nom || clean8.LastName || "").trim() || !String(clean8["Pr\xE9nom"] || clean8.Prenom || clean8.FirstName || "").trim()) return replyStaff({ success: false, error: "Nom et pr\xE9nom requis." }, 400);
    if (item.markGenerated) return replyStaff({ success: false, error: "G\xE9n\xE9rez le badge apr\xE8s inscription." }, 409);
    await db.prepare("CREATE TABLE IF NOT EXISTS idgen_staff_badges (org_id TEXT NOT NULL, code TEXT NOT NULL, kind TEXT NOT NULL, fields_json TEXT NOT NULL, request_id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY(org_id,code), UNIQUE(org_id,request_id))").run();
    const existingUser = await db.prepare("SELECT id FROM users WHERE deleted_at IS NULL AND UPPER(user_id)=?").bind(code).first();
    const now2 = (/* @__PURE__ */ new Date()).toISOString(), userId = crypto.randomUUID();
    const random3 = crypto.getRandomValues(new Uint8Array(32));
    const digest4 = await crypto.subtle.digest("SHA-256", random3);
    const passwordHash2 = Array.from(new Uint8Array(digest4), (b) => b.toString(16).padStart(2, "0")).join("");
    const name2 = [clean8["Pr\xE9nom"] || clean8.Prenom || clean8.FirstName, clean8.Nom || clean8.LastName].join(" ").trim();
    await db.batch([
      ...existingUser ? [] : [db.prepare("INSERT INTO users(id,user_id,email,name,role,permissions_json,is_teacher,photo_url,phone,password_hash,active,reset_required,version,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,1,1,?)").bind(userId, code, clean8.Email || clean8["E-mail"] || null, name2, clean8.Fonction || kind, "{}", kind === "teacher" ? 1 : 0, clean8.PhotoURL || "", clean8["T\xE9l\xE9phone"] || clean8.Telephone || "", passwordHash2, now2)],
      db.prepare("INSERT INTO idgen_staff_badges(org_id,code,kind,fields_json,request_id,updated_at) VALUES(?,?,?,?,?,?)").bind(org, code, kind, JSON.stringify(clean8), p.requestId, now2)
    ]);
  } else {
    const fields3 = { ...old ? JSON.parse(old.fields_json) : { Nom: user.name, Fonction: user.role, PhotoURL: user.photo_url || "", T\u00E9l\u00E9phone: user.phone || "", Email: user.email || "" }, ...clean8 };
    if (item.markGenerated) {
      const photo = String(fields3.PhotoURL || fields3["Photo URL"] || fields3.Photo || "");
      if (!/^(https:\/\/|\/[^/]|data:image\/)/i.test(photo)) return replyStaff({ success: false, error: "Une photo est requise pour g\xE9n\xE9rer le badge." }, 409);
      const paid = ["Statut paiement", "Statut du paiement", "Paiement", "PaymentStatus", "Payment Status", "Pay\xE9", "Paye", "Paid"].some((k) => /^(paye|payee|paid|true|oui|yes|regle|reglee|settled)$/i.test(String(fields3[k] ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()));
      if (!paid) return replyStaff({ success: false, error: "Paiement du badge non confirm\xE9." }, 409);
      fields3.Status = fields3.Statut = fields3.rosterStatus = "G\xE9n\xE9r\xE9";
    }
    if (!old) {
      await db.prepare("CREATE TABLE IF NOT EXISTS idgen_staff_badges (org_id TEXT NOT NULL, code TEXT NOT NULL, kind TEXT NOT NULL, fields_json TEXT NOT NULL, request_id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY(org_id,code), UNIQUE(org_id,request_id))").run();
      await db.prepare("INSERT INTO idgen_staff_badges(org_id,code,kind,fields_json,request_id,updated_at) VALUES(?,?,?,?,?,?)").bind(org, code, kind, JSON.stringify(fields3), "user-" + code, (/* @__PURE__ */ new Date()).toISOString()).run();
      return replyStaff({ success: true, source: "D1", codes: [code] });
    }
    const result = await db.prepare("UPDATE idgen_staff_badges SET fields_json=?,version=version+1,updated_at=? WHERE org_id=? AND code=? AND version=?").bind(JSON.stringify(fields3), (/* @__PURE__ */ new Date()).toISOString(), org, code, old.version).run();
    if (result.meta?.changes !== 1) return replyStaff({ success: false, error: "Modification concurrente." }, 409);
  }
  return replyStaff({ success: true, source: "D1", codes: [code] });
}
__name(handleSchoolWithStaff, "handleSchoolWithStaff");
__name2(handleSchoolWithStaff, "handleSchoolWithStaff");
__name22(handleSchoolWithStaff, "handleSchoolWithStaff");
__name222(handleSchoolWithStaff, "handleSchoolWithStaff");

export function handleIdgenSchool(request, env) { return handleSchoolWithStaff(request, env, {}, handleSchoolIdgen); }
