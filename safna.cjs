/* Keyrt daglega af GitHub. Sækir allar hagtölurnar og tekur saman kaupskrá HMS eftir póstnúmerum,
   og skrifar docs/hagtolur.json sem hagtölusíðan á bjornberg.is les.
   Uppspretta sem svarar ekki er reynd þrisvar í viðbót með hléi á milli.
   Ef hún svarar enn ekki eru tölurnar frá deginum áður látnar standa. */
const fs = require("fs");
const HT = require("./hagtolur_lib.js");
const OUT = "docs/hagtolur.json";
const HLE = [10, 30, 60]; /* sekúndur fyrir hverja endurtekningu */

const bida = (s) => new Promise((r) => setTimeout(r, s * 1000));

(async () => {
  let old = {};
  try { old = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) {}
  const D = await HT.load();
  const err = D.err || {};
  delete D.err;
  const saekja = (k) => (k === "postnr" ? HT.loadKaupskra() : HT.parts[k]());
  const reyna = async (k) => {
    try { D[k] = await saekja(k); delete err[k]; } catch (e) { err[k] = String((e && e.message) || e); }
  };
  await reyna("postnr");
  for (const s of HLE) {
    const eftir = Object.keys(err);
    if (!eftir.length) break;
    console.log("Reyni aftur eftir " + s + " sek.: " + JSON.stringify(err));
    await bida(s);
    await Promise.all(eftir.map(reyna));
  }
  const n = Object.keys(err).length;
  const out = Object.assign({}, old, D);
  /* Ef margar uppsprettur bregðast er það vistað sem náðist, en dagsetningin látin standa svo síðan sýnist ekki nýrri en hún er */
  if (n >= 5 && old.asOf) out.asOf = old.asOf;
  out.err = err;
  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log("Uppfært " + D.asOf + (n ? ". Náðist ekki: " + JSON.stringify(err) : ". Allt náðist."));
  if (n >= 5) process.exit(1); /* margar uppsprettur bilaðar: láta GitHub merkja keyrsluna sem misheppnaða */
})();
