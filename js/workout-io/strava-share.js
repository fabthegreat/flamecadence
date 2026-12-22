/* FlameCadence - "Export to Strava": .fit file + session picture, then Strava's upload page */
// Strava n'accepte pas l'envoi d'un fichier depuis un autre site : on télécharge le .fit et l'image, puis on ouvre la page d'envoi.
const STRAVA_UPLOAD = "https://www.strava.com/upload/select";

function sesFileName(a){
  return ((a && a.start_date_local ? String(a.start_date_local).slice(0, 10) + " " : "") + ((a && (a.name || a.type)) || "activity")).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

// Fichier FIT d'une séance : généré à partir des flux, sinon fichier d'origine (parfois compressé). Lève une erreur si aucun.
async function sesFitFile(a, id){
  const nm = sesFileName(a);
  let built = null; try{ built = await sesBuildFit(a); }catch(err){ console.warn("FIT", err); }
  if(built) return {blob: new Blob([built], {type: "application/octet-stream"}), name: nm + ".fit"};
  for(const u of ["fit-file", "file"]){
    try{
      const q = await icuRaw(`https://intervals.icu/api/v1/activity/${encodeURIComponent(id)}/${u}`);
      if(!q.ok) continue;
      const blob = await q.blob(), h = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
      return {blob, name: nm + (h[0] === 0x1f && h[1] === 0x8b ? ".fit.gz" : ".fit")};
    }catch(err){}
  }
  throw new Error("export");
}

// Image carrée 1080 × 1080 : titre, date, chiffres clés, profil coloré par zone et courbe de FC.
function sesImage(a, st, spd, ftp){
  const S = 1080, M = 72, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const g = cv.getContext("2d"), F = (px, wt) => `${wt || 400} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const txt = (s, x, y, px, wt, col) => { g.font = F(px, wt); g.fillStyle = col; g.fillText(s, x, y, S - M - x); };
  const bg = g.createLinearGradient(0, 0, 0, S); bg.addColorStop(0, "#141c24"); bg.addColorStop(1, "#0b1015");
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  const flame = g.createLinearGradient(0, 0, S, 0); flame.addColorStop(0, "#ffb300"); flame.addColorStop(1, "#ff3d2e");
  g.fillStyle = flame; g.fillRect(0, 0, S, 14);

  txt("FLAMECADENCE", M, 90, 26, 800, "#ff8a3d");
  txt(new Date(a.start_date_local).toLocaleDateString(loc(), {weekday: "long", day: "numeric", month: "long", year: "numeric"}), M, 134, 28, 400, "#98a6b3");
  // titre sur deux lignes au plus
  g.font = F(60, 800);
  const lines = [""];
  String(a.name || actT(a.type) || a.type || "").split(/\s+/).forEach(w => {
    const i = lines.length - 1, next = lines[i] ? lines[i] + " " + w : w;
    if(g.measureText(next).width <= S - 2 * M || !lines[i] || i === 1) lines[i] = next; else lines.push(w);
  });
  lines.forEach((l, i) => txt(l, M, 212 + i * 68, 60, 800, "#ffffff"));

  const K = t("sesKv").split("|"), isSpd = /Run|Swim/.test(a.type || ""), swim = /Swim/.test(a.type || ""), sa = a.average_speed;
  const num = (v, unit) => v ? Math.round(v) + unit : null;
  const ifv = a.icu_intensity;
  const stats = [
    [K[0], a.moving_time ? fmtDur(a.moving_time) : null],
    [K[1], a.distance ? (a.distance / 1000).toFixed(1) + " km" : null],
    isSpd ? [t("lPace"), sa > 0.2 ? mmss((swim ? 100 : 1000) / sa) + (swim ? " /100 m" : " /km") : null] : [K[2], num(a.icu_average_watts || a.average_watts, " W")],
    isSpd ? [t("lSpeed"), sa ? (sa * 3.6).toFixed(1) + " km/h" : null] : [K[3], num(a.icu_weighted_avg_watts, " W")],
    [K[4], ifv > 0 ? Math.round(ifv > 3 ? ifv : ifv * 100) + " %" : null],
    [K[5], num(a.icu_training_load, "")],
    [K[6], num(a.average_heartrate, " bpm")],
    [K[7], num(a.total_elevation_gain, " m")]
  ].filter(x => x[1] != null).slice(0, 6);
  stats.forEach(([k, v], i) => {
    const x = M + (i % 3) * 320, y = 370 + Math.floor(i / 3) * 120;
    g.font = F(24); g.fillStyle = "#98a6b3"; g.fillText(k, x, y, 290);
    g.font = F(50, 700); g.fillStyle = "#ffffff"; g.fillText(v, x, y + 58, 290);
  });

  // profil : puissance, sinon vitesse (course / natation), sinon FC seule
  const w = st.w || [], hr = st.hr || [], sp = spd || [];
  const main = isSpd && sp.length ? sp : w.some(v => v > 0) ? w : [];
  const byPower = main === w && ftp > 0;
  const zone = p => p < .55 ? "#8a98a5" : p < .75 ? "#3b9ae1" : p < .9 ? "#36b37e" : p < 1.05 ? "#f2c037" : p < 1.2 ? "#ff8a3d" : "#ff3d2e";
  const bins = (arr, n) => Array.from({length: n}, (_, i) => {
    const s = Math.floor(i * arr.length / n), e = Math.max(s + 1, Math.floor((i + 1) * arr.length / n));
    let sum = 0; for(let j = s; j < e; j++) sum += arr[j] || 0; return sum / (e - s);
  });
  const top = 620, base = 970, H = base - top, W = S - 2 * M;
  if(main.length){
    const v = bins(main, Math.min(156, main.length)), mx = Math.max(...v, byPower ? ftp * 1.15 : 0) || 1, bw = W / v.length;
    v.forEach((y, i) => { const h = Math.max(2, y / mx * H); g.fillStyle = byPower ? zone(y / ftp) : flame; g.fillRect(M + i * bw, base - h, Math.max(1, bw - 1.5), h); });
    if(byPower){
      const y = base - ftp / mx * H;
      g.strokeStyle = "rgba(255,255,255,.5)"; g.setLineDash([8, 8]); g.lineWidth = 2; g.beginPath(); g.moveTo(M, y); g.lineTo(M + W, y); g.stroke(); g.setLineDash([]);
      txt("FTP " + Math.round(ftp) + " W", M, y - 10, 22, 600, "#ffffff");
    }
  }
  if(hr.some(v => v > 0)){
    const v = bins(hr, Math.min(300, hr.length)), ok = v.filter(y => y > 0), lo = Math.min(...ok) * .85, hi = Math.max(...ok) * 1.03;
    g.strokeStyle = "#ff6b81"; g.lineWidth = 4; g.lineJoin = "round"; g.beginPath();
    let pen = false;
    v.forEach((y, i) => { if(!(y > 0)){ pen = false; return; } const px = M + i / Math.max(1, v.length - 1) * W, py = base - (y - lo) / (hi - lo || 1) * H; pen ? g.lineTo(px, py) : g.moveTo(px, py); pen = true; });
    g.stroke();
    txt("♥ " + Math.round(Math.max(...hr)) + " bpm max", M, 1022, 24, 600, "#ff6b81");
  }
  g.textAlign = "right"; g.font = F(24); g.fillStyle = "#98a6b3"; g.fillText(fmtDur(Math.max(w.length, hr.length, sp.length)), S - M, 1022);

  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error("image")), "image/png"));
}

async function sesStrava(a, link){
  if(link.dataset.busy) return;
  if(link.dataset.ready){ window.open(STRAVA_UPLOAD, "_blank", "noopener"); return; } // second clic si la fenêtre avait été bloquée
  const txt = link.textContent; link.dataset.busy = "1"; link.textContent = "…";
  const back = () => { link.textContent = txt; delete link.dataset.ready; };
  // l'onglet est ouvert dès le clic (après un await, le navigateur le bloquerait), puis dirigé vers Strava une fois les fichiers prêts
  const tab = window.open("", "_blank");
  if(tab){ tab.opener = null; tab.document.title = "Strava"; tab.document.body.textContent = t("stvWait"); }
  try{
    const file = await sesFitFile(a, String(a.id));
    let png = null;
    try{
      const [st, spd] = await Promise.all([cmpStreams(a.id, a), /Run|Swim/.test(a.type || "") ? sesSpeed(a.id) : null]);
      const ftp = (a.type === "VirtualRide" ? ICU.ftpIn : ICU.ftpOut) || ICU.ftpIn || ICU.ftpOut || 0;
      png = await sesImage(a, st || {}, spd, ftp);
    }catch(err){ console.warn("Strava image", err); }
    saveBlob(file.blob, file.name);
    if(png) saveBlob(png, sesFileName(a) + ".png");
    if(tab && !tab.closed){ tab.location.replace(STRAVA_UPLOAD); link.textContent = txt; }
    else{ link.textContent = t("stvOpen"); link.dataset.ready = "1"; setTimeout(back, 30000); }
  }catch(err){
    if(tab) tab.close();
    link.textContent = t("sesExpErr"); setTimeout(back, 5000);
  }
  delete link.dataset.busy;
}
