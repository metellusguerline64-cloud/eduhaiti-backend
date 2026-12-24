// Shared by signup, settings and the tenant provisioner.
export function normalizeInstitutionType(value) {
  const type = String(value || "").trim().toLowerCase();
  return ["classique", "university", "vocational", "seminary", "general"].includes(type) ? type : null;
}

export function defaultInstitutionLevels(value) {
  const type = normalizeInstitutionType(value);
  if (!type) return null;
  const classic = [
    ["maternelle", ["mat_petits","mat_moyens","mat_grands","mat_k1","mat_k2","mat_k3"], ["Section des Petits","Section des Moyens","Section des Grands","K1","K2","K3"]],
    ["fondamental", Array.from({length:9}, (_,i)=>"fond_"+(i+1)+"af"), Array.from({length:9}, (_,i)=>(i+1)+"e AF")],
    ["secondaire", ["sec_ns1","sec_ns2","sec_ns3","sec_ns4"], ["NS1","NS2","NS3","NS4"]]
  ];
  const university = [
    ["uni_licence", ["uni_l1","uni_l2","uni_l3","uni_l4"], ["Licence 1","Licence 2","Licence 3","Licence 4"]],
    ["uni_master", ["uni_m1","uni_m2"], ["Master 1","Master 2"]]
  ];
  const vocational = [
    ["prof_cert", ["prof_c1","prof_c2"], ["Certificat Niveau 1","Certificat Niveau 2"]],
    ["prof_dip", ["prof_d1","prof_d2"], ["Diplôme Technique 1","Diplôme Technique 2"]]
  ];
  const groups = type === "classique" ? classic : type === "university" ? university
    : type === "vocational" || type === "seminary" ? vocational : [...classic,...university,...vocational];
  return groups.flatMap(([cycle, ids, labels]) => ids.map((id,i)=>({id,label:labels[i],cycle})));
}
