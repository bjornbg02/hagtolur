# Hagtölur, dagleg gagnasöfnun

Þessi mappa er afrit af GitHub-geymslunni sem uppfærir hagtölusíðuna á bjornberg.is.

- `safna.cjs` sækir allar tölurnar og tekur saman kaupskrá HMS eftir póstnúmerum.
- `hagtolur_lib.js` er sami gagnasafnari og síðan notar. Hann er afritaður hingað þegar `build.ps1` er keyrt.
- `timi.cjs` les birtingardagatal Hagstofunnar og sækir meginvexti beint frá Seðlabankanum (tímaröð 17923 og yfirlýsing peningastefnunefndar). BIS er allt að 9 dögum á eftir.
- `dagatal.json` geymir birtingardaga verðbólgu og stýrivaxta. Vaxtadagana þarf að færa inn einu sinni á ári; þegar þeir klárast kemur `dagatal` í `err`.
- `.github/workflows/uppfaera.yml` ræsir söfnunina oft á sólarhring, því GitHub ræsir hana oft mörgum klukkutímum of seint. Flestar keyrslur gera ekkert. Allt er sótt einu sinni á dag eftir kl. 9, og á birtingardögum bíður keyrsla fram að kl. 9.00 (verðbólga) eða 8.30 (vextir) og sækir töluna strax.
- Niðurstaðan er `docs/hagtolur.json`, sem GitHub Pages birtir. Slóðin á hana fer í `DATA_URL` í `src/sparnadur/hagtolur.html`.

Uppspretta sem svarar ekki er reynd þrisvar í viðbót (eftir 10, 30 og 60 sekúndur). Svari hún enn ekki standa tölurnar frá deginum áður og skráð er í `err` hvað náðist ekki.
Ef fimm eða fleiri uppsprettur bregðast merkir GitHub keyrsluna sem misheppnaða og sendir tölvupóst. Það sem náðist er samt vistað, en `asOf` stendur óbreytt.
