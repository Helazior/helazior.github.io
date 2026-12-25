const RACINE = '/enigmes/';
const NIVEAUX = [
  null,
  { un: 'Facile', des: 'Faciles', id: 'faciles' },
  { un: 'Corsée', des: 'Corsées', id: 'corsees' },
  { un: 'Difficile', des: 'Difficiles', id: 'difficiles' },
  { un: 'Redoutable', des: 'Redoutables', id: 'redoutables' },
];

const balise = (n, plein) => `<span class="balise${plein ? ' pleine' : ''}">${n}</span>`;

const tete = (n, e, plein) =>
  `<h1 class="tete" aria-label="Énigme ${n}, ${NIVEAUX[e.niveau].un.toLowerCase()}">${balise(n, plein)} ${NIVEAUX[e.niveau].un}</h1>`;

const vers = e => `<ol class="vers">${e.vers.map(v => `<li>${v}</li>`).join('')}</ol>`;

const enigme = (n, e) => tete(n, e) + vers(e) + (e.note ? `<p class="note">${e.note}</p>` : '');

const formulaire = e => `
<form novalidate>
  <label for="r">${e.question || 'Qui suis-je\u00a0?'}</label>
  <span class="champ">
    <input id="r" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">
    <button class="ok">OK</button>
  </span>
</form>
<p class="aides">
  <button type="button" class="lien" data-aide>Indice</button>
  <button type="button" class="lien" data-reponse>Réponse</button>
  <output></output>
</p>`;

const solution = (n, e, trouvee, autre) => {
  return tete(n, e, trouvee) +
    `<p class="mot" role="heading" aria-level="2" tabindex="-1">${e.mot.replace(/\b(le|la|les|de|et)\s/gi, '$1\u00a0')}</p>` +
    `<ol class="vers">${e.vers.map((v, i) =>
      `<li><span>${v}</span>${e.sens[i] ? ` <b class="sens" style="--i:${i}">${e.sens[i]}</b>` : ''}</li>`).join('')}</ol>` +
    `<p class="suite"><button type="button" class="lien" data-partage>Partager</button>` +
    (autre ? `<a class="lien" href="${RACINE}${autre}/">Une autre</a>` : '') + `</p>`;
};

const pistes = (liste, etat) => '<h1 class="cache">Toutes les énigmes</h1>' + [1, 2, 3, 4].map(v => {
  const p = NIVEAUX[v];
  const rangs = liste.filter(([, e]) => e.niveau === v).reverse();
  const pris = rangs.filter(([n]) => etat[n] && etat[n].r === 't').length;
  return `<section class="piste n${v}" id="${p.id}">
<h2><button type="button" aria-expanded="false" aria-controls="t${v}">${p.des} <span class="compte" aria-label="${pris} sur ${rangs.length}">${pris}/${rangs.length}</span></button></h2>
<div class="tiroir"><ol id="t${v}">${rangs.map(([n, e]) => {
    const s = etat[n];
    return `<li><a href="${RACINE}${n}/">${balise(n, s && s.r === 't')} <span${s && s.r ? ' class="connu"' : ''}>${s && s.r ? e.mot : e.vers[0]}</span></a></li>`;
  }).join('')}</ol></div>
</section>`;
}).join('');

(() => {
  const DONNEES = 'eyJkZWJ1dCI6IjIwMjYtMTItMDkiLCJlbmlnbWVzIjpbeyJtb3QiOiJMYSBnbGFjZSIsIm5pdmVhdSI6MSwidmVycyI6WyJM4oCZaGl2ZXIgbeKAmcOpdGVuZCBzdXIgbGVzIMOpdGFuZ3MsIiwiTOKAmcOpdMOpIG1lIGRvbm5lIGF1eCBnb3VybWFuZHMuIiwiRW4gbW9pIHR1IHRlIGNoZXJjaGVzIGF1IHLDqXZlaWwsIiwiRXQgamUgdGUgcmVuZHMgdG9uIGV4YWN0IHBhcmVpbC4iLCJFbnRyZSBpbmNvbm51cywgaWwgZmF1dCBtZSBicmlzZXLCoDsiLCJRdWkgcmVzdGUgZGUgbW9pLCByaWVuIG5lIHBldXQgbGUgdG91Y2hlci4iXSwic2VucyI6WyJMYSBnbGFjZSBkZXMgw6l0YW5ncyIsIlVuZSBnbGFjZSDDoCBkZXV4IGJvdWxlcyIsbnVsbCwiTGEgZ2xhY2UsIGxlIG1pcm9pciIsIkJyaXNlciBsYSBnbGFjZSIsIlJlc3RlciBkZSBnbGFjZSJdLCJpbmRpY2UiOiJFbiBjb3JuZXQgb3UgZW4gcGV0aXQgcG90wqA/IiwicHJlcyI6WyJtaXJvaXIiLCJuZWlnZSIsImdlbCJdfSx7Im1vdCI6IkxlIGNhbm9uIiwibml2ZWF1IjoyLCJ2ZXJzIjpbIkVuIG1vaSwgbGVzIHZvaXggc2Ugc3VpdmVudCBzYW5zIHNlIHJhdHRyYXBlcsKgOyIsIkF1IGNvbXB0b2lyLCBvbiBtZSBsw6h2ZSBhdmFudCBkZSBtZSB2aWRlcsKgOyIsIkplIGRpY3RlIGF1eCBzY3VscHRldXJzIGxlcyByw6hnbGVzIGRlIGxhIGJlYXV0w6nCoDsiLCJNYSBib3VjaGUgY3JhY2hlIGxlIGZldSBzYW5zIGphbWFpcyBicsO7bGVyLiJdLCJzZW5zIjpbIkNoYW50ZXIgZW4gY2Fub24iLCJVbiBjYW5vbiBkZSByb3VnZSIsIkxlcyBjYW5vbnMgZGUgbGEgYmVhdXTDqSIsIkxlIGNhbm9uIGV0IHNlcyBib3VsZXRzIl0sImluZGljZSI6IkxlcyBwaXJhdGVzIGVuIGF2YWllbnQgc3VyIGNoYXF1ZSBib3JkLiIsInByZXMiOlsiZnVzaWwiLCJ2ZXJyZSJdfSx7Im1vdCI6IkxhIHBvcnTDqWUiLCJuaXZlYXUiOjMsInZlcnMiOlsiU3VyIG1lcyBjaW5xIGZpbHMgZGFuc2VudCBsZXMgYWlyc8KgOyIsIkplIG5haXMgbm9tYnJldXNlIGTigJl1bmUgc2V1bGUgbcOocmUuIiwiQXUtZGVsw6AgZGUgbW9pLCBsYSBmbMOoY2hlIGVzdCB2YWluZcKgOyIsIlRlcyBtb3RzIHNhbnMgbW9pIG5lIHZhbGVudCBwYXMgbGEgcGVpbmUuIl0sInNlbnMiOlsiTGEgcG9ydMOpZSBtdXNpY2FsZSIsIlVuZSBwb3J0w6llIGRlIGNoYXRvbnMiLCJMYSBwb3J0w6llIGTigJl1biB0aXIiLCJMYSBwb3J0w6llIGRlcyBtb3RzIl0sImluZGljZSI6IkxhIGNsw6kgZGUgc29sIHPigJlhY2Nyb2NoZSDDoCBtb2kuIiwicHJlcyI6WyJwYXJ0aXRpb24iLCJnYW1tZSJdfSx7Im1vdCI6IkxlIGNvbCIsIm5pdmVhdSI6MSwidmVycyI6WyJCbGFuYyBwb3VyIGzigJllbXBsb3nDqSwgYmxldSBwb3VyIGzigJlvdXZyaWVywqA7IiwiQ3JldXggZGUgbGEgY3LDqnRlIGV0IHNvbW1ldCBkdSBzZW50aWVywqA7IiwiTGUgdmluIG1lIHRyYXZlcnNlIHBvdXIgZ2FnbmVyIHRvbiB2ZXJyZcKgOyIsIkV0IGxlIHZpZWlsbGFyZCBtZSBicmlzZSBlbiB0b21iYW50IMOgIHRlcnJlLiJdLCJzZW5zIjpbIkNvbCBibGFuYywgY29sIGJsZXUiLCJMZSBjb2wgZGUgbW9udGFnbmUiLCJMZSBjb2wgZGUgbGEgYm91dGVpbGxlIiwiTGUgY29sIGR1IGbDqW11ciJdLCJpbmRpY2UiOiJSb3Vsw6ksIGplIHRlIHRpZW5zIGNoYXVkLiIsInByZXMiOlsiZ291bG90IiwiY291Il19LHsibW90IjoiTOKAmcWTaWwiLCJuaXZlYXUiOjQsInZlcnMiOlsiTOKAmWVtbWVudGFsIG5vdXMgcG9ydGUsIGV0IGxhIHBvbW1lIGRlIHRlcnJlLCIsIkV0IGxlIGJvdWlsbG9uIGdyYXPCoDsgYXVjdW4gbmUgc2FpdCBxdeKAmWVuIGZhaXJlLiIsIsOAIHBsdXNpZXVycywgamUgbeKAmcOpY3JpcyBzYW5zIHByZXNxdWUgcmllbiBnYXJkZXLCoDsiLCJDZSBxdeKAmW9uIG9idGllbnQgwqvCoMOgIG1vacKgwrsgbuKAmWEgamFtYWlzIHJpZW4gY2/Du3TDqS4iXSwic2VucyI6WyJMZXMgeWV1eCBkdSBmcm9tYWdlIGV0IGRlIGxhIHBhdGF0ZSIsIkxlcyB5ZXV4IGR1IGJvdWlsbG9uIiwiVW4gxZNpbCwgZGVzIHlldXgiLCLDgCBs4oCZxZNpbCJdLCJpbmRpY2UiOiJBdSBjxZN1ciBkZSBsYSB0ZW1ww6p0ZSwgamUgc3VpcyBsZSBzZXVsIGVuZHJvaXQgY2FsbWUuIiwiYWNjZXB0ZSI6WyJ5ZXV4IiwibGVzIHlldXgiXSwicHJlcyI6WyJ0cm91IiwidHJvdXMiXX0seyJtb3QiOiJMYSBjb3Vyb25uZSIsIm5pdmVhdSI6MSwidmVycyI6WyJE4oCZb3Igc3VyIGRlIHJhcmVzIGZyb250cywgZOKAmcOpcGluZXMgc3VyIHVuIHNldWwsIiwiRGUgZmxldXJzLCBq4oCZYWNjb21wYWduZSBjZXV4IHF14oCZb24gbWV0IGF1IGxpbmNldWzCoDsiLCJKZSBjb2lmZmUgY2hleiBsZSBkZW50aXN0ZSB1biB2aWV1eCByZXN0ZSBk4oCZaXZvaXJlwqA7IiwiUXVhbmQgbGEgbHVuZSBs4oCZw6l0ZWludCwgbGUgc29sZWlsIG1lIGZhaXQgdm9pci4iXSwic2VucyI6WyJMYSBjb3Vyb25uZSBkdSByb2ksIGNlbGxlIGR1IENocmlzdCIsIkxhIGNvdXJvbm5lIG1vcnR1YWlyZSIsIkxhIGNvdXJvbm5lIGRlbnRhaXJlIiwiTGEgY291cm9ubmUgc29sYWlyZSJdLCJpbmRpY2UiOiJFbiBjYXJ0b24sIGplIHZhaXMgw6AgcXVpIGEgbGEgZsOodmUuIiwicHJlcyI6WyJkaWFkZW1lIiwidGlhcmUiXX0seyJtb3QiOiJMZSBjYW5hcmQiLCJuaXZlYXUiOjIsInZlcnMiOlsiSmUgamFpbGxpcyBkdSBjbGFpcm9uIMOgIGxhIHBsYWNlIGTigJl1bmUgbm90ZcKgOyIsIkxlIGdyYW5kIGZyb2lkIHByZW5kIG1vbiBub20gbGVzIGpvdXJzIG/DuSBs4oCZb24gZ3JlbG90dGUuIiwiU3VjcmUsIGplIHBsb25nZSBhdSBub2lyIGF2YW50IGRlIGZvbmRyZSBlbiBib3VjaGXCoDsiLCJFbmNoYcOubsOpLCBsZSBtZXJjcmVkaSwgamUgZmFpcyBwb3VydGFudCBtb3VjaGUuIl0sInNlbnMiOlsiRmFpcmUgdW4gY2FuYXJkIiwiVW4gZnJvaWQgZGUgY2FuYXJkIiwiTGUgY2FuYXJkIHRyZW1ww6kgZGFucyBsZSBjYWbDqSIsIkxlIENhbmFyZCBlbmNoYcOubsOpIl0sImluZGljZSI6IlZpbGFpbiBldCBwZXRpdCwgdW4gY29udGUgbeKAmWEgY2hhbmfDqSBlbiBjeWduZS4iLCJwcmVzIjpbImxvdXAiLCJvaWUiLCJqb3VybmFsIl19LHsibW90IjoiTGEgc29tbWUiLCJuaXZlYXUiOjMsInZlcnMiOlsiTWFzY3VsaW4sIG9uIG1lIHBpcXVlIHNhbnMgbWUgYmxlc3NlcsKgOyIsIkbDqW1pbmluLCByb25kZWxldHRlLCBvbiBhaW1lIG3igJllbmNhaXNzZXIuIiwiTGEgYsOqdGUgbWUgcG9ydGUgc2FucyBzYXZvaXIgY29tcHRlcsKgOyIsIkV0IG5vdXMgbmUgcG91dm9ucyDDqnRyZSBzYW5zIG1lIHByb25vbmNlci4iXSwic2VucyI6WyJQaXF1ZXIgdW4gc29tbWUiLCJVbmUgc29tbWUgcm9uZGVsZXR0ZSIsIkxhIGLDqnRlIGRlIHNvbW1lIiwiTm91cyBzb21tZXMiXSwiaW5kaWNlIjoiRmxldXZlLCBqZSB0cmF2ZXJzZSBBbWllbnMgYXZhbnQgZGUgZ2FnbmVyIGxhIE1hbmNoZS4iLCJhY2NlcHRlIjpbImxlIHNvbW1lIiwic29tbWVzIl0sInByZXMiOlsidG90YWwiLCJhZGRpdGlvbiJdfSx7Im1vdCI6IkxlIGJvdWNob24iLCJuaXZlYXUiOjEsInZlcnMiOlsiSmUgc2F1dGUgYXUgcGxhZm9uZCBsZXMgc29pcnMgZGUgZsOqdGXCoDsiLCJTdXIgbGEgcm91dGUsIHBsdXMgamUgbeKAmWFsbG9uZ2UsIHBsdXMgdG91dCBz4oCZYXJyw6p0ZS4iLCJKZSBkYW5zZSBzdXIgbOKAmWVhdSBldCBwbG9uZ2UgcXVhbmQgw6dhIG1vcmTCoDsiLCJFdCBxdWkgbWUgcG91c3NlIHVuIHBldSB0cm9wIGxvaW4gYSB0b3J0LiJdLCJzZW5zIjpbIkxlIGJvdWNob24gZGUgY2hhbXBhZ25lIiwiVW4gYm91Y2hvbiBzdXIgbOKAmWF1dG9yb3V0ZSIsIkxlIGJvdWNob24gZHUgcMOqY2hldXIiLCJQb3Vzc2VyIGxlIGJvdWNob24gdW4gcGV1IGxvaW4iXSwiaW5kaWNlIjoiU2FucyBtb2ksIGxhIGJvdXRlaWxsZSBz4oCZw6l2ZW50ZS4iLCJwcmVzIjpbImVtYm91dGVpbGxhZ2UiLCJmbG90dGV1ciJdfSx7Im1vdCI6IkxhIHDDqmNoZSIsIm5pdmVhdSI6MiwidmVycyI6WyJRdWkgbeKAmWEgZMOocyBsZSByw6l2ZWlsIGTDqWJvcmRlIGTigJnDqW5lcmdpZcKgOyIsIkxlIGJveGV1ciBtZSBkaXN0cmlidWUgc2FucyBt4oCZYXZvaXIgY3VlaWxsaWXCoDsiLCJPbiBtZSBjb25qdWd1ZSBlbiBzaWxlbmNlIGF1IGJvcmQgZGUgbOKAmWVhdcKgOyIsIkV0IGxlIHRlaW50IHF1aSBtZSByZXNzZW1ibGUgcGFzc2UgcG91ciBsZSBwbHVzIGJlYXUuIl0sInNlbnMiOlsiQXZvaXIgbGEgcMOqY2hlIiwiTWV0dHJlIHVuZSBww6pjaGUiLCJKZSBww6pjaGUsIHR1IHDDqmNoZXMiLCJVbiB0ZWludCBkZSBww6pjaGUiXSwiaW5kaWNlIjoiUXVhbmQgdHUgcmlzLCB0dSB0ZSBsYSBmZW5kcy4iLCJwcmVzIjpbInBhdGF0ZSIsInBvaXJlIiwiYWJyaWNvdCIsImZyaXRlIl19LHsibW90IjoiTOKAmW9zIiwibml2ZWF1IjozLCJ2ZXJzIjpbIk5vdXMgw6l0aW9ucyBwbHVzIG5vbWJyZXV4IGxlIGpvdXIgb8O5IHR1IGVzIG7DqSwiLCJFdCBwb3VydGFudCwgZGVwdWlzIGxvcnMsIGF1Y3VuIG5lIHTigJlhIHF1aXR0w6kuIiwiU2V1bCwgbWEgZmluIHPigJllbnRlbmTCoDsgw6AgcGx1c2lldXJzLCBlbGxlIGZhaXQgc2lsZW5jZcKgOyIsIkxlIGNoaW1pc3RlIG3igJnDqWNyaXQgcG91ciBjZSBxdeKAmWlsIGEgZGUgcGx1cyBkZW5zZS4iXSwic2VucyI6WyIzMDAgw6AgbGEgbmFpc3NhbmNlLCAyMDYgw6AgbOKAmcOiZ2UgYWR1bHRlIiwiSWxzIHNlIHNvbnQgc291ZMOpcyIsIlVuIG9zLCBkZXMgb3MiLCJPcywgbOKAmW9zbWl1bSJdLCJpbmRpY2UiOiJMZSBjaGllbiBt4oCZZW50ZXJyZSBhdSBmb25kIGR1IGphcmRpbi4iLCJhY2NlcHRlIjpbImxlcyBvcyJdLCJwcmVzIjpbInNxdWVsZXR0ZSIsImRlbnQiLCJkZW50cyJdfSx7Im1vdCI6IlBlcnNvbm5lIiwibml2ZWF1Ijo0LCJ2ZXJzIjpbIlNldWwgamUgc3VpcyBzYW5zIGTDqWZhdXQsIHNldWwgauKAmcOpY2hhcHBlIMOgIGxhIG1vcnTCoDsiLCJNb24gbm9tIHNhdXZhIHVuIHJvaSBk4oCZdW4gYmVyZ2VyIGJpZW4gcGx1cyBmb3J0LiIsIkxhIGdyYW1tYWlyZSBlbiBhIHRyb2lzwqA7IGxhIHByZW1pw6hyZSwgY+KAmWVzdCBtb2nCoDsiLCJMZSBwbHVzIHZpcmlsIGVuIGVzdCB1bmUsIHRvdXQgY29tbWUgdG9pLiJdLCJzZW5zIjpbIlBlcnNvbm5lIG7igJllc3QgcGFyZmFpdCIsIlVseXNzZSBmYWNlIGF1IEN5Y2xvcGUiLCJMZXMgdHJvaXMgcGVyc29ubmVzIiwiVW5lIHBlcnNvbm5lIl0sImluZGljZSI6IlF1YW5kIGPigJllc3QgbW9pIHF1aSB0ZSBzb25uZSwgaW51dGlsZSBk4oCZb3V2cmlyLiIsInByZXMiOlsiZGlldSIsInVseXNzZSIsIm1vaSIsIm51bCJdfSx7Im1vdCI6IkzigJlhcmMiLCJuaXZlYXUiOjEsInZlcnMiOlsiUGx1cyBvbiBtZSB0ZW5kLCBwbHVzIGplIGZyYXBwZSBsb2luwqA7Iiwiw4AgUGFyaXMsIGRvdXplIGF2ZW51ZXMgcGFydGVudCBkZSBtZXMgcGllZHPCoDsiLCJVbmUgYmVyZ8OocmUgYSBwb3J0w6kgbW9uIG5vbSBqdXNxdeKAmWF1IGLDu2NoZXLCoDsiLCJFdCBxdWkgbeKAmWFqb3V0ZSBkZXMgY29yZGVzIG7igJllc3QgamFtYWlzIGRhbnMgbGUgYmVzb2luLiJdLCJzZW5zIjpbIkzigJlhcmMgZXQgbGEgZmzDqGNoZSIsIkzigJlBcmMgZGUgdHJpb21waGUiLCJKZWFubmUgZOKAmUFyYyIsIlBsdXNpZXVycyBjb3JkZXMgw6Agc29uIGFyYyJdLCJpbmRpY2UiOiJJbCBtZSBmYXV0IGxhIHBsdWllIGV0IGxlIHNvbGVpbCBwb3VyIGVuamFtYmVyIGxlIGNpZWwuIiwicHJlcyI6WyJmbGVjaGUiXX0seyJtb3QiOiJMYSBjaMOodnJlIiwibml2ZWF1IjoyLCJ2ZXJzIjpbIlF1aSBtZSBkZXZpZW50IHBlcmQgcGF0aWVuY2UgZXQgcmFpc29uwqA7IiwiQXUgc3RhZGUsIG9uIG1lIGNyaWUgw6AgcXVpIG1hbnF1ZSBsZSBiYWxsb27CoDsiLCJDaGF1ZCwgc3VyIHVuIHRvYXN0LCBj4oCZZXN0IGxlIG1pZWwgcXVpIG3igJlhY2NvbXBhZ25lwqA7IiwiRXQgZGFucyB1biBjb250ZSwgamUgbWV1cnMgw6AgbOKAmWF1YmUgZOKAmWF2b2lyIHRyb3AgYWltw6kgbGEgbW9udGFnbmUuIl0sInNlbnMiOlsiRGV2ZW5pciBjaMOodnJlIiwiwqvCoFF1ZWxsZSBjaMOodnJlwqAhwqDCuyIsIkxlIGNow6h2cmUgY2hhdWQiLCJMYSBjaMOodnJlIGRlIG1vbnNpZXVyIFNlZ3VpbiJdLCJpbmRpY2UiOiJFbnRyZSBsZSBjaG91IGV0IG1vaSwgaWwgZmF1dCBuZSBmw6JjaGVyIHBlcnNvbm5lLiIsImFjY2VwdGUiOlsibGUgY2jDqHZyZSJdLCJwcmVzIjpbImJvdWMiLCJicmViaXMiLCJtb3V0b24iXX0seyJtb3QiOiJMYSBzb3VyaXMiLCJuaXZlYXUiOjEsInZlcnMiOlsiSmUgcGFzc2UgbWVzIGpvdXJuw6llcyBibG90dGllIHNvdXMgdGEgbWFpbsKgOyIsIkplIHBhaWUgbGVzIGVuZmFudHMgcG91ciBjZSBxdeKAmWlscyBwZXJkZW50IGVuIGNoZW1pbsKgOyIsIkxlIHBob3RvZ3JhcGhlIG1lIHLDqWNsYW1lIGF2YW50IGTigJlhcHB1eWVywqA7IiwiRXQgbGEgbW9udGFnbmUsIMOgIGdyYW5kIGZyYWNhcywgbuKAmWEgZmFpdCBxdWUgbeKAmWVuZmFudGVyLiJdLCJzZW5zIjpbIkxhIHNvdXJpcyBk4oCZb3JkaW5hdGV1ciIsIkxhIHBldGl0ZSBzb3VyaXMiLCLCq8KgU291cmlzwqAhwqDCuyIsIkxhIG1vbnRhZ25lIGFjY291Y2hlIGTigJl1bmUgc291cmlzIl0sImluZGljZSI6IlF1YW5kIGxlIGNoYXQgc+KAmWFic2VudGUsIGPigJllc3QgbW9pIHF1aSBtw6huZSBsYSBkYW5zZS4iLCJwcmVzIjpbInJhdCIsInNvdXJpcmUiXX0seyJtb3QiOiJMZSBib25ob21tZSBkZSBuZWlnZSIsIm5pdmVhdSI6MiwidmVycyI6WyJCbGFuYyBjb21tZSB1biBsaW5nZSwgbGUgcmVnYXJkIG5vaXIsIGxhIGJvdWxlIGF1IHZlbnRyZcKgOiBvbiBsdWkgYSBmYWl0IHBvcnRlciBsZSBjaGFwZWF1IHRvdXRlIHNhIHZpZS4iLCJVbiBiZWF1IGpvdXIsIGlsIGVuIHBlcmRyYSBsYSB0w6p0ZS4iLCJFbiBhdHRlbmRhbnQsIGlsIHJlc3RlIGRlIG1hcmJyZSBldCBuZSBjb3VydCBwYXMgYXByw6hzIGNlIHF14oCZb24gbHVpIGEgbWlzIHNvdXMgbGVzIHlldXguIiwiUmVzdGUgw6Agc2F2b2lyIHPigJlpbCBlc3QgbsOpIGRlIGxhIGRlcm5pw6hyZSBwbHVpZeKApiJdLCJzZW5zIjpbIkxhIG5laWdlLCBsZSBjaGFyYm9uLCBsZSBjaGFwZWF1IiwiSWwgZm9uZCBhdSBwcmVtaWVyIGJlYXUgam91ciIsIkxhIGNhcm90dGUiLCJMYSBkZXJuacOocmUgbmVpZ2UiXSwiaW5kaWNlIjoiVG9tYsOpIGR1IGNpZWwsIG9uIGzigJlhIGhhYmlsbMOpIHBvdXIgbOKAmWhpdmVyLiIsInF1ZXN0aW9uIjoiUXVpIGVzdC1pbMKgPyIsImFjY2VwdGUiOlsiYm9uaG9tbWUiXSwicHJlcyI6WyJuZWlnZSIsInN0YXR1ZSIsImNsb3duIl19LHsibW90IjoiTGEgYsO7Y2hlIiwibml2ZWF1IjozLCJ2ZXJzIjpbIkxlIGN5Y2xpc3RlIG1lIHJhbWFzc2UgYXUgZMOpdG91ciBkdSBjaGVtaW7CoDsiLCJM4oCZw6l0dWRpYW50IG1lIGNvbmp1Z3VlIGxhIHZlaWxsZSBkZSBs4oCZZXhhbWVuwqA7IiwiUXVpIGRvcnQgY29tbWUgbW9pIG7igJllbnRlbmQgcmllbiBqdXNxdeKAmWF1IG1hdGluwqA7IiwiRXQgbOKAmW9uIG5lIG1lIGTDqWNvdXBlIHF14oCZdW4gc29pciBkZSBncmFuZCBmZXN0aW4uIl0sInNlbnMiOlsiUmFtYXNzZXIgdW5lIGLDu2NoZSIsIkLDu2NoZXIgc2VzIGNvdXJzIiwiRG9ybWlyIGNvbW1lIHVuZSBiw7tjaGUiLCJMYSBiw7tjaGUgZGUgTm/Dq2wiXSwiaW5kaWNlIjoiSmUgbWUgZG9ubmUgYXV4IGZsYW1tZXMgcG91ciBxdWUgbGEgdmVpbGzDqWUgZHVyZS4iLCJwcmVzIjpbInNvdWNoZSIsImdhbWVsbGUiLCJwZWxsZSJdfSx7Im1vdCI6IkxlIG11ciIsIm5pdmVhdSI6MiwidmVycyI6WyJMZSBseWPDqWVuIG1lIGZhaXQgcXVhbmQgc2VzIHBhcmVudHMgc29udCBjb3VjaMOpc8KgOyIsIkxlIHBpbG90ZSBkZSBjaGFzc2UgbWUgZnJhbmNoaXQgc2FucyBtZSB0b3VjaGVywqA7IiwiTGVzIGZvb3RiYWxsZXVycyBtZSBkcmVzc2VudCBlbiBtb2lucyBk4oCZdW5lIG1pbnV0ZcKgOyIsIkVuIDg5LCB0b3V0IHVuIHBldXBsZSBhIGbDqnTDqSBtYSBjaHV0ZS4iXSwic2VucyI6WyJGYWlyZSBsZSBtdXIiLCJMZSBtdXIgZHUgc29uIiwiTGUgbXVyIGTigJl1biBjb3VwIGZyYW5jIiwiTGUgbXVyIGRlIEJlcmxpbiJdLCJpbmRpY2UiOiJPbiBkaXQgcXVlIGrigJlhaSBkZXMgb3JlaWxsZXMsIGFsb3JzIHBhcmxlIG1vaW5zIGZvcnQuIiwicHJlcyI6WyJiYXJyaWVyZSIsImJhc3RpbGxlIiwiZnJvbnRpZXJlIl19LHsibW90IjoiTGUgc29saXRhaXJlIiwibml2ZWF1Ijo0LCJ2ZXJzIjpbIsOAIHNvbiBkb2lndCwgamUgcHJvdXZlIHF14oCZZWxsZSBuZSBs4oCZZXN0IHBsdXPCoDsiLCJBdSBidXJlYXUsIG9uIG1lIGpvdWUgZMOocyBxdWUgbGUgY2hlZiBhIGRpc3BhcnXCoDsiLCJEYW5zIHRvbiB2ZW50cmUsIGNlbHVpIHF1aSBs4oCZZXN0IHBhcnRhZ2UgdG91cyB0ZXMgcmVwYXPCoDsiLCJFdCBsZSBuYXZpZ2F0ZXVyIHF1aSBs4oCZZXN0IG5lIHZvaXQgcGVyc29ubmUgcGVuZGFudCBkZXMgbW9pcy4iXSwic2VucyI6WyJMZSBzb2xpdGFpcmUgZOKAmXVuZSBiYWd1ZSIsIkxlIGpldSBkdSBzb2xpdGFpcmUiLCJMZSB2ZXIgc29saXRhaXJlIiwiTGEgY291cnNlIGVuIHNvbGl0YWlyZSJdLCJpbmRpY2UiOiJMaXZyw6kgYXZlYyBXaW5kb3dzLCBq4oCZYWkgZmFpdCBwZXJkcmUgYmllbiBkZXMgaGV1cmVzLiIsInByZXMiOlsic29saXR1ZGUiLCJzZXVsIiwic2V1bGUiLCJjZWxpYmF0YWlyZSIsInZlciJdfSx7Im1vdCI6IkzigJlhbmNyZSBldCBs4oCZZW5jcmUiLCJuaXZlYXUiOjEsInZlcnMiOlsiTGUgY2FwaXRhaW5lIG1lIGpldHRlIHF1YW5kIGlsIHZldXQgc+KAmWFycsOqdGVywqA7IiwiTGUgcG91bHBlIG1lIGNyYWNoZSBxdWFuZCBpbCB2ZXV0IHPigJnDqWNoYXBwZXLCoDsiLCJMZSBzY2FuZGFsZSBtZSBmYWl0IGNvdWxlciBkYW5zIHRvdXMgbGVzIGpvdXJuYXV4wqA7IiwiRXQgbGUgbWFyaW4gbm91cyBwb3J0ZSB0b3V0ZXMgbGVzIGRldXggc291cyBsYSBwZWF1LiJdLCJzZW5zIjpbIkpldGVyIGzigJlhbmNyZSIsIkzigJllbmNyZSBkdSBwb3VscGUiLCJGYWlyZSBjb3VsZXIgZGUgbOKAmWVuY3JlIiwiTOKAmWFuY3JlIHRhdG91w6llIMOgIGzigJllbmNyZSJdLCJpbmRpY2UiOiJM4oCZdW5lIHJlbXBsaXQgdG9uIHN0eWxvLCBs4oCZYXV0cmUgZG9ydCBhdSBmb25kIGR1IHBvcnQuIiwicXVlc3Rpb24iOiJRdWkgc29tbWVzLW5vdXPCoD8iLCJub3RlIjoiRGV1eCBtb3RzLCB1biBzZXVsIHNvbi4iLCJhY2NlcHRlIjpbImFuY3JlIiwiZW5jcmUiLCJlbmNyZSBhbmNyZSIsImFuY3JlIGVuY3JlIl0sInByZXMiOlsidGF0b3VhZ2UiXX0seyJtb3QiOiJMYSBwb2NoZSIsIm5pdmVhdSI6MiwidmVycyI6WyJTb3VzIHRlcyB5ZXV4LCBqZSByYWNvbnRlIHRhIGRlcm5pw6hyZSBudWl0wqA7IiwiUXVhbmQgbOKAmWFmZmFpcmUgZXN0IGRlZGFucywgY+KAmWVzdCBxdeKAmW9uIGEgcsOpdXNzacKgOyIsIlF1aSBu4oCZeSBtZXQgcGFzIHNhIGxhbmd1ZSBkaXQgdG91dCBoYXV0IGNlIHF14oCZaWwgcGVuc2XCoDsiLCJFdCBtb24gYXJnZW50IGZ1dCBsZSBwcmVtaWVyIGRlIHRvbiBlbmZhbmNlLiJdLCJzZW5zIjpbIkxlcyBwb2NoZXMgc291cyBsZXMgeWV1eCIsIkPigJllc3QgZGFucyBsYSBwb2NoZSIsIk5lIHBhcyBhdm9pciBzYSBsYW5ndWUgZGFucyBzYSBwb2NoZSIsIkzigJlhcmdlbnQgZGUgcG9jaGUiXSwiaW5kaWNlIjoiTGUgcGV0aXQga2FuZ291cm91IHkgZmFpdCBzZXMgcHJlbWnDqHJlcyBzaWVzdGVzLiIsInByZXMiOlsiY2VybmUiLCJ2YWxpc2UiLCJzYWMiXX0seyJtb3QiOiJMZSByw6J0ZWF1Iiwibml2ZWF1IjozLCJ2ZXJzIjpbIkrigJlhaSBkZXMgZGVudHMsIG1haXMgamUgbuKAmWFpIGphbWFpcyBtb3JkdSBwZXJzb25uZcKgOyIsIkF1IGNhc2lubywgamUgcmFtYXNzZSBs4oCZYXJnZW50IHF14oCZb24gYWJhbmRvbm5lwqA7IiwiUGVyY2jDqSBzdXIgbGVzIHRvaXRzLCBq4oCZYXR0cmFwYWlzIGxlcyBub3V2ZWxsZXMgZHUgam91csKgOyIsIkV0IGzigJlvbiBtZSBwcmVuZCBlbiBwbGVpbiB2aXNhZ2UsIGF1IGphcmRpbiBjb21tZSBlbiBhbW91ci4iXSwic2VucyI6WyJMZXMgZGVudHMgZHUgcsOidGVhdSIsIkxlIHLDonRlYXUgZHUgY3JvdXBpZXIiLCJM4oCZYW50ZW5uZSByw6J0ZWF1IiwiU2UgcHJlbmRyZSB1biByw6J0ZWF1Il0sImluZGljZSI6IsOAIGxhIHBsYWdlLCBqZSB2b3lhZ2UgZGFucyBsZSBzZWF1LCBhdmVjIGxhIHBlbGxlLiIsInByZXMiOlsicGVpZ25lIiwiZm91cmNoZSIsImFudGVubmUiLCJwZWxsZSJdfSx7Im1vdCI6IkxhIG5vdGUiLCJuaXZlYXUiOjMsInZlcnMiOlsiw4lsZXbDqWUsIGplIHJhdmlzIGzigJnDqWNvbGllciBldCBkw6lzb2xlIGxlIGNsaWVudMKgOyIsIkZhdXNzZSwgamUgZmFpcyBncmltYWNlciBqdXNxdeKAmWF1IGRlcm5pZXIgcmFuZ8KgOyIsIk9uIG1lIHByZW5kIHNhbnMgbWUgdm9sZXIsIHVuIGNyYXlvbiDDoCBsYSBtYWluwqA7IiwiRXQsIGRlIHZhbmlsbGUsIGplIG1lIGRldmluZSBkYW5zIHVuIHZlcnJlIGRlIHZpbi4iXSwic2VucyI6WyJVbmUgYm9ubmUgbm90ZSwgdW5lIG5vdGUgc2Fsw6llIiwiTGEgZmF1c3NlIG5vdGUiLCJQcmVuZHJlIGRlcyBub3RlcyIsIlVuZSBub3RlIGRlIHZhbmlsbGUiXSwiaW5kaWNlIjoiw4Agc2VwdCwgbm91cyBzdWZmaXNvbnMgw6AgdG91dGVzIGxlcyBjaGFuc29ucy4iLCJwcmVzIjpbImFkZGl0aW9uIiwibW95ZW5uZSIsInByaXgiXX0seyJtb3QiOiJMZSBib2lzIiwibml2ZWF1IjozLCJ2ZXJzIjpbIk1hIGxhbmd1ZSBwYXJsZSBkZXMgaGV1cmVzIGV0IG5lIGRpdCBqYW1haXMgcmllbsKgOyIsIk1hIGd1ZXVsZSBhdHRlbmQgbGVzIGbDqnRhcmRzIGxlIGxlbmRlbWFpbiBtYXRpbsKgOyIsIkxlIGNlcmYgbWUgcGVyZCB0b3VzIGxlcyBhbnMsIGV0IGplIHJlcG91c3NlIHN1ciBzYSB0w6p0ZcKgOyIsIkV0IGzigJlvbiBtZSB0b3VjaGUgZHUgZG9pZ3QsIGRlIHBldXIgcXVlIGxhIGNoYW5jZSBz4oCZYXJyw6p0ZS4iXSwic2VucyI6WyJMYSBsYW5ndWUgZGUgYm9pcyIsIkxhIGd1ZXVsZSBkZSBib2lzIiwiTGVzIGJvaXMgZHUgY2VyZiIsIlRvdWNoZXIgZHUgYm9pcyJdLCJpbmRpY2UiOiJVbiBjaMOocXVlIGZhaXQgZGUgbW9pIG5lIHZhdXQgcmllbiDDoCBsYSBiYW5xdWUuIiwicHJlcyI6WyJhcmJyZSIsImZvcmV0IiwibG91cCJdfSx7Im1vdCI6IkxlIHLDqWdpbWUiLCJuaXZlYXUiOjMsInZlcnMiOlsiRW4gamFudmllciwgb24gbWUgY29tbWVuY2XCoDsgZW4gZsOpdnJpZXIsIG9uIG3igJlvdWJsaWXCoDsiLCJTb3VzIGxlcyB0cm9waXF1ZXMsIGplIHDDqHNlIHRyZW50ZSBraWxvcywgZXQgdGFudCBwaXPCoDsiLCJBbmNpZW4sIGrigJlhaSBwZXJkdSBsYSB0w6p0ZSBlbiBtw6ptZSB0ZW1wcyBxdWUgbGUgcm9pwqA7IiwiRXQsIMOgIHBsZWluLCBsZSBtb3RldXIgcm9uZmxlIGV0IHRvdXJuZSBncsOiY2Ugw6AgbW9pLiJdLCJzZW5zIjpbIlNlIG1ldHRyZSBhdSByw6lnaW1lIiwiTGUgcsOpZ2ltZSBkZSBiYW5hbmVzIiwiTOKAmUFuY2llbiBSw6lnaW1lIiwiw4AgcGxlaW4gcsOpZ2ltZSJdLCJpbmRpY2UiOiJTYW5zIHNlbCwgamUgc3VpcyB0cmlzdGUgw6AgdGFibGUuIiwicHJlcyI6WyJzcG9ydCIsInJlc29sdXRpb24iLCJiYW5hbmUiLCJkaWV0ZSJdfSx7Im1vdCI6IkxlIGJlYyIsIm5pdmVhdSI6NCwidmVycyI6WyJGaW4sIGplIG1lIHLDqWdhbGUgYXV4IG1laWxsZXVyZXMgdGFibGVzwqA7IiwiQ2xvdcOpLCBqZSBkZXZpZW5zIGVuZmluIHN1cHBvcnRhYmxlwqA7IiwiRGFucyBs4oCZZWF1LCBq4oCZYXR0ZW5kcyB1bmUgcsOpcG9uc2UgcXVpIG5lIHZpZW50IHBhc8KgOyIsIkV0IG1hIHByaXNlIG7igJllc3QgcGFzIGNlbGxlIGR1IGp1ZG9rYS4iXSwic2VucyI6WyJVbiBmaW4gYmVjIiwiQ2xvdWVyIGxlIGJlYyIsIlJlc3RlciBsZSBiZWMgZGFucyBs4oCZZWF1IiwiVW5lIHByaXNlIGRlIGJlYyJdLCJpbmRpY2UiOiJEZSBnYXosIGrigJnDqWNsYWlyYWlzIGxlcyBydWVzLiIsInByZXMiOlsiYm91Y2hlIiwiZ291cm1ldCIsIm5leiJdfSx7Im1vdCI6IkxhIGJvw650ZSIsIm5pdmVhdSI6MiwidmVycyI6WyJOb2lyZSwgamUgc3VpcyBvcmFuZ2UsIGV0IGzigJlvbiBtZSBjaGVyY2hlIGF1IGZvbmQgZGVzIG1lcnPCoDsiLCJEZSBudWl0LCBqZSBtZSB2aWRlIHF1YW5kIGxlIGNpZWwgZGV2aWVudCBjbGFpcsKgOyIsIlVuZSBjdXJpZXVzZSBt4oCZb3V2cml0IGV0IGxpYsOpcmEgbGVzIHBpcmVzIGVubnVpc8KgOyIsIkV0IHNpIHR1IGVzIHNhbGFyacOpLCBsYSB0aWVubmUgdGUgbm91cnJpdC4iXSwic2VucyI6WyJMYSBib8OudGUgbm9pcmUiLCJMYSBib8OudGUgZGUgbnVpdCIsIkxhIGJvw650ZSBkZSBQYW5kb3JlIiwiTGEgYm/DrnRlIG/DuSBs4oCZb24gdHJhdmFpbGxlIl0sImluZGljZSI6IsOAIGdhbnRzLCBqZSBjb250aWVucyBkZSB0b3V0LCBzYXVmIGRlcyBnYW50cy4iLCJwcmVzIjpbImNvZmZyZSIsImVudHJlcHJpc2UiLCJkaXNjb3RoZXF1ZSJdfSx7Im1vdCI6IkxhIGNoYW1icmUiLCJuaXZlYXUiOjEsInZlcnMiOlsiw4AgYWlyLCBqZSBjcsOodmXCoDsiLCJGcm9pZGUsIGplIGNvbnNlcnZlwqA7IiwiTm9pcmUsIGplIHLDqXbDqGxlwqA7IiwiROKAmWFtaXMsIG9uIG1lIHLDqXNlcnZlLiJdLCJzZW5zIjpbIkxhIGNoYW1icmUgw6AgYWlyIiwiTGEgY2hhbWJyZSBmcm9pZGUiLCJMYSBjaGFtYnJlIG5vaXJlIiwiTGEgY2hhbWJyZSBk4oCZYW1pcyJdLCJpbmRpY2UiOiJE4oCZaMO0dGVsLCBvbiBtZSByZW5kIGF2YW50IG1pZGkuIiwicHJlcyI6WyJwaWVjZSIsInNhbGxlIl19LHsibW90IjoiTGUgZmFjdGV1ciIsIm5pdmVhdSI6MywidmVycyI6WyJDaGV2YWwsIGrigJlhaSBiw6J0aSB1biBwYWxhaXMgZGUgZ2FsZXRzwqA7IiwiTGUgY2hpZW4gZGUgbGEgbWFpc29uIHLDqnZlIGRlIG1lcyBtb2xsZXRzwqA7IiwiQXUgY2luw6ltYSwgamUgc29ubmUgdG91am91cnMgZGV1eCBmb2lzwqA7IiwiRXQsIGNvbW11biwgamUgc2ltcGxpZmllIGxlcyBjYWxjdWxzLCBjcm9pcy1tb2kuIl0sInNlbnMiOlsiTGUgZmFjdGV1ciBDaGV2YWwiLCJMZSBjaGllbiBldCBsZSBmYWN0ZXVyIiwiwqvCoExlIGZhY3RldXIgc29ubmUgdG91am91cnMgZGV1eCBmb2lzwqDCuyIsIkxlIGZhY3RldXIgY29tbXVuIl0sImluZGljZSI6IkrigJlhaSBjaGFxdWUgam91ciBkZXMgbm91dmVsbGVzIHBvdXIgdG9pLCBzdXJ0b3V0IGRlcyBmYWN0dXJlcy4iLCJwcmVzIjpbInBvc3RpZXIiLCJwb3N0ZSIsImRlbm9taW5hdGV1ciJdfSx7Im1vdCI6IkxlIG7Fk3VkIiwibml2ZWF1IjoyLCJ2ZXJzIjpbIsOAIHRvbiBtb3VjaG9pciwgamUgdOKAmWVtcMOqY2hlIGTigJlvdWJsaWVywqA7IiwiRGFucyB0YSBnb3JnZSwgamUgdOKAmWVtcMOqY2hlIGRlIHBhcmxlcsKgOyIsIkRhbnMgbGEgcGxhbmNoZSwgauKAmWVtcMOqY2hlIGxhIHNjaWUgZOKAmWF2YW5jZXLCoDsiLCJFdCBwb3VydGFudCwgcGx1cyB1biBiYXRlYXUgZW4gYSwgcGx1cyBpbCBwZXV0IGZpbGVyLiJdLCJzZW5zIjpbIlVuIG7Fk3VkIGF1IG1vdWNob2lyIiwiVW4gbsWTdWQgZGFucyBsYSBnb3JnZSIsIkxlIG7Fk3VkIGR1IGJvaXMiLCJMYSB2aXRlc3NlIGVuIG7Fk3VkcyJdLCJpbmRpY2UiOiJQYXBpbGxvbiwgamUgbWUgcG9ydGUgYXV0b3VyIGR1IGNvdS4iLCJwcmVzIjpbImJvdWxlIiwiY29yZGUiLCJ2b2lsZSJdfSx7Im1vdCI6IkxhIGNhc3Nlcm9sZSIsIm5pdmVhdSI6MywidmVycyI6WyJMZSB2aWV1eCBwb2xpdGljaWVuIGVuIHRyYcOubmUgZGVycmnDqHJlIGx1acKgOyIsIlF1aSBjaGFudGUgY29tbWUgbW9pIGZhaXQgdmVuaXIgbGEgcGx1aWXCoDsiLCJMZSBtw6ljb250ZW50IG1lIHRhcGUgZGVzc3VzIHBvdXIgc2UgZmFpcmUgw6ljb3V0ZXLCoDsiLCJFdCBtYSBxdWV1ZSBzZSB0b3VybmUgdmVycyBsZSBtdXIgcXVhbmQgaWwgeSBhIHVuIGLDqWLDqS4iXSwic2VucyI6WyJUcmHDrm5lciBkZXMgY2Fzc2Vyb2xlcyIsIkNoYW50ZXIgY29tbWUgdW5lIGNhc3Nlcm9sZSIsIlVuIGNvbmNlcnQgZGUgY2Fzc2Vyb2xlcyIsIkxhIHF1ZXVlIGRlIGxhIGNhc3Nlcm9sZSJdLCJpbmRpY2UiOiJKZSBzb3JzIGR1IHBsYWNhcmQgbGVzIHNvaXJzIGRlIHDDonRlcy4iLCJwcmVzIjpbInBvZWxlIiwibWFybWl0ZSIsImdhbWVsbGUiXX0seyJtb3QiOiJMZSBtb3V0b24iLCJuaXZlYXUiOjMsInZlcnMiOlsiSmUgYmxhbmNoaXMgc3VyIGxhIG1lciBsZXMgam91cnMgZGUgZ3JhbmQgdmVudMKgOyIsIkplIGdyb3NzaXMgc291cyB0b24gbGl0LCBiYWxhecOpIHRyb3AgcmFyZW1lbnTCoDsiLCJPbiByZXZpZW50IHRvdWpvdXJzIMOgIG1vaSBhcHLDqHMgc+KAmcOqdHJlIMOpZ2Fyw6nCoDsiLCJFdCB1biBwZXRpdCBnYXLDp29uIGJsb25kIG1lIHZvdWxhaXQgZGVzc2luw6kuIl0sInNlbnMiOlsiTGVzIG1vdXRvbnMgZOKAmcOpY3VtZSIsIkxlcyBtb3V0b25zIGRlIHBvdXNzacOocmUiLCJSZXZlbm9ucyDDoCBub3MgbW91dG9ucyIsIkxlIG1vdXRvbiBkdSBQZXRpdCBQcmluY2UiXSwiaW5kaWNlIjoiRGFucyB0b24gbGl0LCBvbiBtZSBjb21wdGUgc2FucyBqYW1haXMgYXJyaXZlciBhdSBib3V0LiIsInByZXMiOlsiYnJlYmlzIiwiYWduZWF1IiwicG91c3NpZXJlIiwiZWN1bWUiXX0seyJtb3QiOiJMZSBixZN1ZiIsIm5pdmVhdSI6NCwidmVycyI6WyJVbmUgb3JndWVpbGxldXNlIMOpY2xhdGEgZOKAmWF2b2lyIHZvdWx1IG3igJnDqWdhbGVywqA7IiwiTGVzIG11c2ljaWVucyBtZSBmb250IHNhbnMgamFtYWlzIHLDqXDDqXRlcsKgOyIsIkzigJlpbXBhdGllbnQgbWUgcmVsw6hndWUgdG91am91cnMgw6AgbOKAmWFycmnDqHJlwqA7IiwiRXQgbGUgcGV0aXQgdm9sZXVyIGZpbml0IHBhciBtb2kgc2EgY2FycmnDqHJlLiJdLCJzZW5zIjpbIkxhIGdyZW5vdWlsbGUgZXQgbGUgYsWTdWYiLCJGYWlyZSB1biBixZN1ZiIsIkxhIGNoYXJydWUgYXZhbnQgbGVzIGLFk3VmcyIsIlF1aSB2b2xlIHVuIMWTdWYgdm9sZSB1biBixZN1ZiJdLCJpbmRpY2UiOiJEYW5zIGxhIGNyw6hjaGUsIGplIHNvdWZmbGUgw6AgY8O0dMOpIGRlIGzigJnDom5lLiIsInByZXMiOlsidmFjaGUiLCJ0YXVyZWF1Il19LHsibW90IjoiTOKAmcOpcG9uZ2UiLCJuaXZlYXUiOjEsInZlcnMiOlsiUXVpIG1lIGpldHRlIGFiYW5kb25uZSwgcXVpIG1lIHBhc3NlIHBhcmRvbm5lwqA7IiwiQXUgZm9uZCBkZXMgbWVycywgamUgdmlzIHNhbnMgZMOpcmFuZ2VyIHBlcnNvbm5lwqA7IiwiTOKAmWl2cm9nbmUgbeKAmWEgdG91am91cnMgcHJpc2UgcG91ciBtb2TDqGxlwqA7IiwiRXQgY2hhcXVlIHNvaXIsIHNhbnMgdW4gbW90LCBqZSBtZSB0YXBlIGxhIHZhaXNzZWxsZS4iXSwic2VucyI6WyJKZXRlciBs4oCZw6lwb25nZSwgcGFzc2VyIGzigJnDqXBvbmdlIiwiTOKAmcOpcG9uZ2UgZGUgbWVyIiwiQm9pcmUgY29tbWUgdW5lIMOpcG9uZ2UiLCJM4oCZw6lwb25nZSBkZSBs4oCZw6l2aWVyIl0sImluZGljZSI6IkVuIHBhbnRhbG9uIGNhcnLDqSwgamUgZmFpcyByaXJlIGxlcyBlbmZhbnRzLiIsInByZXMiOlsic2VydmlldHRlIiwidG9yY2hvbiJdfSx7Im1vdCI6IkxhIHBhaWxsZSIsIm5pdmVhdSI6MiwidmVycyI6WyJEYW5zIGzigJnFk2lsIGR1IHZvaXNpbiwgdHUgbWUgdm9pcyB0b3Vqb3VycyB0csOocyBiaWVuwqA7IiwiU2UgcmV0cm91dmVyIHN1ciBtb2ksIGPigJllc3QgbmUgcGx1cyBhdm9pciByaWVuwqA7IiwiVW4gY29jaG9uIHRyb3AgcHJlc3PDqSBtZSBjaG9pc2l0IHBvdXIgc2EgbWFpc29uwqA7IiwiRXQgbGEgcGx1cyBjb3VydGUgZmFpbGxpdCBtZXR0cmUgdW4gbW91c3NlIGF1IGNvdXJ0LWJvdWlsbG9uLiJdLCJzZW5zIjpbIkxhIHBhaWxsZSBkYW5zIGzigJnFk2lsIGR1IHZvaXNpbiIsIsOKdHJlIHN1ciBsYSBwYWlsbGUiLCJMYSBtYWlzb24gZGUgcGFpbGxlIiwiVGlyZXIgw6AgbGEgY291cnRlIHBhaWxsZSJdLCJpbmRpY2UiOiJEYW5zIHRvbiB2ZXJyZSwgamUgZmFpcyBtb250ZXIgbGEgZ3JlbmFkaW5lLiIsInByZXMiOlsicG91dHJlIiwiZm9pbiJdfSx7Im1vdCI6IkxlIGJldXJyZSIsIm5pdmVhdSI6MywidmVycyI6WyJRdWkgY29tcHRlIHBvdXIgbW9pIG5lIGNvbXB0ZSBwYXMgdnJhaW1lbnTCoDsiLCJOdWwgbmUgcGV1dCBt4oCZYXZvaXIgZXQgZ2FyZGVyIG1vbiBhcmdlbnTCoDsiLCJK4oCZYW3DqWxpb3JlIGxlcyBsw6lndW1lcyBjb21tZSBsZXMgZmlucyBkZSBtb2lzwqA7IiwiRXQsIG5vaXIsIGF1dG91ciBkZSBs4oCZxZNpbCwgamUgcmFwcGVsbGUgdW4gY29tYmF0LiJdLCJzZW5zIjpbIkNvbXB0ZXIgcG91ciBkdSBiZXVycmUiLCJMZSBiZXVycmUgZXQgbOKAmWFyZ2VudCBkdSBiZXVycmUiLCJEdSBiZXVycmUgZGFucyBsZXMgw6lwaW5hcmRzIiwiTOKAmcWTaWwgYXUgYmV1cnJlIG5vaXIiXSwiaW5kaWNlIjoiTGUgUGV0aXQgQ2hhcGVyb24gcm91Z2UgZW4gcG9ydGFpdCB1biBwZXRpdCBwb3QuIiwicHJlcyI6WyJjcmVtZSIsIm1hcmdhcmluZSIsImh1aWxlIl19LHsibW90IjoiTGEgamFtYmUiLCJuaXZlYXUiOjIsInZlcnMiOlsiTGUgYmF2YXJkIG1lIHRpZW50IGV0IG5lIG1lIGzDomNoZSBwbHVzwqA7IiwiTGUgZnV5YXJkIG1lIHByZW5kIMOgIHNvbiBjb3UsIMOpcGVyZHXCoDsiLCJMZSBwaXJhdGUgZW4gYSB1bmUgcXVpIHZpZW50IGRlIGxhIGZvcsOqdMKgOyIsIkV0IGNlIHF1aSBtZSBmYWl0IGJlbGxlIG7igJlhIGF1Y3VuIGludMOpcsOqdC4iXSwic2VucyI6WyJUZW5pciBsYSBqYW1iZSIsIlByZW5kcmUgc2VzIGphbWJlcyDDoCBzb24gY291IiwiTGEgamFtYmUgZGUgYm9pcyIsIsOHYSBtZSBmYWl0IHVuZSBiZWxsZSBqYW1iZSJdLCJpbmRpY2UiOiJRdWFuZCBqZSBt4oCZZW5kb3JzLCBq4oCZYWkgZGVzIGZvdXJtaXMuIiwiYWNjZXB0ZSI6WyJsZXMgamFtYmVzIl0sInByZXMiOlsicGllZCIsImJyYXMiXX0seyJtb3QiOiJMYSBjdWlsbMOocmUiLCJuaXZlYXUiOjMsInZlcnMiOlsiUGV0aXRlLCBqZSB0ZSByYW1hc3NlIHF1YW5kIHR1IGVzIGVuIG1vcmNlYXV4wqA7IiwiUXVpIHBhcmxlIGZyYW5jaGVtZW50IG7igJl5IHZhIHBhcyBhdmVjIG1vbiBkb3PCoDsiLCJE4oCZYXJnZW50LCBqZSB2aWVucyBhdSBtb25kZSBhdmVjIGxlcyBow6lyaXRpZXJzwqA7IiwiRXQgbGVzIGFtb3VyZXV4IGRvcm1lbnQgY29tbWUgbm91cywgZW1ib8OudMOpcy4iXSwic2VucyI6WyLDgCByYW1hc3NlciDDoCBsYSBwZXRpdGUgY3VpbGzDqHJlIiwiUGFzIGF2ZWMgbGUgZG9zIGRlIGxhIGN1aWxsw6hyZSIsIlVuZSBjdWlsbMOocmUgZOKAmWFyZ2VudCBkYW5zIGxhIGJvdWNoZSIsIkRvcm1pciBlbiBjdWlsbMOocmUiXSwiaW5kaWNlIjoiRGFucyB0b24gY2Fmw6ksIGplIGZhaXMgdG91cm5lciBsZSBzdWNyZS4iLCJhY2NlcHRlIjpbImxhIGN1aWxsZXIiXSwicHJlcyI6WyJmb3VyY2hldHRlIiwibG91Y2hlIl19LHsibW90IjoiTGEgcGVybGUiLCJuaXZlYXUiOjMsInZlcnMiOlsiTGUgcHJvZiBtZSBjb2xsZWN0aW9ubmUgYXUgbW9tZW50IGRlIG5vdGVywqA7IiwiSmUgbmFpcyBk4oCZdW4gZ3JhaW4gZGUgc2FibGUgcXXigJlvbiBu4oCZYSBwYXMgc3UgY2hhc3NlcsKgOyIsIlJhcmUsIGplIHN1aXMgbGEgcmVjcnVlIHF1ZSB0b3V0IHBhdHJvbiBlc3DDqHJlwqA7IiwiRXQgcXVpIG3igJllbmZpbGUgbuKAmWEgdnJhaW1lbnQgcmllbiBkZSBtaWV1eCDDoCBmYWlyZS4iXSwic2VucyI6WyJMZXMgcGVybGVzIGR1IGJhYyIsIkxhIHBlcmxlIGRlIGzigJlodcOudHJlIiwiTGEgcGVybGUgcmFyZSIsIkVuZmlsZXIgZGVzIHBlcmxlcyJdLCJpbmRpY2UiOiJM4oCZaHXDrnRyZSBtZSBnYXJkZSBwb3VyIGVsbGUuIiwicHJlcyI6WyJodWl0cmUiLCJiaWpvdSJdfSx7Im1vdCI6IkxhIHBpbmNlIiwibml2ZWF1Ijo0LCJ2ZXJzIjpbIk9uIG1lIHNlcnJlIMOgIGNlbHVpIHF14oCZb24gdmllbnQgZGUgcmVuY29udHJlcsKgOyIsIlN1ciB1biBmaWwsIGplIHRpZW5zIHTDqnRlIGF1IHZlbnQgc2FucyBqYW1haXMgdG9tYmVywqA7IiwiUXVpIHNlIGTDqXBsYWNlIMOgIG5vdXMgbuKAmWEgcGFzIGJlc29pbiBkZSBtb3RldXLCoDsiLCJFdCBsZSBjYW1icmlvbGV1ciBt4oCZYXBwZWxsZSBNb25zZWlnbmV1ci4iXSwic2VucyI6WyJTZXJyZXIgbGEgcGluY2UiLCJMYSBwaW5jZSDDoCBsaW5nZSIsIlkgYWxsZXIgw6AgcGluY2VzIiwiTGEgcGluY2UtbW9uc2VpZ25ldXIiXSwiaW5kaWNlIjoiTGUgY3JhYmUgZW4gYSBkZXV4LCBldCBpbCBz4oCZZW4gc2VydC4iLCJhY2NlcHRlIjpbImxlcyBwaW5jZXMiXSwicHJlcyI6WyJtYWluIiwicGllZCIsImNsZSJdfSx7Im1vdCI6IkxhIGZldWlsbGUiLCJuaXZlYXUiOjEsInZlcnMiOlsiVW5lIHNldWxlIHN1ZmZpdCDDoCBoYWJpbGxlciBBZGFtwqA7IiwiTWlsbGUsIGV0IGPigJllc3QgdW4gZ8OidGVhdSwgZGUgbGEgY3LDqG1lIGRlZGFuc8KgOyIsIlF1aSBlc3QgZHVyIGRlIG1vaSB0ZSBmYWl0IHBhcmxlciBwbHVzIGZvcnTCoDsiLCJFdCBj4oCZZXN0IGp1c3RlIGF2YW50IGRlIHRvbWJlciBxdWUgamUgbWUgY291dnJlIGTigJlvci4iXSwic2VucyI6WyJMYSBmZXVpbGxlIGRlIHZpZ25lIiwiTGUgbWlsbGUtZmV1aWxsZSIsIsOKdHJlIGR1ciBkZSBsYSBmZXVpbGxlIiwiTGEgZmV1aWxsZSBk4oCZYXV0b21uZSJdLCJpbmRpY2UiOiJE4oCZaW1ww7R0cywgamUgbmUgZmFpcyBwbGFpc2lyIMOgIHBlcnNvbm5lLiIsInByZXMiOlsiYXJicmUiLCJwYXBpZXIiLCJ2aWduZSJdfSx7Im1vdCI6IkxhIGRhbWUiLCJuaXZlYXUiOjIsInZlcnMiOlsiQmxhbmNoZSwgamUgaGFudGUgbGVzIHZpcmFnZXMgZXQgbGEgY2FydGUgZGVzIGRlc3NlcnRzwqA7IiwiQXUgYm91dCBkZSBzYSB0cmF2ZXJzw6llLCBsZSBwaW9uIG1lIGRldmllbnQsIHRvdXQgZmllcsKgOyIsIkRhbnMgdG9uIGpldSwgZGVycmnDqHJlIGxlIHJvaSwgamUgdGllbnMgbW9uIHJhbmfCoDsiLCJFdCwgbsO0dHJlLCBq4oCZYWkgYnLDu2zDqSB1biBzb2lyIGRlIHByaW50ZW1wcy4iXSwic2VucyI6WyJMYSBkYW1lIGJsYW5jaGUiLCJMZSBwaW9uIGRldmllbnQgZGFtZSIsIkxhIGRhbWUgZHUgamV1IGRlIGNhcnRlcyIsIk5vdHJlLURhbWUiXSwiaW5kaWNlIjoiRGUgZmVyLCBqZSBkb21pbmUgUGFyaXMgZGVwdWlzIDE4ODkuIiwicHJlcyI6WyJyZWluZSIsImZlbW1lIl19LHsibW90IjoiTGUgY291ZGUiLCJuaXZlYXUiOjMsInZlcnMiOlsiTW9uIGh1aWxlIGZhaXQgdG91dCBicmlsbGVyIGV0IG5lIHNlIHZlbmQgbnVsbGUgcGFydMKgOyIsIlF1aSBtZSBsw6h2ZSB0cm9wIHNvdXZlbnQgcmVudHJlIGVuIHppZ3phZywgZXQgdGFyZMKgOyIsIk9uIG5vdXMgc2VycmUgZW50cmUgYW1pcyBxdWFuZCBsZXMgdGVtcHMgc29udCBkdXJzwqA7IiwiRXQgbGUgdHV5YXUgZW4gZmFpdCB1biBwb3VyIGxvbmdlciBsZSBtdXIuIl0sInNlbnMiOlsiTOKAmWh1aWxlIGRlIGNvdWRlIiwiTGV2ZXIgbGUgY291ZGUiLCJTZSBzZXJyZXIgbGVzIGNvdWRlcyIsIkxlIGNvdWRlIGTigJl1biB0dXlhdSJdLCJpbmRpY2UiOiJQb3PDqSBzdXIgbGEgdGFibGUsIGplIHN1aXMgbWFsIMOpbGV2w6kuIiwicHJlcyI6WyJicmFzIiwiZ2Vub3UiLCJtYWluIl19LHsibW90IjoiTGUgYmFpbiIsIm5pdmVhdSI6MiwidmVycyI6WyJVbiBzYXZhbnQgbWUgcXVpdHRhIHRvdXQgbnUgcG91ciBjcmllciBkYW5zIGxhIHJ1ZcKgOyIsIkxlIGNhbmRpZGF0IGVuIHByZW5kIHVuIGF1IG1pbGlldSBk4oCZaW5jb25udXPCoDsiLCJNYXJpZSwgZGFucyBsZSBzaWVuLCBmYWl0IGZvbmRyZSBsZSBjaG9jb2xhdMKgOyIsIkV0IHNpIGzigJlvbiBtZSB2aWRlIHRyb3Agdml0ZSwgbGUgYsOpYsOpIHPigJllbiB2YS4iXSwic2VucyI6WyJBcmNoaW3DqGRlIGRhbnMgc29uIGJhaW4iLCJMZSBiYWluIGRlIGZvdWxlIiwiTGUgYmFpbi1tYXJpZSIsIkpldGVyIGxlIGLDqWLDqSBhdmVjIGzigJllYXUgZHUgYmFpbiJdLCJpbmRpY2UiOiJEZSBzb2xlaWwsIG9uIG1lIHByZW5kIGFsbG9uZ8OpIHN1ciBsZSBzYWJsZS4iLCJwcmVzIjpbImJhaWdub2lyZSIsImRvdWNoZSJdfSx7Im1vdCI6IkxhIGZpY2VsbGUiLCJuaXZlYXUiOjMsInZlcnMiOlsiVHJvcCBncm9zc2UsIGplIHRyYWhpcyBsZSBtZW50ZXVyIG1hbGFkcm9pdMKgOyIsIlF1aSBtZSB0aXJlIGRhbnMgbOKAmW9tYnJlIGNvbW1hbmRlIHNhbnMgcXXigJlvbiBsZSB2b2llwqA7Iiwiw4AgbGEgYm91bGFuZ2VyaWUsIGplIHN1aXMgbGEgcGx1cyBtaW5jZSBkZXMgc8WTdXJzwqA7IiwiRXQgbGVzIHZpZXV4IGR1IG3DqXRpZXIgbm91cyBjb25uYWlzc2VudCBwYXIgY8WTdXIuIl0sInNlbnMiOlsiTGEgZmljZWxsZSBlc3QgdW4gcGV1IGdyb3NzZSIsIlRpcmVyIGxlcyBmaWNlbGxlcyIsIkxhIGZpY2VsbGUsIHBldGl0ZSBiYWd1ZXR0ZSIsIkxlcyBmaWNlbGxlcyBkdSBtw6l0aWVyIl0sImluZGljZSI6IkplIHRpZW5zIGxlIHLDtHRpIGJpZW4gc2VycsOpIHBlbmRhbnQgcXXigJlpbCBjdWl0LiIsInByZXMiOlsiZmlsIiwiY29yZGUiLCJiYWd1ZXR0ZSJdfSx7Im1vdCI6IkxlIHBvaW50Iiwibml2ZWF1IjoyLCJ2ZXJzIjpbIlNldWwsIGplIG1ldHMgZmluIMOgIHRvdXTCoDsgw6AgdHJvaXMsIGplIGxhaXNzZSBlbiBzdXNwZW5zwqA7IiwiTOKAmWF1dG9tb2JpbGlzdGUgZW4gcGVyZCDDoCB2b3Vsb2lyIGdhZ25lciBkdSB0ZW1wc8KgOyIsIkF1IGPDtHTDqSwgamUgc3VycHJlbmRzIGNlbHVpIHF1aSBwYXJ0IHRyb3Agdml0ZcKgOyIsIkV0IHF1YW5kIGVsbGUgZXN0IMOgIG1vaSwgbGEgdmlhbmRlIGVzdCBqdXN0ZSBhc3NleiBjdWl0ZS4iXSwic2VucyI6WyJQb2ludCBmaW5hbCwgcG9pbnRzIGRlIHN1c3BlbnNpb24iLCJMZXMgcG9pbnRzIGR1IHBlcm1pcyIsIkxlIHBvaW50IGRlIGPDtHTDqSIsIlVuZSB2aWFuZGUgw6AgcG9pbnQiXSwiaW5kaWNlIjoiU3VyIGxlIGksIGplIHN1aXMgw6AgbWEgcGxhY2UuIiwicHJlcyI6WyJ2aXJndWxlIl19LHsibW90IjoiTGEgY2hlbmlsbGUiLCJuaXZlYXUiOjMsInZlcnMiOlsiRW4gZmluIGRlIG1hcmlhZ2UsIGplIHJlZMOpbWFycmUgZXQgY2hhY3VuIHPigJlhY2Nyb2NoZcKgOyIsIlNvdXMgbGUgY2hhciwgauKAmWF2YW5jZSBkYW5zIGxhIGJvdWUgZXQgc3VyIGxlcyByb2NoZXPCoDsiLCLDgCBsYSBmw6p0ZSBmb3JhaW5lLCBqZSB0ZSBjb3V2cmUgZXQgdHUgbmUgdm9pcyBwbHVzIHJpZW7CoDsiLCJFdCBqZSBt4oCZZW5kb3JzIGxhaWRlLCBwb3VyIG1lIHLDqXZlaWxsZXIgYmVsbGUgdW4gbWF0aW4uIl0sInNlbnMiOlsiTGEgY2hlbmlsbGUgZGVzIG1hcmlhZ2VzIiwiTGVzIGNoZW5pbGxlcyBkdSBjaGFyIiwiTGUgbWFuw6hnZSBkZSBsYSBjaGVuaWxsZSIsIkVsbGUgZGV2aWVudCBwYXBpbGxvbiJdLCJpbmRpY2UiOiJMZSBqYXJkaW5pZXIgbWUgY2hhc3NlIGRlIHNlcyBjaG91eCwgcHVpcyBt4oCZYWRtaXJlIHN1ciBzZXMgZmxldXJzLiIsInByZXMiOlsicGFwaWxsb24iXX1dfQ==';
  const { debut, enigmes } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(DONNEES), c => c.charCodeAt(0))));
  const N = enigmes.length;
  const JOUR = 864e5;
  const $ = (s, d = document) => d.querySelector(s);
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;


  /* Le calendrier : une énigme par jour, à minuit heure de Paris. */

  const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  const numero = t => Date.parse(paris.format(t) + 'T00:00:00Z') / JOUR;
  const origine = Date.parse(debut + 'T00:00:00Z') / JOUR;

  const minuit = (t, sens) => {           // prochain (1) ou dernier (-1) minuit à Paris
    const j = numero(t);
    let a = 0, b = 26 * 36e5;
    while (b - a > 400) { const m = (a + b) / 2; numero(t + sens * m) === j ? a = m : b = m; }
    return Math.round((t + sens * b) / 1e3) * 1e3;
  };

  const rang = numero(Date.now()) - origine + 1;
  const sorties = Math.min(rang, N);

  const duJour = (() => {                 // stock épuisé : les anciennes repassent, mélangées
    if (rang <= N) return rang;
    const pgcd = (a, b) => b ? pgcd(b, a % b) : a;
    let pas = 17;
    while (pgcd(pas, N) > 1) pas++;
    return ((rang - N) * pas) % N + 1;
  })();


  /* Ce que le visiteur a trouvé, gardé dans son navigateur. */

  let etat = {};
  const relire = () => { try { etat = JSON.parse(localStorage.getItem('enigmes')) || {}; } catch (e) {} };
  relire();
  const noter = (n, champs) => {
    etat[n] = { ...etat[n], ...champs };
    try { localStorage.setItem('enigmes', JSON.stringify(etat)); } catch (e) {}
  };


  /* La réponse : sans accents, sans article, singulier ou pluriel. */

  const VIDES = new Set('le la les l un une des du de d au aux et je tu suis es c est ce sont'.split(' '));
  const mots = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter(m => m && !VIDES.has(m)).map(m => m.length > 3 ? m.replace(/[sx]$/, '') : m);

  const ecart = (a, b) => {
    let l = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const m = [i];
      for (let j = 1; j <= b.length; j++) m[j] = Math.min(m[j - 1] + 1, l[j] + 1, l[j - 1] + (a[i - 1] !== b[j - 1]));
      l = m;
    }
    return l[b.length];
  };

  const juger = (e, texte) => {
    if (!texte.trim()) return null;
    const dit = mots(texte);
    const bons = [e.mot, ...(e.accepte || [])].map(m => mots(m).join(' '));
    if (bons.includes(dit.join(' ')) || dit.length < 4 && dit.some(m => bons.includes(m))) return 'oui';
    if ((e.pres || []).some(p => dit.includes(mots(p)[0]))) return 'presque';
    if (bons.some(b => b.length > 3 && ecart(b, dit.join(' ')) === 1)) return 'presque';
    return 'non';
  };


  /* Une énigme */

  const corps = document.body;
  const main = $('main');
  const bas = $('.bas');

  const autre = n => {
    const reste = [];
    for (let i = 1; i <= sorties; i++) if (i !== n && !(etat[i] && etat[i].r)) reste.push(i);
    if (!reste.length) return 0;
    const pareil = reste.filter(i => enigmes[i - 1].niveau === enigmes[n - 1].niveau);
    const choix = pareil.length ? pareil : reste;
    return choix[Math.floor(Math.random() * choix.length)];
  };



  /* Deux tons. La page est en couleur sur blanc ; son reflet, blanc sur couleur, la recouvre
     sous le niveau de l'eau. À sec ou pleine, elle se passe de reflet. */

  const page = $('.page');
  let eau = null, niveau = 0, course = 0;

  const copie = a => {
    const c = a.cloneNode(true);
    if (c.nodeType === 1) [c, ...c.querySelectorAll('[id]')].forEach(x => x.removeAttribute('id'));
    return c;
  };
  const calquer = (a, b) => {             // b redevient la copie de a, sans refaire ce qui n'a pas bougé
    if (a.nodeName !== b.nodeName) return b.replaceWith(copie(a));
    if (a.nodeType !== 1) { if (a.data !== b.data) b.data = a.data; return; }
    if (a.className !== b.className) b.className = a.className;
    if (a.style.cssText !== b.style.cssText) b.style.cssText = a.style.cssText;
    b.hidden = a.hidden;
    [...a.childNodes].forEach((x, i) => b.childNodes[i] ? calquer(x, b.childNodes[i]) : b.append(copie(x)));
    while (b.childNodes.length > a.childNodes.length) b.lastChild.remove();
  };
  const refleter = () => {
    if (!eau) return;
    calquer(page, eau.firstChild);
    const r = eau.querySelectorAll('a, button');
    page.querySelectorAll('a, button').forEach((x, i) => {
      if (!r[i]) return;
      r[i].classList.toggle('vise', x.matches(':focus-visible'));
      r[i].classList.toggle('survol', x.matches(':hover'));
    });
  };

  const teinte = () => {                  // la barre du navigateur suit le haut de la page
    const c = niveau === 1 ? getComputedStyle(corps).getPropertyValue('--c').trim() : '';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m, i) => { m.content = c || (i ? '#000' : '#fff'); });
    document.documentElement.style.background = c;
  };

  const poser = v => {                    // 0 à sec, 1 pleine
    const avant = niveau;
    niveau = v;
    corps.classList.toggle('plein', v === 1);
    if ((avant === 1) !== (v === 1)) teinte();
    if (v === 0 || v === 1) {
      if (eau) { eau.remove(); eau = null; }
      return;
    }
    if (!eau) {
      eau = document.createElement('div');
      eau.className = 'maree';
      eau.inert = true;
      eau.setAttribute('aria-hidden', 'true');
      eau.append(copie(page));
      corps.append(eau);
      refleter();
    }
    let y = (1 - v) * page.offsetHeight;
    const champ = $('#r');
    if (champ) {                          // le niveau ne s'arrête jamais en travers de la saisie
      const r = champ.getBoundingClientRect(), haut = r.top + scrollY - 6, bas = r.bottom + scrollY + 6;
      if (!course && y > haut && y < bas) y = y - haut < bas - y ? haut : bas;
      champ.classList.toggle('sous', y < (haut + bas) / 2);
    }
    eau.style.clipPath = `inset(${y.toFixed(1)}px 0 0)`;
  };

  const couler = (but, duree, courbe, delai = 0) => {
    cancelAnimationFrame(course);
    course = 0;
    if (calme) return poser(but);
    const de = niveau;
    let t0;
    const pas = t => {
      if (t0 === undefined) t0 = t + delai;
      const p = Math.min(1, Math.max(0, (t - t0) / duree));
      course = p < 1 ? requestAnimationFrame(pas) : 0;
      poser(p < 1 ? de + (but - de) * courbe(p) : but);
    };
    course = requestAnimationFrame(pas);
  };
  const monter = p => 1 - (1 - p) ** 3;
  const descendre = p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;

  const surveiller = () => {
    new MutationObserver(() => { refleter(); poser(niveau); })
      .observe(page, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    ['focusin', 'focusout', 'pointerover', 'pointerout'].forEach(t => page.addEventListener(t, () => requestAnimationFrame(refleter)));
    addEventListener('resize', () => poser(niveau));
    document.fonts.ready.then(() => poser(niveau));
  };


  const jouer = n => {
    const e = enigmes[n - 1];
    const aujourdhui = n === duJour;
    const fin = minuit(Date.now(), 1), depuis = minuit(Date.now(), -1);
    const reste = () => Math.max(0, (fin - Date.now()) / (fin - depuis));

    corps.className = `jeu n${e.niveau}`;
    if (!aujourdhui) $('.haut a:last-child').href = `${RACINE}toutes/#${NIVEAUX[e.niveau].id}`;
    surveiller();

    const ajuster = () => {               // le mot prend toute la largeur
      const mot = $('.mot');
      if (!mot) return;
      mot.style.fontSize = '100px';
      mot.style.display = 'inline-block';
      mot.style.width = 'min-content';
      const large = mot.scrollWidth;
      mot.style.display = mot.style.width = '';
      mot.style.fontSize = Math.min(main.clientWidth / large * 98, 176, innerHeight * .2) + 'px';
    };

    const montrer = anime => {
      const s = etat[n];
      main.innerHTML = solution(n, e, s.r === 't', autre(n));
      main.className = 'fini' + (anime ? ' vient' : '');
      ajuster();
      document.fonts.ready.then(ajuster);
      onresize = ajuster;
      $('[data-partage]').onclick = partager;
    };

    const partager = async ({ currentTarget: b }) => {
      const s = etat[n];
      const comment = s.r !== 't' ? '' : s.i ? ', trouvée avec l’indice' : s.e ? `, trouvée en ${s.e + 1} essais` : ', trouvée du premier coup';
      const text = `Énigme ${n}${comment}`, url = `https://helazior.com${RACINE}${n}/`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ text, url }); } catch (err) {}
        return;
      }
      try { await navigator.clipboard.writeText(`${text}\n${url}`); b.textContent = 'Copié'; }
      catch (err) { prompt('', url); }
      setTimeout(() => { b.textContent = 'Partager'; }, 1800);
    };

    const finir = r => {
      noter(n, { r });
      document.activeElement && document.activeElement.blur();
      corps.classList.add('part');
      couler(r === 't' ? 1 : 0, 900, monter);
      setTimeout(() => {
        montrer(!calme);
        scrollTo(0, 0);
        corps.classList.remove('part');
        $('.mot').focus({ preventScroll: true });
      }, calme ? 0 : 380);
    };

    if (etat[n] && etat[n].r) {
      poser(etat[n].r === 't' ? 1 : 0);
      montrer(false);
    } else {
      main.innerHTML = enigme(n, e) + formulaire(e);
      const form = $('form'), champ = $('#r'), dit = $('output');

      const aider = () => {
        $('[data-aide]').hidden = true;
        $('.vers').insertAdjacentHTML('beforeend', `<li class="aide">${e.indice}</li>`);
      };
      if (etat[n] && etat[n].i) { aider(); $('.aide').style.animation = 'none'; }
      $('[data-aide]').onclick = () => { aider(); noter(n, { i: 1 }); };

      const rep = $('[data-reponse]');
      rep.onclick = () => {
        if (rep.dataset.sur) return finir('d');
        rep.dataset.sur = 1; rep.textContent = 'Sûr\u00a0?';
        setTimeout(() => { delete rep.dataset.sur; rep.textContent = 'Réponse'; }, 3000);
      };

      form.onsubmit = ev => {
        ev.preventDefault();
        const v = juger(e, champ.value);
        if (!v) return champ.focus();
        if (v === 'oui') return finir('t');
        noter(n, { e: ((etat[n] && etat[n].e) || 0) + 1 });
        dit.textContent = v === 'presque' ? 'Presque.' : 'Non.';
        form.classList.remove('non'); void form.offsetWidth; form.classList.add('non');
        champ.select();
      };
      champ.oninput = () => { dit.textContent = ''; };
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) champ.focus({ preventScroll: true });

      if (aujourdhui) {
        let vu; try { vu = sessionStorage.getItem('vu'); sessionStorage.setItem('vu', rang); } catch (err) {}
        if (vu === String(rang) || calme) poser(reste());
        else { poser(1); couler(reste(), 1500, descendre, 250); }
      }
    }

    const voisines = (n > 1 ? `<a href="${RACINE}${n - 1}/" aria-label="Énigme ${n - 1}">${balise(n - 1, etat[n - 1] && etat[n - 1].r === 't')}</a>` : '') +
      (n < sorties ? `<a href="${RACINE}${n + 1}/" aria-label="Énigme ${n + 1}">${balise(n + 1, etat[n + 1] && etat[n + 1].r === 't')}</a>` : '');
    bas.innerHTML = (aujourdhui ? '<span class="delai"></span>' : '') + `<nav>${voisines}</nav>`;

    if (!aujourdhui) return;
    const battre = () => {
      const s = Math.ceil((fin - Date.now()) / 6e4);
      if (s <= 0) {
        const champ = $('#r');
        if (!champ || !champ.value) return location.replace(RACINE);
        $('.delai').innerHTML = `<a class="lien" href="${RACINE}">Nouvelle énigme</a>`;
        return;
      }
      $('.delai').textContent = 'Prochaine dans ' + (s >= 60 ? `${Math.floor(s / 60)}\u00a0h\u00a0${String(s % 60).padStart(2, '0')}` : `${s}\u00a0min`);
      if (!course && !(etat[n] && etat[n].r)) poser(reste());
    };
    battre();
    setInterval(battre, 1e4);
    setTimeout(battre, fin - Date.now() + 200);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) battre(); });
  };


  /* Pas encore sortie */

  const attendre = n => {
    corps.className = 'jeu n4';
    const quand = new Date((origine + n - 1) * JOUR).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ').replace(' ', '\u00a0');
    main.innerHTML = `<h1 class="tete" aria-label="Énigme ${n}">${balise(n)}</h1><p class="date">Le ${quand}</p>`;
    bas.innerHTML = '';
  };


  /* Toutes */

  const lister = () => {
    const large = matchMedia('(min-width: 64rem)');
    let sections = [];

    const ouvrir = id => {
      const deja = id && $(`#${id}`).classList.contains('ouverte');
      sections.forEach(s => {
        const o = s.id === id && !deja, b = $('button', s);
        s.classList.toggle('ouverte', o);
        b.setAttribute('aria-expanded', o || large.matches);
        b.tabIndex = large.matches ? -1 : 0;
      });
      main.classList.toggle('ouvert', !!id && !deja);
      return !deja;
    };

    const dessiner = () => {
      relire();
      main.innerHTML = pistes(enigmes.slice(0, sorties).map((e, i) => [i + 1, e]), etat);
      sections = [...document.querySelectorAll('.piste')];
      sections.forEach(s => {
        $('button', s).onclick = () => {
          if (large.matches) return;
          history.replaceState(null, '', ouvrir(s.id) ? `#${s.id}` : location.pathname);
        };
      });
      const ancre = location.hash.slice(1);
      ouvrir(sections.some(s => s.id === ancre) ? ancre : '');
    };

    dessiner();
    large.onchange = () => ouvrir('');
    addEventListener('pageshow', ev => { if (ev.persisted) dessiner(); });
    const fin = minuit(Date.now(), 1);
    const veiller = () => { if (Date.now() >= fin) location.reload(); };
    setInterval(veiller, 3e4);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) veiller(); });
  };


  const ici = corps.dataset.page;
  if (ici === 'toutes') lister();
  else {
    const n = ici ? +ici : duJour;
    n > sorties ? attendre(n) : jouer(n);
  }
})();
