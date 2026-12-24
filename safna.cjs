/* Keyrt af GitHub oft á sólarhring. Sækir allar hagtölurnar og tekur saman kaupskrá HMS eftir póstnúmerum,
   og skrifar docs/hagtolur.json sem hagtölusíðan á bjornberg.is les.
   Flestar keyrslur gera ekkert: tölurnar eru sóttar einu sinni á dag eftir kl. 9, þegar Hagstofan hefur birt.
   Á birtingardögum verðbólgu (kl. 9.00) og stýrivaxta (kl. 8.30) bíður keyrsla fram að birtingu og sækir þá strax.
   Uppspretta sem svarar ekki er reynd þrisvar í viðbót með hléi á milli.
   Ef hún svarar enn ekki eru tölurnar frá deginum áður látnar standa. */
const fs = require("fs");
const HT = require("./hagtolur_lib.js");
const T = require("./timi.cjs");
const OUT = "docs/hagtolur.json";
const HLE = [10, 30, 60];      /* sekúndur fyrir hverja endurtekningu */
const BID = 4.5 * 3600e3;      /* lengsta bið eftir birtingu (GitHub stöðvar keyrslur eftir 6 klst.) */
const LEIT = 45 * 60e3;        /* hve lengi er leitað að nýju tölunni eftir birtingu */

const bida = (s) => new Promise((r) => setTimeout(r, s * 1000));

(async () => {
  let old = {};
  try { old = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) {}
  const dagatal = JSON.parse(fs.readFileSync("dagatal.json", "utf8"));
  try { Object.assign(dagatal, sameina(dagatal, await T.saekjaDagatal())); } catch (e) { console.log("Dagatal Hagstofunnar náðist ekki, nota dagatal.json: " + e.message); }

  /* ---- á þessi keyrsla að sækja eitthvað? ---- */
  if (process.env.GITHUB_EVENT_NAME === "schedule") {
    const nu = Date.now(), oll = T.birtingar(dagatal, nu).filter((b) => !T.komin(b, old));
    const naest = oll.filter((b) => b.kl - nu < BID)[0];
    const asOf = Date.parse(old.asOf) || 0, i_dag = Date.parse(T.dagur(nu) + "T09:05:00Z");
    const daglega = nu >= i_dag ? asOf < i_dag : nu - asOf > 26 * 3600e3;
    if (!naest && !daglega) { console.log("Ekkert nýtt í vændum. Síðast sótt " + old.asOf); return; }
    if (naest) {
      if (naest.kl > nu) { console.log("Bíð eftir birtingu: " + naest.teg + " " + new Date(naest.kl).toISOString()); await bida((naest.kl - nu) / 1000 + 5); }
      const lok = Math.max(naest.kl, nu) + (nu < naest.kl + 3 * 3600e3 ? LEIT : 0);
      for (;;) {
        try {
          const J = naest.teg === "vnv" ? { cpi: await HT.parts.cpi() } : { policy: { IS: await T.vextirSI(dagatal, Date.now()) } };
          if (T.komin(naest, J)) { console.log("Komið: " + naest.teg); break; }
        } catch (e) { console.log(String(e.message || e)); }
        if (Date.now() >= lok) { console.log("Ný tala fannst ekki: " + naest.teg); break; }
        await bida(60);
      }
    }
  }

  /* ---- sækja allt ---- */
  const D = await HT.load();
  const err = D.err || {};
  delete D.err;
  let si = null;
  const saekja = async (k) => {
    if (k === "sedlabanki") si = await T.vextirSI(dagatal, Date.now());
    else D[k] = await (k === "postnr" ? HT.loadKaupskra() : HT.parts[k]());
  };
  const reyna = async (k) => {
    try { await saekja(k); delete err[k]; } catch (e) { err[k] = String((e && e.message) || e); }
  };
  await Promise.all(["postnr", "sedlabanki"].map(reyna));
  for (const s of HLE) {
    const eftir = Object.keys(err);
    if (!eftir.length) break;
    console.log("Reyni aftur eftir " + s + " sek.: " + JSON.stringify(err));
    await bida(s);
    await Promise.all(eftir.map(reyna));
  }
  const n = Object.keys(err).length;
  const out = Object.assign({}, old, D);

  /* Stýrivextir Íslands: nýjasta talan ræður. BIS er nokkra daga á eftir Seðlabankanum. */
  out.policy = Object.assign({}, out.policy);
  [old.policy && old.policy.IS, si].forEach((x) => { if (x && (!out.policy.IS || x.d >= out.policy.IS.d)) out.policy.IS = x; });

  /* Ef margar uppsprettur bregðast er það vistað sem náðist, en dagsetningin látin standa svo síðan sýnist ekki nýrri en hún er */
  if (n >= 5 && old.asOf) out.asOf = old.asOf;
  if (!dagatal.vextir.some((d) => d >= T.dagur(Date.now()))) err.dagatal = "Vantar næstu vaxtaákvörðunardaga í dagatal.json";
  out.err = err;
  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log("Uppfært " + D.asOf + (Object.keys(err).length ? ". Náðist ekki: " + JSON.stringify(err) : ". Allt náðist."));
  if (n >= 5) process.exit(1); /* margar uppsprettur bilaðar: láta GitHub merkja keyrsluna sem misheppnaða */
})();

/* Dagatal Hagstofunnar gengur fyrir þeim dögum sem eru í skránni, fyrir þá mánuði sem það nær til */
function sameina(dagatal, nytt) {
  const man = Object.values(nytt), vnv = {};
  Object.keys(dagatal.vnv).forEach((d) => { if (!man.includes(dagatal.vnv[d])) vnv[d] = dagatal.vnv[d]; });
  return { vnv: Object.assign(vnv, nytt) };
}
