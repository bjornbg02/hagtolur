/* Birtingardagatal og stýrivextir beint frá Seðlabankanum. Notað af safna.cjs. */
const MAN = ["janúar", "febrúar", "mars", "apríl", "maí", "júní", "júlí", "ágúst", "september", "október", "nóvember", "desember"];
const SLOD = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "agust", "september", "oktober", "november", "desember"];
const p2 = (n) => String(n).padStart(2, "0");
const dagur = (ms) => new Date(ms).toISOString().slice(0, 10);

async function texti(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.text();
}

/* Birtingaráætlun Hagstofunnar: { "2027-01-28": "2027-01", ... } */
function lesaDagatal(html) {
  const o = {}, re = /<td>\s*(\d{1,2})\.(\d{1,2})\.(\d{4})\s*<\/td>\s*<td>\s*Vísitala neysluverðs í (\S+) (\d{4})\s*<\/td>/g;
  let m;
  while ((m = re.exec(html))) {
    const i = MAN.indexOf(m[4]);
    if (i >= 0) o[m[3] + "-" + p2(m[2]) + "-" + p2(m[1])] = m[5] + "-" + p2(i + 1);
  }
  return o;
}
const saekjaDagatal = () => texti("https://hagstofa.is/utgafur/frettasafn/birtingaraaetlun/").then(lesaDagatal);

/* Birting dagsins ef einhver er: { teg, kl (ms), man } */
function birtingar(dagatal, nu) {
  const d = dagur(nu), ut = [];
  if (dagatal.vextir.includes(d)) ut.push({ teg: "vextir", kl: Date.parse(d + "T08:30:00Z"), dags: d });
  if (dagatal.vnv[d]) ut.push({ teg: "vnv", kl: Date.parse(d + "T09:00:00Z"), dags: d, man: dagatal.vnv[d] });
  return ut;
}
/* Er birtingin komin í gögnin? */
function komin(b, J) {
  if (b.teg === "vnv") return !!(J.cpi && J.cpi.m && J.cpi.m[J.cpi.m.length - 1] >= b.man);
  return !!(J.policy && J.policy.IS && J.policy.IS.d >= b.dags);
}

/* Meginvextir (tímaröð 17923) úr XML þjónustu Seðlabankans: [[dags, vextir], ...] */
function lesaVexti(xml) {
  const x = [], re = /<Date>(\d+)\/(\d+)\/(\d{4})[^<]*<\/Date>\s*<Value>([\d.]+)<\/Value>/g;
  let m;
  while ((m = re.exec(xml))) x.push([m[3] + "-" + p2(m[1]) + "-" + p2(m[2]), parseFloat(m[4])]);
  return x.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
/* Yfirlýsing peningastefnunefndar: "Meginvextir bankans, ..., verða því 8,00%" */
function lesaYfirlysingu(html) {
  const m = /Meginvextir bankans[^%]{0,300}?(\d{1,2},\d{1,2})\s*%/.exec(html);
  return m ? parseFloat(m[1].replace(",", ".")) : null;
}
function yfirlysing(d) {
  const [a, m, dd] = d.split("-");
  return texti("https://sedlabanki.is/frettir-og-utgefid-efni/grein/yfirlysing-peningastefnunefndar-" + +dd + "-" + SLOD[m - 1] + "-" + a).then(lesaYfirlysingu);
}
/* Sama snið og í hagtolur_lib.js: gildandi vextir, síðasti dagur, hvenær þeir tóku gildi og vextir þar á undan */
function samantekt(x) {
  const L = x[x.length - 1];
  let j = x.length - 1;
  while (j > 0 && x[j - 1][1] === L[1]) j--;
  return { v: L[1], d: L[0], since: x[j][0], pv: j > 0 ? x[j - 1][1] : null };
}
/* Tímaröðin, og að auki yfirlýsing dagsins (og síðustu daga) ef hún er komin en tímaröðin ekki */
async function vextirSI(dagatal, nu) {
  const x = lesaVexti(await texti("https://sedlabanki.is/xmltimeseries/Default.aspx?DagsFra=" + dagur(nu - 760 * 864e5) + "&TimeSeriesID=17923&Type=xml"));
  if (!x.length) throw new Error("Seðlabankinn: engir meginvextir");
  const i_dag = dagur(nu), fra = dagur(nu - 10 * 864e5);
  const dagar = [...new Set([...dagatal.vextir.filter((d) => d >= fra && d <= i_dag), i_dag])].sort();
  for (const d of dagar) {
    const L = x[x.length - 1];
    if (d < L[0] || (d === L[0] && !dagatal.vextir.includes(d))) continue;
    const v = await yfirlysing(d).catch(() => null);
    /* Á ákvörðunardegi ræður yfirlýsingin. Tímaröðin gæti sýnt gömlu vextina fram eftir morgni. */
    if (d === L[0] && (v !== null || nu < Date.parse(d + "T12:00:00Z"))) x.pop();
    if (v !== null && Math.abs(v - L[1]) <= 3) x.push([d, v]);
  }
  return samantekt(x);
}

module.exports = { lesaDagatal, saekjaDagatal, birtingar, komin, lesaVexti, lesaYfirlysingu, samantekt, vextirSI, dagur };
