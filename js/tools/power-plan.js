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
  ppCopied: ["Fueling plan copied.", "Plan de ravitaillement copié."],
  ppShort: ["Under 1 h: no carbs needed, water only.", "Moins d'1 h : pas de glucides nécessaires, seulement de l'eau."]
});
const PPLAN = { P: null, name: "", plan: null };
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
    cells.push({ km: (k + 1) * STEP / 1000, g, pct: 0, w: 0, v: 0, dt: 0, t: 0 });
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
function ppLoad(){
  if(!PPLAN.P) return;
  const ftp = Math.round(parseFloat(String($("ppFtp").value).replace(",", "."))), kg = Math.round(parseFloat(String($("ppKg").value).replace(",", ".")));
  if(!(ftp > 0) || !(kg > 0)) return;
  PPLAN.plan = ppPlan(PPLAN.P, { ftp, kg, goal: $("ppGoal").value, bike: $("ppBikeSel").value });
  ppRender();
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
    hr(esc(t("ppFuelT"))) + `<div class="hint" style="margin:8px 0 4px">${esc(t("ppFuelRate", p.fuel.carb, p.fuel.fluid, p.fuel.na))}</div>` +
    hr(esc(t("ppHeadAt")) + " · " + esc(t("ppHeadCarbs")), esc(t("ppHeadTake")) + " / " + esc(t("ppHeadDrink"))) +
    p.fuel.rows.map((r, i) => row(`${ppClock(r.t)} <span class="hint">${r.km.toFixed(1)} km</span>`, `${esc(t(r.item, r.g))} <span class="hint">~${r.ml} ml · ${Math.round(r.acc)} g</span>`, i === p.fuel.rows.length - 1)).join("") +
    `<div class="hint" style="margin-top:8px">${esc(t("ppHeadTot", p.fuel.total, p.fuel.rows.length))}</div>`;
  box.innerHTML = `
    <div style="font-size:1.05rem;font-weight:600;margin:16px 0 6px">${esc(PPLAN.name || t("ppTitle"))}</div>
    <div class="hint">${esc(t("ppSum", p.km.toFixed(1), p.gain, ppFmt(p.time), p.np, Math.round(p.np / parseFloat($("ppFtp").value) * 100), p.kj))}</div>
    ${hr(esc(t("ppSegT")), esc(t("ppHeadTarget")))}${seg}
    <div style="margin-top:16px">${fuel}</div>
    <div class="actions" style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" id="ppBuild">${esc(t("ppBuild"))}</button>
      <button type="button" id="ppFit">${esc(t("ppFit"))}</button>
      <button type="button" id="ppCopy" class="alt">${esc(t("ppCopy"))}</button>
    </div>
    <p class="hint" style="margin-top:10px">${esc(t("ppEdge"))}</p>`;
  box.hidden = false;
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
  if(PPLAN.P) ppLoad();
}
$("ppPick").onclick = () => $("ppIn").click();
$("ppIn").onchange = async () => {
  const f = $("ppIn").files[0]; $("ppIn").value = "";
  if(!f) return;
  try{
    PPLAN.P = ppPoints(await f.text());
    ppInit(); ppLoad();
    if(PPLAN.plan) say("ppOk", "ok", PPLAN.plan.km.toFixed(1), PPLAN.plan.gain, PPLAN.plan.steps.length);
  }catch(e){ say("ppNoFile", "err"); }
};
["ppFtp", "ppKg"].forEach(id => $(id).addEventListener("input", () => { if(PPLAN.P) ppLoad(); }));
["ppGoal", "ppBikeSel"].forEach(id => $(id).addEventListener("change", () => { if(PPLAN.P) ppLoad(); }));
