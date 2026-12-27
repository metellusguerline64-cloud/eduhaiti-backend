import { listTenants } from "../lib/tenants.js";
import { hashPin } from "../lib/hash.js";
import { loadViewer } from "../lib/accessScope.js";
import { revokeSessionsForUser } from "../lib/session.js";
import { writeAudit } from "../lib/audit.js";

const clean = v => String(v ?? "").trim();
const ttl = 15 * 60 * 1000;
const denied = () => ({success:false,error:"Autorisation du responsable requise."});
const invalid = () => ({success:false,error:"Code invalide ou expiré. Demandez un nouveau code."});
async function manager(env, auth) {
  const v = await loadViewer(env, auth);
  return v && (v.isMaster || v.isGodMode || v.permissions?.pa_manage_users) ? v : null;
}

// Assisted recovery works without an email provider. The public response is
// identical for existing and unknown accounts. Only an authorized manager can
// issue the secret after verifying the requester's identity.
export async function requestPasswordRecovery(data, _auth, env) {
  const identifier = clean(data?.identifier).toLowerCase();
  if (!identifier || identifier.length > 254) return {success:false,error:"Identifiant invalide."};
  const reference = crypto.randomUUID();
  let user = await env.DB.prepare(`SELECT id,user_id FROM users WHERE deleted_at IS NULL AND active=1 AND (LOWER(email)=? OR LOWER(user_id)=? OR LOWER(username)=?) LIMIT 1`).bind(identifier,identifier,identifier).first();
  if (!user && identifier === clean(env.ORG_ID).toLowerCase()) {
    user = await env.DB.prepare(`SELECT id,user_id FROM users WHERE deleted_at IS NULL AND active=1 AND is_master=1 AND LOWER(user_id)=?`).bind(identifier+"-admin").first();
  }
  const now = Date.now();
  const mailAvailable = !!env.RECOVERY_EMAIL;
  const generic = {success:true,assisted:!mailAvailable};
  if (!user) return {...generic,reference};
  const recent = await env.DB.prepare(`SELECT id FROM edu_password_reset_requests WHERE user_id=? AND used_at IS NULL AND created_at>? AND expires_at>? ORDER BY created_at DESC LIMIT 1`).bind(user.id,now-60000,now).first();
  if (recent) return {...generic,reference:mailAvailable?reference:recent.id};
  await env.DB.prepare(`INSERT INTO edu_password_reset_requests(id,user_id,created_at,expires_at) VALUES(?,?,?,?)`).bind(reference,user.id,now,now+ttl).run();
  if (mailAvailable) {
    const recipient=await env.DB.prepare(`SELECT email FROM users WHERE id=?`).bind(user.id).first();
    const tenant=listTenants().find(t=>t.orgId===env.ORG_ID);
    if (recipient?.email && tenant) {
      const bytes=crypto.getRandomValues(new Uint8Array(32));
      const code=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
      await env.DB.prepare(`UPDATE edu_password_reset_requests SET code_hash=? WHERE id=?`).bind(await hashPin(code),reference).run();
      const link="https://"+tenant.subdomain+".eduflow.win/#reset="+reference+"."+code;
      try {
        await env.RECOVERY_EMAIL.send({from:{email:"inscription@auth.eduflow.win",name:"EduHaïti"},to:recipient.email,subject:"Récupération de votre accès EduHaïti",text:"Pour choisir un nouveau mot de passe, ouvrez ce lien dans les 15 minutes :\n"+link+"\nSi vous n’avez pas demandé cette récupération, ignorez ce message."});
      } catch {
        await env.DB.prepare(`UPDATE edu_password_reset_requests SET code_hash=NULL WHERE id=? AND used_at IS NULL`).bind(reference).run();
      }
    }
  }
  return {...generic,reference};
}
export async function listPasswordRecovery(_data, auth, env) {
  if (!await manager(env,auth)) return denied();
  const {results=[]} = await env.DB.prepare(`SELECT r.id,u.user_id,u.email,r.code_hash FROM edu_password_reset_requests r JOIN users u ON u.id=r.user_id WHERE r.used_at IS NULL AND r.expires_at>? AND u.active=1 AND u.deleted_at IS NULL ORDER BY r.created_at DESC LIMIT 100`).bind(Date.now()).all();
  return {success:true,requests:results.map(r=>({id:r.id,label:r.email||r.user_id,kind:r.code_hash?"Code délivré":"En attente"}))};
}
export async function approvePasswordRecovery(data, auth, env) {
  const v = await manager(env,auth); if (!v) return denied();
  const reference=clean(data?.reference), now=Date.now();
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  const code=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  const r=await env.DB.prepare(`UPDATE edu_password_reset_requests SET code_hash=?,approved_by=?,expires_at=?,attempts=0 WHERE id=? AND used_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM users WHERE id=edu_password_reset_requests.user_id AND active=1 AND deleted_at IS NULL)`).bind(await hashPin(code),v.id,now+ttl,reference,now).run();
  if (!r.meta?.changes) return invalid();
  await writeAudit(env.DB,{table:"users",rowId:reference,userId:v.id,op:"approve_edu_password_reset_requests",diff:{}});
  return {success:true,code};
}
export async function completePasswordRecovery(data, _auth, env) {
  const reference=clean(data?.reference), code=clean(data?.code), password=clean(data?.password);
  if (password.length<6 || password.length>128 || password==="123456") return {success:false,error:"Choisissez un mot de passe de 6 à 128 caractères différent du PIN par défaut."};
  if (!reference || !/^[a-f0-9]{64}$/i.test(code)) return invalid();
  const now=Date.now();
  const r=await env.DB.prepare(`SELECT * FROM edu_password_reset_requests WHERE id=? AND used_at IS NULL AND expires_at>? AND attempts<5 AND code_hash IS NOT NULL`).bind(reference,now).first();
  if (!r) return invalid();
  const hash=await hashPin(code);
  // Consume the code atomically before changing the password. Concurrent
  // requests cannot reuse it, including after a new code was issued.
  const used=await env.DB.prepare(`UPDATE edu_password_reset_requests SET attempts=attempts+1,used_at=CASE WHEN code_hash=? THEN ? ELSE NULL END WHERE id=? AND used_at IS NULL AND expires_at>? AND attempts<5 AND code_hash=?`).bind(hash,now,reference,now,r.code_hash).run();
  if (!used.meta?.changes || hash!==r.code_hash) return invalid();
  const user=await env.DB.prepare(`SELECT id,user_id FROM users WHERE id=? AND active=1 AND deleted_at IS NULL`).bind(r.user_id).first();
  if (!user) return invalid();
  await env.DB.prepare(`UPDATE users SET password_hash=?,reset_required=0,version=version+1,updated_at=? WHERE id=? AND active=1 AND deleted_at IS NULL`).bind(await hashPin(password),new Date(now).toISOString(),user.id).run();
  await revokeSessionsForUser(env.DB,user.user_id || user.id);
  if (user.user_id && user.user_id!==user.id) await revokeSessionsForUser(env.DB,user.id);
  await writeAudit(env.DB,{table:"users",rowId:user.id,userId:user.id,op:"password_recovered",diff:{}});
  return {success:true};
}
