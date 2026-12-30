/* FlameCadence - Route power plan: a GPX + your FTP → per-section power targets, a Garmin .fit workout and a fueling schedule */
// ---------- Plan de puissance parcours : GPX + FTP → cibles par tronçon, séance .fit Garmin et plan de ravitaillement ----------
// Les cibles sont en % de FTP : c'est le Garmin (ou l'éditeur) qui les convertit en watts avec l'FTP enregistrée
Object.assign(T, {
  tabPPlan: ["Power plan", "Plan puissance"],
  ppTitle: ["Route power plan", "Plan de puissance parcours"],
  ppHint: ["Load a GPX route: FlameCadence estimates your speed on every section, sets power targets from your FTP, builds a live-target workout for your Garmin Edge and a fueling schedule matched to the route.", "Charge un parcours GPX : FlameCadence estime ta vitesse sur chaque tronçon, fixe des cibles de puissance depuis ton FTP, construit une séance à cible live pour ton Garmin Edge et un plan de ravitaillement calé sur le parcours."],
  ppPick: ["Choose a GPX file", "Choisir un fichier GPX"],
  ppFtp: ["FTP (W)", "FTP (W)"],
  ppKg: ["Weight (kg)", "Poids (kg)"],
  ppGoal: ["Objective", "Objectif"],
  ppGoalEnd: ["Endurance ride", "Sortie endurance"],
  ppGoalSport: ["Sportive / gran fondo", "Sportive / gran fondo"],
  ppGoalRace: ["Race", "Course"],
  ppBike: ["Bike", "Vélo"],
  ppBikeRoad: ["Road", "Route"],
  ppBikeGravel: ["Gravel", "Gravel"],
  ppBikeMtb: ["MTB", "VTT"],
  ppSum: ["{0} km · {1} m D+ · planned time {2} · NP {3} W ({4} % FTP) · {5} kJ", "{0} km · {1} m D+ · temps prévu {2} · PN {3} W ({4} % FTP) · {5} kJ"],
  ppSegT: ["Route sections", "Tronçons du parcours"],
  ppHeadKm: ["Km", "Km"], ppHeadGrade: ["Grade", "Pente"], ppHeadTarget: ["Target", "Cible"], ppHeadTime: ["Time", "Temps"],
  ppFuelT: ["Fueling", "Ravitaillement"],
  ppFuelRate: ["{0} g carbs/h · {1} ml fluid/h · {2} mg sodium/h — one feed about every 20 min.", "{0} g glucides/h · {1} ml boisson/h · {2} mg sodium/h — une prise environ toutes les 20 min."],
  ppHeadAt: ["At", "À"], ppHeadTake: ["Take", "Prendre"], ppHeadCarbs: ["Carbs", "Glucides"], ppHeadDrink: ["~ Fluid", "~ Boisson"],
  ppHeadTot: ["Total: {0} g carbs over {1} feeds.", "Total : {0} g de glucides en {1} prises."],
  ppGel: ["gel", "gel"], ppBar: ["bar", "barre"], ppDrink: ["drink mix", "boisson"],
  ppBuild: ["Open in editor", "Ouvrir dans l'éditeur"],
  ppFit: ["Export Garmin workout (.fit)", "Exporter la séance Garmin (.fit)"],
  ppCopy: ["Copy fueling plan", "Copier le plan ravitaillement"],
  ppEdge: ["Send the .fit to Garmin Connect (or drop it in Garmin/Workouts on the device): your Edge then shows the live target power for each step.", "Envoie le .fit dans Garmin Connect (ou dépose-le dans Garmin/Workouts sur l'appareil) : l'Edge affiche ensuite la cible de puissance live à chaque étape."],
  ppOk: ["Route loaded: {0} km, {1} m D+, {2} sections.", "Parcours chargé : {0} km, {1} m D+, {2} tronçons."],
  ppOkBuild: ["Workout built from the route ({0} steps).", "Séance créée depuis le parcours ({0} étapes)."],
  ppNoFile: ["Could not read this GPX (needs GPS points with elevation).", "GPX illisible (il faut des points GPS avec altitude)."],
  ppMapLbl: ["Route preview", "Aperçu du parcours"],
  ppFoldMap: ["Map & elevation profile", "Carte & profil"],
  ppProLbl: ["Elevation profile (coloured by power target)", "Profil altimétrique (coloré par cible de puissance)"],
  ppFeedMk: ["Feed", "Ravitaillement"],
  ppPos: ["📍 km {0} · {1} m · {2} % · target {3} W ({4} % FTP) · at {5} · {6} to go", "📍 km {0} · {1} m · {2} % · cible {3} W ({4} % FTP) · à {5} · {6} restants"],
  ppPosHint: ["Hover the profile for details · click or drag on the profile or the map to place the position cursor.", "Survol le profil pour les détails · clique ou glisse sur le profil ou la carte pour placer le curseur de position."],
  ppGen: ["Generate", "Générer"],
  ppGenDirty: ["Parameters changed — regenerate to update the plan.", "Paramètres modifiés — régénère pour mettre à jour le plan."],
  ppCopied: ["Fueling plan copied.", "Plan de ravitaillement copié."],
  ppShort: ["Under 1 h: no carbs needed, water only.", "Moins d'1 h : pas de glucides nécessaires, seulement de l'eau."]
});
const PPLAN = { P: null, co: null, mk: null, name: "", plan: null, pos: null, mapPix: null, mapView: null, profView: null, fold: {} };
const PP_BIKE = { road: { crr: 0.004, cda: 0.32 }, gravel: { crr: 0.008, cda: 0.40 }, mtb: { crr: 0.014, cda: 0.50 } };
// base en % de FTP par pente, plafond de puissance normalisée, glucides/h selon l'objectif ; les bosses longues sont plafonnées par PP_GOAL.*.climb [minutes, % FTP]
const PP_GOAL = {
  end:   { flat: 68, desc: 45, cap: 72, carb: 60, climb: [[10, 86], [20, 80], [40, 75]] },
  sport: { flat: 72, desc: 45, cap: 80, carb: 75, climb: [[10, 90], [20, 86], [40, 82]] },
  race:  { flat: 78, desc: 50, cap: 86, carb: 90, climb: [[12, 95], [25, 90], [50, 85]] }
};
function ppPoints(xml){
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if(doc.querySelector("parsererror")) throw new Error(t("ppNoFile"));
  let pts = [...doc.getElementsByTagName("trkpt")]; if(!pts.length) pts = [...doc.getElementsByTagName("rtept")];
  const P = pts.map(e => { const el = e.getElementsByTagName("ele")[0]; return [parseFloat(e.getAttribute("lat")), parseFloat(e.getAttribute("lon")), el ? parseFloat(el.textContent) : NaN]; }).filter(p => isFinite(p[0]) && isFinite(p[1]));
  const nm = doc.getElementsByTagName("name")[0];
  PPLAN.name = nm ? nm.textContent.trim() : "";
  if(P.length < 2 || P.filter(p => isFinite(p[2])).length < P.length * 0.8) throw new Error(t("ppNoFile"));
  return P;
}
// profil : cellules de 100 m, altitude lissée (±3 cellules), pente sur 300 m
function ppCells(P){
  const R = Math.PI / 180, D = [0];
  let lastE = P.find(p => isFinite(p[2]))[2];
  P.forEach(p => { if(isFinite(p[2])) lastE = p[2]; else p[2] = lastE; });
  for(let i = 1; i < P.length; i++){
    const a = P[i - 1], b = P[i], s1 = Math.sin((b[0] - a[0]) * R / 2), s2 = Math.sin((b[1] - a[1]) * R / 2);
    D.push(D[i - 1] + 12742000 * Math.asin(Math.sqrt(s1 * s1 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * s2 * s2)));
  }
  const STEP = 100, tot = D[D.length - 1], n = Math.floor(tot / STEP);
  if(n < 8) throw new Error(t("ppNoFile"));
  const E = []; let j = 0;
  for(let k = 0; k <= n; k++){
    const d = k * STEP; while(j < D.length - 2 && D[j + 1] < d) j++;
    const L = D[j + 1] - D[j], f = L > 0 ? Math.min(1, Math.max(0, (d - D[j]) / L)) : 0; E.push(P[j][2] + (P[j + 1][2] - P[j][2]) * f);
  }
  const S = E.map((_, k) => { let s = 0, c = 0; for(let q = Math.max(0, k - 3); q <= Math.min(n, k + 3); q++){ s += E[q]; c++; } return s / c; });
  const cells = []; let gain = 0;
  for(let k = 0; k < n; k++){
    const a = S[Math.max(0, k - 1)], b = S[Math.min(n, k + 2)], g = Math.max(-18, Math.min(25, (b - a) / (3 * STEP) * 100));
    if(g > 0) gain += g * STEP / 100;
    cells.push({ km: (k + 1) * STEP / 1000, g, e: S[k], pct: 0, w: 0, v: 0, dt: 0, t: 0 });
  }
  return { cells, km: tot / 1000, gain };
}
// vitesse d'équilibre (m/s) pour une puissance donnée sur une pente : recherche dichotomique sur l'équation physique
function ppSolveV(w, g, kg, crr, cda){
  const m = kg + 9, mg = m * 9.81, P = Math.max(1, w * 0.975), sl = g / 100;
  let lo = 0.1, hi = 25;
  for(let k = 0; k < 40; k++){ const v = (lo + hi) / 2; (v * (crr * mg + 0.5 * 1.22 * cda * v * v) + mg * sl * v > P ? hi = v : lo = v); }
  return (lo + hi) / 2;
}
function ppBase(g, G){
  let p = g < -1.5 ? G.desc : g < 1 ? G.flat : g < 3 ? G.flat + 6 : g < 5 ? G.flat + 13 : g < 7 ? G.flat + 19 : G.flat + 24;
  return Math.max(40, Math.min(100, p));
}
// les bosses longues ne se tiennent pas à haute intensité : plafond selon la durée estimée de la bosse
function ppCapClimbs(cells, o, G, B){
  const climbs = []; let s = -1;
  cells.forEach((c, k) => { if(c.g >= 1.5){ if(s < 0) s = k; } else if(s >= 0){ climbs.push([s, k - 1]); s = -1; } });
  if(s >= 0) climbs.push([s, cells.length - 1]);
  climbs.forEach(([a, b]) => {
    const tc = cells.slice(a, b + 1).reduce((x, c) => x + 100 / Math.max(1.5, ppSolveV(c.pct / 100 * o.ftp, c.g, o.kg, B.crr, B.cda)), 0);
    G.climb.forEach(([mn, cap]) => { if(tc > mn * 60) cells.slice(a, b + 1).forEach(c => c.pct = Math.min(c.pct, cap)); });
  });
}
// puissance normalisée (moyennes glissantes 30 s)
function ppNP(cells){
  const smp = [];
  cells.forEach(c => { const n = Math.max(1, Math.round(c.dt / 10)); for(let k = 0; k < n; k++) smp.push(c.w); });
  const W = 3, av = []; let acc = 0;
  smp.forEach((p, i) => { acc += p; if(i >= W) acc -= smp[i - W]; av.push(acc / Math.min(W, i + 1)); });
  return Math.round(Math.pow(av.reduce((x, p) => x + Math.pow(p, 4), 0) / av.length, 0.25));
}
function ppPlan(P, o){
  const B = PP_BIKE[o.bike] || PP_BIKE.road, G = PP_GOAL[o.goal] || PP_GOAL.end;
  const prof = ppCells(P), cells = prof.cells;
  cells.forEach(c => c.pct = ppBase(c.g, G));
  let np = 0, time = 0;
  for(let it = 0; it < 5; it++){ // itérations : les plafonds de bosse et le plafond de PN dépendent des temps, qui dépendent des cibles
    ppCapClimbs(cells, o, G, B);
    time = 0;
    cells.forEach(c => {
      c.w = Math.max(1, c.pct / 100 * o.ftp);
      let v = ppSolveV(c.w, c.g, o.kg, B.crr, B.cda);
      if(c.g < -1.5) v = Math.min(v, 16); // en descente on ne roule pas plus vite que 57 km/h
      c.v = Math.max(1.5, v); c.dt = 100 / c.v; c.t = time; time += c.dt;
    });
    np = ppNP(cells);
    const rp = np / o.ftp * 100; // en % de FTP, comme G.cap et G.desc
    if(rp > G.cap + 0.5){ // trop dur pour l'objectif : on baisse tout ce qui n'est pas de la récupération
      const f = Math.max(0.75, (G.cap - G.desc) / (rp - G.desc));
      cells.forEach(c => { if(c.pct > G.desc + 2) c.pct = Math.max(40, Math.round(c.pct * f)); });
      continue;
    }
    break;
  }
  const steps = ppSteps(cells);
  const kj = Math.round(cells.reduce((x, c) => x + c.w * c.dt, 0) / 1000);
  const fuel = ppFuel(cells, time, G);
  return { cells, km: prof.km, gain: Math.round(prof.gain), time, np, kj, steps, txt: steps.map(s => "- " + Math.max(1, Math.round(s.d / 60)) + "m " + s.pct + "%").join("\n"), fuel };
}
// tronçons affichables / étapes de séance : cibles arrondies à 5 % de FTP, durées fusionnées (≥ 90 s), 150 étapes max
function ppSteps(cells, round){
  round = round || 5;
  const raw = [];
  cells.forEach(c => {
    const pct = Math.round(c.pct / round) * round;
    const l = raw[raw.length - 1];
    if(l && l.pct === pct){ l.d += c.d || c.dt; l.m += 0.1; l.gs += c.g * 0.1; l.tot += c.dt; }
    else raw.push({ pct, d: c.dt, m: 0.1, gs: c.g * 0.1, tot: c.dt });
  });
  const out = [];
  raw.forEach(s => { const l = out[out.length - 1]; if(l && s.d < 90){ l.d += s.d; l.m += s.m; l.gs += s.gs; l.tot += s.tot; } else out.push(s); });
  if(out.length > 150) return ppSteps(cells, round * 2);
  let t = 0, km = 0; out.forEach(s => { s.t = t; t += s.d; s.km0 = km; km += s.m; s.km1 = km; });
  return out;
}
// plan de ravitaillement : une prise toutes les 20 min, avec le kilomètre prévu à cet instant
function ppFuel(cells, time, G){
  const h = time / 3600;
  if(h < 1) return null;
  const carb = G.carb, fluid = h > 4 ? 750 : 600, na = 700, STEP = 20 * 60;
  const items = [["ppGel", 1], ["ppDrink", 0.8], ["ppBar", 1.2]]; // gel / boisson / barre en rotation : ~3 g/h de glucides par prise
  const perFeed = Math.round(carb / 3 * 10) / 10;
  const rows = []; let t = STEP, i = 0, k = 0, acc = 0;
  while(t < time - 300){
    while(k < cells.length - 1 && cells[k].t + cells[k].dt < t) k++;
    const it = items[i % 3];
    acc += perFeed;
    rows.push({ t, km: cells[Math.min(k, cells.length - 1)].km, g: perFeed, item: it[0], ml: Math.round(fluid / 3), acc });
    i++; t += STEP;
  }
  return { rows, carb, fluid, na, total: Math.round(acc) };
}
function ppFmt(tS){
  const s = Math.round(tS), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return (h ? h + "h" : "") + String(m).padStart(h ? 2 : 1, "0") + "m" + (h ? "" : " " + String(s % 60).padStart(2, "0") + "s");
}
function ppClock(tS){ const m = Math.round(tS / 60); return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0"); }
function ppFuelText(plan){
  if(!plan.fuel) return t("ppShort");
  const G = PP_GOAL[$("ppGoal").value] || PP_GOAL.end;
  const L = [t("ppFuelRate", plan.fuel.carb, plan.fuel.fluid, plan.fuel.na), ""];
  plan.fuel.rows.forEach(r => L.push(ppClock(r.t) + " (" + r.km.toFixed(1) + " km) — " + t(r.item, r.g) + " ~" + r.ml + " ml"));
  L.push("", t("ppHeadTot", plan.fuel.total, plan.fuel.rows.length));
  return L.join("\n");
}
// aperçu du parcours sur imagerie satellite (tuiles Esri World Imagery, même source que la carte du lecteur)
function ppMerc(lat, lon, z){ const n = 256 * Math.pow(2, z), r = lat * Math.PI / 180; return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; }
function ppMapSvg(co, W, H){
  if(!co || co.length < 2) return "";
  const q = co.map(p => ppMerc(p[0], p[1], 20)), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let z = Math.floor(20 - Math.log2(Math.max((x1 - x0) / (W - 90), (y1 - y0) / (H - 90), 1e-6))); z = Math.max(4, Math.min(17, z));
  const k = Math.pow(2, z - 20), ox = (x0 + x1) / 2 * k - W / 2, oy = (y0 + y1) / 2 * k - H / 2, n = Math.pow(2, z);
  let im = "";
  for(let ty = Math.floor(oy / 256); ty <= Math.floor((oy + H) / 256); ty++) for(let tx = Math.floor(ox / 256); tx <= Math.floor((ox + W) / 256); tx++){
    if(ty < 0 || ty >= n) continue; im += `<image href="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${((tx % n) + n) % n}" x="${(tx * 256 - ox).toFixed(1)}" y="${(ty * 256 - oy).toFixed(1)}" width="256" height="256"/>`;
  }
  const pt = q.map(p => [p[0] * k - ox, p[1] * k - oy]), d = pt.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), e = pt[pt.length - 1];
  PPLAN.mapView = { W, H };
  PPLAN.mapPix = (PPLAN.mk || []).map(m => { const q2 = ppMerc(m.lat, m.lon, 20); return { km: m.km, x: q2[0] * k - ox, y: q2[1] * k - oy }; });
  return `<div style="margin:14px 0 4px"><svg id="ppMapSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(t("ppMapLbl"))}" style="width:100%;height:auto;border-radius:10px;display:block;background:#0b1622;cursor:crosshair">${im}<path d="${d}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" style="stroke:var(--acc,#ff9d00)" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="7" fill="#ef4444" stroke="#fff" stroke-width="3"/><circle cx="${pt[0][0].toFixed(1)}" cy="${pt[0][1].toFixed(1)}" r="8" fill="#fff" style="stroke:var(--acc,#ff9d00)" stroke-width="4"/><circle id="ppMapDot" cx="${pt[0][0].toFixed(1)}" cy="${pt[0][1].toFixed(1)}" r="9" fill="#fff" stroke="#ef4444" stroke-width="4" visibility="hidden"/><text x="${W - 8}" y="${H - 8}" text-anchor="end" font-size="13" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke" font-family="sans-serif">Imagery © Esri</text></svg></div>`;
}
// profil altimétrique : tranches colorées par cible de puissance, repères de distance et points de ravitaillement
function ppProfColor(pct){ return pct <= 52 ? "#8b9bb4" : pct <= 72 ? "#38bdf8" : pct <= 86 ? "#4ade80" : "#fb923c"; }
function ppProfileSvg(p, W, H){
  const cells = p.cells; if(!cells.length) return "";
  const es = cells.map(c => c.e), eMin = Math.min(...es), eMax = Math.max(...es), pad = Math.max(10, (eMax - eMin) * 0.08);
  const lo = eMin - pad, hi = eMax + pad, kW = 44, kH = 26, w = W - kW - 14, h = H - kH - 18;
  const X = km => kW + km / p.km * w, Y = e => 10 + (1 - (e - lo) / (hi - lo)) * h;
  PPLAN.profView = { W, kW, w, h, lo, hi, km: p.km };
  const e0 = Y(cells[0].e), e1 = Y(cells[cells.length - 1].e);
  let bars = "";
  const base = (10 + h).toFixed(1);
  cells.forEach(c => {
    const x = X(c.km - 0.1).toFixed(1), eT = Y(c.e).toFixed(1);
    bars += `<path d="M${x} ${base} L${x} ${eT} L${X(c.km).toFixed(1)} ${eT} L${X(c.km).toFixed(1)} ${base} Z" fill="${ppProfColor(c.pct)}" stroke="none"/>`;
  });
  const line = cells.map((c, i) => (i ? "L" : "M") + X(c.km).toFixed(1) + " " + Y(c.e).toFixed(1)).join("");
  let axis = "";
  const stepKm = p.km > 140 ? 20 : p.km > 60 ? 10 : p.km > 25 ? 5 : 2;
  for(let km = stepKm; km < p.km - stepKm * 0.4; km += stepKm) axis += `<text x="${X(km).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mut,#8b96a5)" font-family="sans-serif">${km.toFixed(0)}</text>`;
  axis += `<text x="${(kW + w).toFixed(1)}" y="${H - 6}" text-anchor="end" font-size="11" fill="var(--mut,#8b96a5)" font-family="sans-serif">km</text>`;
  const mid = (lo + hi) / 2;
  axis += `<text x="${(kW - 6).toFixed(1)}" y="${(Y(mid) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--mut,#8b96a5)" font-family="sans-serif">${Math.round(mid)}</text>`;
  let feed = "";
  (p.fuel ? p.fuel.rows : []).forEach(r => {
    const x = X(r.km).toFixed(1);
    feed += `<g><title>${esc(t("ppFeedMk"))} ${ppClock(r.t)} · ${Math.round(r.g)} g</title><circle cx="${x}" cy="16" r="5" fill="#f59e0b" stroke="#000" stroke-opacity=".45" stroke-width="1.5"/><text x="${x}" y="9" text-anchor="middle" font-size="10" fill="var(--mut,#8b96a5)" font-family="sans-serif">${ppClock(r.t)}</text></g>`;
  });
  return `<div style="margin:14px 0 4px"><svg id="ppProfSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("ppProLbl"))}" style="width:100%;height:auto;border-radius:10px;display:block;background:var(--bg2,#141b25);cursor:crosshair">${bars}<path d="${line}" fill="none" stroke="#fff" stroke-width="1.6" stroke-opacity=".85"/><circle cx="${X(cells[0].km - 0.1).toFixed(1)}" cy="${e0.toFixed(1)}" r="3.5" fill="#fff"/><circle cx="${X(p.km).toFixed(1)}" cy="${e1.toFixed(1)}" r="4" fill="#ef4444"/>${feed}${axis}<g id="ppHovG" visibility="hidden"><line id="ppHovL" x1="0" x2="0" y1="10" y2="${(10 + h).toFixed(1)}" stroke="#fff" stroke-opacity=".6" stroke-width="1.2" stroke-dasharray="3 3"/><circle id="ppHovD" cx="0" cy="0" r="4.5" fill="#fff" stroke="#000" stroke-opacity=".4" stroke-width="1.5"/></g><g id="ppPosG" visibility="hidden"><line id="ppPosL" x1="0" x2="0" y1="10" y2="${(10 + h).toFixed(1)}" stroke="var(--acc,#ff9d00)" stroke-width="1.6"/><circle id="ppPosD" cx="0" cy="0" r="5.5" fill="var(--acc,#ff9d00)" stroke="#000" stroke-opacity=".5" stroke-width="1.5"/></g></svg><div class="hint" id="ppRO" style="margin-top:6px;min-height:1.2em">${esc(t("ppPosHint"))}</div></div>`;
}
// curseur de position : points échantillonnés (≤ 600) avec leur kilomètre cumulé, pour placer le point sur la carte
function ppSamples(P){
  const R = Math.PI / 180, s = Math.max(1, Math.ceil(P.length / 600)); let d = 0;
  const out = [{ km: 0, lat: P[0][0], lon: P[0][1] }];
  for(let i = s; i < P.length; i += s){
    const a = P[i - s], b = P[i], s1 = Math.sin((b[0] - a[0]) * R / 2), s2 = Math.sin((b[1] - a[1]) * R / 2);
    d += 12742000 * Math.asin(Math.sqrt(s1 * s1 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * s2 * s2));
    out.push({ km: d / 1000, lat: b[0], lon: b[1] });
  }
  return out;
}
const ppGet = id => document.getElementById(id); // « ppEl » existe déjà dans l’éditeur de plan : nom distinct
function ppCellAt(km){
  const cells = PPLAN.plan.cells, i = Math.max(0, Math.min(cells.length - 1, Math.round(km / 0.1) - 1));
  return cells[i];
}
function ppInfo(c){ // texte de lecture : puissance proposée, altitude, pente, horaire
  const p = PPLAN.plan;
  return t("ppPos", c.km.toFixed(1), Math.round(c.e), c.g.toFixed(1), Math.round(c.w), c.pct, ppClock(c.t), ppFmt(p.time - c.t));
}
function ppPosSet(km){
  const p = PPLAN.plan, pv = PPLAN.profView;
  if(!p || !pv || !(km >= 0) || km > p.km) return;
  PPLAN.pos = km;
  const c = ppCellAt(km), X = k => pv.kW + k / pv.km * pv.w, Y = e => 10 + (1 - (e - pv.lo) / (pv.hi - pv.lo)) * pv.h, x = X(km).toFixed(1);
  const g = ppGet("ppPosG"); if(!g) return;
  g.setAttribute("visibility", "visible");
  const l = ppGet("ppPosL"), d = ppGet("ppPosD");
  l.setAttribute("x1", x); l.setAttribute("x2", x);
  d.setAttribute("cx", x); d.setAttribute("cy", Y(c.e).toFixed(1));
  const pix = (PPLAN.mapPix || []), mv = PPLAN.mapView, dot = ppGet("ppMapDot");
  if(dot && pix.length){
    let b = pix[0], bd = 1e18;
    pix.forEach(q => { const dd = Math.abs(q.km - km); if(dd < bd){ bd = dd; b = q; } });
    dot.setAttribute("visibility", "visible");
    dot.setAttribute("cx", b.x.toFixed(1)); dot.setAttribute("cy", b.y.toFixed(1));
  }
  const ro = ppGet("ppRO"); if(ro) ro.innerHTML = esc(ppInfo(c));
}
function ppHover(km){
  const p = PPLAN.plan, pv = PPLAN.profView;
  if(!p || !pv || !(km >= 0) || km > p.km) return;
  const c = ppCellAt(km), X = k => pv.kW + k / pv.km * pv.w, Y = e => 10 + (1 - (e - pv.lo) / (pv.hi - pv.lo)) * pv.h, x = X(km).toFixed(1);
  const g = ppGet("ppHovG");
  if(g){
    g.setAttribute("visibility", "visible");
    const l = ppGet("ppHovL"), d = ppGet("ppHovD");
    l.setAttribute("x1", x); l.setAttribute("x2", x);
    d.setAttribute("cx", x); d.setAttribute("cy", Y(c.e).toFixed(1));
  }
  const ro = ppGet("ppRO"); if(ro) ro.innerHTML = esc(ppInfo(c));
}
function ppHoverEnd(){
  const g = ppGet("ppHovG"); if(g) g.setAttribute("visibility", "hidden");
  const ro = ppGet("ppRO"); if(!ro) return;
  if(PPLAN.pos != null) ppPosSet(PPLAN.pos);
  else ro.innerHTML = esc(t("ppPosHint"));
}
// câblage : survol du profil = lecture (puissance proposée…) ; clic ou glisse sur le profil ou la carte = curseur de position
function ppWire(){
  const prof = ppGet("ppProfSvg"), map = ppGet("ppMapSvg");
  const kmFromProf = e => {
    const pv = PPLAN.profView, r = prof.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * pv.W;
    return Math.max(0, Math.min(pv.km, (x - pv.kW) / pv.w * pv.km));
  };
  const kmFromMap = e => {
    const mv = PPLAN.mapView, r = map.getBoundingClientRect(), pix = PPLAN.mapPix || [];
    const x = (e.clientX - r.left) / r.width * mv.W, y = (e.clientY - r.top) / r.height * mv.H;
    let b = null, bd = 1e18;
    pix.forEach(q => { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if(d < bd){ bd = d; b = q; } });
    return b ? b.km : null;
  };
  if(prof){
    prof.addEventListener("mousemove", e => { if(e.buttons === 1) ppPosSet(kmFromProf(e)); else ppHover(kmFromProf(e)); });
    prof.addEventListener("mouseleave", ppHoverEnd);
    prof.addEventListener("click", e => ppPosSet(kmFromProf(e)));
  }
  if(map){
    const mm = e => { const km = kmFromMap(e); if(km != null && e.buttons === 1) ppPosSet(km); };
    map.addEventListener("mousemove", mm);
    map.addEventListener("click", e => { const km = kmFromMap(e); if(km != null) ppPosSet(km); });
  }
  if(PPLAN.pos != null) ppPosSet(Math.min(PPLAN.pos, PPLAN.plan.km)); // le curseur survit aux recalculs
}
function ppLoad(){
  if(!PPLAN.P) return;
  const ftp = Math.round(parseFloat(String($("ppFtp").value).replace(",", "."))), kg = Math.round(parseFloat(String($("ppKg").value).replace(",", ".")));
  if(!(ftp > 0) || !(kg > 0)) return;
  PPLAN.plan = ppPlan(PPLAN.P, { ftp, kg, goal: $("ppGoal").value, bike: $("ppBikeSel").value });
  ppRender();
}
// sections repliables (carte+profil, tronçons, ravitaillement) : l'état est gardé dans PPLAN.fold et survit aux regénérations
function ppFold(id, label, right, body){
  const open = !PPLAN.fold[id];
  return `<button type="button" id="${id}H" aria-expanded="${open}" style="display:flex;width:100%;align-items:baseline;gap:6px;background:none;border:none;border-bottom:1px solid var(--line);color:inherit;font:inherit;font-weight:600;font-size:.78rem;text-transform:uppercase;letter-spacing:.04em;color:var(--mut);padding:6px 0;cursor:pointer;margin-top:14px"><span id="${id}A" style="display:inline-block;width:12px;text-align:center;font-size:.7rem">${open ? "\u25be" : "\u25b8"}</span><span style="flex:1;text-align:left">${label}</span><span style="font-weight:400">${right || ""}</span></button><div id="${id}B"${open ? "" : " hidden"}>${body}</div>`;
}
function ppFoldWire(){
  ["ppFoldMap", "ppFoldSeg", "ppFoldFuel"].forEach(id => {
    const h = ppGet(id + "H"); if(!h) return;
    h.onclick = () => {
      PPLAN.fold[id] = !PPLAN.fold[id];
      const open = !PPLAN.fold[id];
      $(id + "B").hidden = !open; $(id + "A").textContent = open ? "\u25be" : "\u25b8";
      h.setAttribute("aria-expanded", String(open));
    };
  });
}
function ppRender(){
  const p = PPLAN.plan, box = $("ppOut");
  if(!p){ box.hidden = true; return; }
  const hr = (h, w) => `<div style="display:flex;font-size:.78rem;font-weight:600;color:var(--mut);padding:6px 0;border-bottom:1px solid var(--line);text-transform:uppercase;letter-spacing:.04em"><div style="flex:1">${h}</div><div style="text-align:right">${w || ""}</div></div>`;
  const row = (a, b, last) => `<div style="display:flex;align-items:baseline;gap:8px;padding:6px 0;${last ? "" : "border-bottom:1px solid var(--line)"}"><div style="flex:1;min-width:0">${a}</div><div style="text-align:right;white-space:nowrap">${b}</div></div>`;
  const seg = p.steps.map((s, i) => row(
    `<span>${s.km0.toFixed(1)}–${s.km1.toFixed(1)} km</span> <span class="hint">${(s.gs / s.m).toFixed(1)} %</span>`,
    `${s.pct} % · ${Math.round(s.pct / 100 * ($("ppFtp").value || 0))} W <span class="hint">${ppFmt(s.d)}</span>`, i === p.steps.length - 1)).join("");
  const fuel = !p.fuel ? `<div class="hint">${esc(t("ppShort"))}</div>` :
    `<div class="hint" style="margin:8px 0 4px">${esc(t("ppFuelRate", p.fuel.carb, p.fuel.fluid, p.fuel.na))}</div>` +
    hr(esc(t("ppHeadAt")) + " · " + esc(t("ppHeadCarbs")), esc(t("ppHeadTake")) + " / " + esc(t("ppHeadDrink"))) +
    p.fuel.rows.map((r, i) => row(`${ppClock(r.t)} <span class="hint">${r.km.toFixed(1)} km</span>`, `${esc(t(r.item, r.g))} <span class="hint">~${r.ml} ml · ${Math.round(r.acc)} g</span>`, i === p.fuel.rows.length - 1)).join("") +
    `<div class="hint" style="margin-top:8px">${esc(t("ppHeadTot", p.fuel.total, p.fuel.rows.length))}</div>`;
  box.innerHTML = `
    <div style="font-size:1.05rem;font-weight:600;margin:16px 0 6px">${esc(PPLAN.name || t("ppTitle"))}</div>
    ${ppFold("ppFoldMap", esc(t("ppFoldMap")), "", ppMapSvg(PPLAN.co, 820, 400) + ppProfileSvg(p, 820, 210))}
    <div class="hint">${esc(t("ppSum", p.km.toFixed(1), p.gain, ppFmt(p.time), p.np, Math.round(p.np / parseFloat($("ppFtp").value) * 100), p.kj))}</div>
    ${ppFold("ppFoldSeg", esc(t("ppSegT")), esc(t("ppHeadTarget")), `<div>${seg}</div>`)}
    <div style="margin-top:16px">${ppFold("ppFoldFuel", esc(t("ppFuelT")), "", fuel)}</div>
    <div class="actions" style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" id="ppBuild">${esc(t("ppBuild"))}</button>
      <button type="button" id="ppFit">${esc(t("ppFit"))}</button>
      <button type="button" id="ppCopy" class="alt">${esc(t("ppCopy"))}</button>
    </div>
    <p class="hint" style="margin-top:10px">${esc(t("ppEdge"))}</p>`;
  box.hidden = false;
  ppFoldWire();
  ppWire();
  $("ppBuild").onclick = () => {
    const steps = ppFillEditor();
    say("ppOkBuild", "ok", steps.length);
  };
  $("ppFit").onclick = () => {
    const steps = ppFillEditor();
    dlFile(expFname(".fit"), Uint8Array.from(buildFit(steps)), "application/octet-stream");
  };
  $("ppCopy").onclick = async () => {
    const txt = ppFuelText(p);
    try{ await navigator.clipboard.writeText(txt); say("ppCopied", "ok"); }
    catch(e){ say("errI", "err", errText(e)); }
  };
}
// remplit l'éditeur (comme un import GPX) : le tracé garde sa carte, la séance part en % de FTP
function ppFillEditor(){
  $("name").value = PPLAN.name || "Power plan";
  const sp = $("sport"); if([...sp.options].some(o => o.value === "VirtualRide")) sp.value = "VirtualRide";
  $("desc").value = PPLAN.plan.txt;
  $("prev").hidden = false; selLine = null; EXPL = null; setSrcAct(null); renderChart();
  const steps = parseWorkout($("desc").value, $("sport").value, curFtp());
  ROUTES.save(steps, gpxCoords(PPLAN.P));
  return steps;
}
function ppInit(){
  const f = $("ppFtp"); if(!f.value){ const v = Math.round(curFtp()); f.value = v > 0 ? v : ""; f.placeholder = "250"; }
  const k = $("ppKg"); if(!k.value){ const v = Math.round(riderKg()); k.value = v > 0 ? v : ""; k.placeholder = "70"; }
  if(PPLAN.P){ ppLoad(); ppClean(); }
}
$("ppPick").onclick = () => $("ppIn").click();
// bouton Générer : le plan n'est recalculé qu'au clic (ou à l'entrée « Entrée ») ; un paramètre modifié marque le bouton
function ppDirty(){
  const b = $("ppGen"); if(!b || !PPLAN.plan) return;
  b.style.boxShadow = "0 0 0 2px var(--acc,#ff9d00)";
  b.title = t("ppGenDirty");
}
function ppClean(){
  const b = $("ppGen"); if(!b) return;
  b.style.boxShadow = ""; b.title = "";
}
function ppGenerate(){
  if(!PPLAN.P){ $("ppIn").click(); return; } // pas encore de parcours : on propose le choix du GPX
  ppLoad(); ppClean();
}
$("ppGen").onclick = ppGenerate;
["ppFtp", "ppKg"].forEach(id => { const el = $(id); el.addEventListener("input", ppDirty); el.addEventListener("keydown", e => { if(e.key === "Enter") ppGenerate(); }); });
["ppGoal", "ppBikeSel"].forEach(id => $(id).addEventListener("change", ppDirty));
$("ppIn").onchange = async () => {
  const f = $("ppIn").files[0]; $("ppIn").value = "";
  if(!f) return;
  try{
    PPLAN.P = ppPoints(await f.text());
    PPLAN.co = gpxCoords(PPLAN.P);
    PPLAN.mk = ppSamples(PPLAN.P);
    PPLAN.pos = null;
    ppInit(); ppLoad(); ppClean();
    if(PPLAN.plan) say("ppOk", "ok", PPLAN.plan.km.toFixed(1), PPLAN.plan.gain, PPLAN.plan.steps.length);
  }catch(e){ say("ppNoFile", "err"); }
};

