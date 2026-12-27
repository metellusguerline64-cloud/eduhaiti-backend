export async function resolveAcademicHistory(db, orgId, studentId, options = {}) {
  const id=String(options.historyId||'').trim(), year=String(options.year||'').trim();
  const rows=(await db.prepare(`SELECT * FROM student_history WHERE org_id=? AND student_id=?
    ORDER BY updated_at DESC, history_id ASC`).bind(orgId,studentId).all()).results||[];
  if(id){
    const row=rows.find(r=>r.history_id===id && (!year||r.school_year===year));
    if(!row) throw new Error('Dossier scolaire incompatible avec cet élève ou cette année.');
    return row;
  }
  const candidates=rows.filter(r=>String(r.school_year||'').trim() && (!year||r.school_year===year) &&
    String(r.grade_level_id||'').trim() && !/^ALUMNI$/i.test(r.grade_level_id) &&
    ['ACTIVE','PROMOTED','CLOSED','CLOTURE','CLÔTURÉ'].includes(String(r.status).toUpperCase()));
  if(!candidates.length)return null;
  if(!year){
    const setting=await db.prepare("SELECT value FROM settings WHERE key='ACADEMIC_YEAR'").first();
    let current=String(setting?.value||'').replace(/^"|"$/g,'');
    const match=candidates.filter(r=>r.school_year===current);
    if(match.length)return match.find(r=>r.status==='ACTIVE')||match[0];
    if(new Set(candidates.map(r=>r.school_year)).size===1) return candidates.find(r=>r.status==='ACTIVE')||candidates[0];
    return null;
  }
  return candidates.find(r=>r.status==='ACTIVE')||candidates[0];
}
