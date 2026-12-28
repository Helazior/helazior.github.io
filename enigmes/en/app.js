const L = {"code":"en","racine":"/enigmes/en/","toutes":"all/","cle":"riddles","sigle":"EN","langue":"Language","site":"Riddles","tout":"All","jour":"Today","question":"What am I?","indice":"Hint","reponse":"Answer","sur":"Sure?","presque":"Close.","non":"No.","partager":"Share","copie":"Copied","autre":"Another","difficulte":"Difficulty","qualite":"Quality","retour":"Any feedback?","prive":"Private, to improve this riddle","merci":"Thanks.","echec":"Not sent.","prochaine":"Next in ","nouvelle":"New riddle","enigme":"Riddle","duJour":"Riddle of the day, number ","voisines":"Previous and next riddles","toutesLes":"All riddles","avant":"","apres":" riddles","sur_":" of ","date":"en-GB","le":"","titre":"{Niveau} riddle no. {n}: {vers}","trouvee":[", solved with the hint",", solved in {k} tries",", solved first time"],"niveaux":[null,{"un":"Easy","des":"Easy","id":"easy"},{"un":"Tricky","des":"Tricky","id":"tricky"},{"un":"Hard","des":"Hard","id":"hard"},{"un":"Fiendish","des":"Fiendish","id":"fiendish"}],"vides":"the a an it is s am m are its","pluriel":"s$"};
const ENVOI = null;
const RACINE = L.racine, NIVEAUX = L.niveaux;

const balise = (n, plein) => `<span class="balise${plein ? ' pleine' : ''}">${n}</span>`;

const tete = (n, e, plein, jour) =>
  `<h1 class="tete"><span class="cache">${jour ? L.duJour : L.enigme + ' '}</span>${balise(n, plein)}<span class="cache">,</span> ${NIVEAUX[e.niveau].un}</h1>`;

const vers = e => `<ol class="vers">${e.vers.map(v => `<li>${v}</li>`).join('')}</ol>`;

const enigme = (n, e, jour) => tete(n, e, false, jour) + vers(e) + (e.note ? `<p class="note">${e.note}</p>` : '');

const quand = jour => {
  const d = new Date(jour + 'T00:00:00Z').toLocaleDateString(L.date, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return L.le + (L.code === 'fr' ? d.replace(/^1 /, '1er ') : d).replace(' ', '\u00a0');
};

const attente = (n, jour) => `<h1 class="tete"><span class="cache">${L.enigme} </span>${balise(n)}</h1><p class="date">${quand(jour)}</p>`;

const formulaire = e => `
<form novalidate>
  <label for="r">${e.question || L.question}</label>
  <span class="champ">
    <input id="r" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">
    <button class="ok">OK</button>
  </span>
</form>
<p class="aides">
  <button type="button" class="lien" data-aide>${L.indice}</button>
  <button type="button" class="lien" data-reponse>${L.reponse}</button>
  <output></output>
</p>`;

// L'avis du joueur, facultatif : la difficulté sur les quatre niveaux, la qualité sur cinq.
const avis = s => '<div class="avis">' + [['d', 4, L.difficulte, k => NIVEAUX[k].un], ['q', 5, L.qualite, k => k + L.sur_ + 5]].map(([c, max, nom, dire]) =>
  `<div role="group" aria-label="${nom}"><span aria-hidden="true">${nom}</span><span class="ronds">` +
  Array.from({ length: max }, (_, i) => `<button type="button" class="rond${i < (s[c] || 0) ? ' pris' : ''}" data-avis="${c}${i + 1}" aria-pressed="${s[c] === i + 1}" title="${dire(i + 1)}"><span class="cache">${dire(i + 1)}</span></button>`).join('') +
  '</span></div>').join('') + '</div>';

// Un mot à l'auteur, privé : replié tant qu'on n'appuie pas, absent tant que rien n'est branché derrière.
const retour = () => !ENVOI ? '' : `<form class="retour" novalidate>
  <button type="button" class="lien" data-retour aria-expanded="false" aria-controls="m">${L.retour}</button>
  <span class="ecrire" hidden><label for="m">${L.prive}</label>
  <textarea id="m" rows="3" maxlength="300"></textarea><button class="ok">OK</button></span>
  <output></output>
</form>`;

const solution = (n, e, trouvee, autre, jour, s) => {
  return tete(n, e, trouvee, jour) +
    `<p class="mot" role="heading" aria-level="2" tabindex="-1">${e.mot.replace(/\b(le|la|les|de|et|the|der|die|das)\s/gi, '$1\u00a0').replace(/, /g, ',\u00a0').replace(/\S+-\S+/g, '<span class="bloc">$&</span>')}</p>` +
    `<ol class="vers">${e.vers.map((v, i) =>
      `<li><span>${v}</span>${e.sens[i] ? ` <b class="sens" style="--i:${i}">${e.sens[i]}</b>` : ''}</li>`).join('')}</ol>` +
    avis(s) + retour() +
    `<p class="suite"><button type="button" class="lien" data-partage>${L.partager}</button>` +
    (autre ? `<a class="lien" href="${RACINE}${autre}/">${L.autre}</a>` : '') + `</p>`;
};

const voisines = (n, total, etat) => `<nav aria-label="${L.voisines}">` + [n - 1, n + 1].filter(v => v >= 1 && v <= total).map(v =>
  `<a href="${RACINE}${v}/"><span class="cache">${L.enigme} </span>${balise(v, etat[v] && etat[v].r === 't')}</a>`).join('') + '</nav>';

const pistes = (liste, etat) => `<h1 class="cache">${L.toutesLes}</h1>` + [1, 2, 3, 4].map(v => {
  const p = NIVEAUX[v];
  const rangs = liste.filter(([, e]) => e.niveau === v);
  const pris = rangs.filter(([n]) => etat[n] && etat[n].r === 't').length;
  return `<section class="piste n${v}" id="${p.id}">
<h2><button type="button" aria-expanded="false" aria-controls="t${v}">${L.avant && `<span class="cache">${L.avant}</span>`}${p.des}${L.apres && `<span class="cache">${L.apres}</span>`} <span class="compte" aria-label="${pris}${L.sur_}${rangs.length}">${pris}/${rangs.length}</span></button></h2>
<div class="tiroir"><ol id="t${v}">${rangs.map(([n, e]) => {
    const s = etat[n];
    return `<li><a href="${RACINE}${n}/">${balise(n, s && s.r === 't')} <span${s && s.r ? ' class="connu"' : ''}>${s && s.r ? e.mot : e.vers[0]}</span></a></li>`;
  }).join('')}</ol></div>
</section>`;
}).join('');

(() => {
  const DONNEES = 'eyJkZWJ1dCI6IjIwMjYtMTItMjYiLCJvcmRyZSI6WzIsMyw5LDEsMTAsNCwxMSw2LDEyLDcsMTMsNSwxNCw4LDE1LDE2XSwiZW5pZ21lcyI6W3sibW90IjoiU3ByaW5nIiwibml2ZWF1IjoxLCJ2ZXJzIjpbIkkgYnJpbmcgdGhlIGJsb3Nzb20gd2hlbiB0aGUgZnJvc3QgaGFzIGdvbmU7IiwiSeKAmW0gY29pbGVkIGluc2lkZSB0aGUgYmVkIHlvdeKAmXJlIGx5aW5nIG9uOyIsIknigJltIHdoZXJlIGEgcml2ZXIgYnViYmxlcyBmcm9tIHRoZSBncm91bmQ7IiwiQW5kIGluIHlvdXIgc3RlcCwgSSBzaG93IHRoZXJl4oCZcyBqb3kgYXJvdW5kLiJdLCJzZW5zIjpbIlNwcmluZywgdGhlIHNlYXNvbiIsIkEgYmVkIHNwcmluZyIsIkEgc3ByaW5nLCB3aGVyZSBhIHJpdmVyIHJpc2VzIiwiQSBzcHJpbmcgaW4geW91ciBzdGVwIl0sImluZGljZSI6IkkgY29tZSBqdXN0IGJlZm9yZSBzdW1tZXIuIiwiYWNjZXB0ZSI6WyJzcHJpbmd0aW1lIl0sInByZXMiOlsic3VtbWVyIiwic2Vhc29uIiwiY29pbCIsInNvdXJjZSIsIndlbGwiLCJhdXR1bW4iLCJ3aW50ZXIiLCJsZWFwIiwianVtcCIsImJvdW5jZSIsImZvdW50YWluIiwibWF0dHJlc3MiLCJzcHJ1bmciXX0seyJtb3QiOiJCaWxsIiwibml2ZWF1IjoyLCJ2ZXJzIjpbIlRoZSBkdWNrIHdlYXJzIG1lLCBhbmQgbmV2ZXIgaGFzIHRvIHBheTsiLCJUaGUgd2FpdGVyIGJyaW5ncyBtZSBvbiBhIGxpdHRsZSB0cmF5OyIsIlVudGlsIHRoZSBIb3VzZSBoYXMgdm90ZWQsIEnigJltIG5vdCBsYXcgYXQgYWxsOyIsIkFuZCBXaWxsaWFtIGJlY29tZXMgbWUgd2hlbiBoaXMgb2xkIGZyaWVuZHMgY2FsbC4iXSwic2VucyI6WyJBIGR1Y2vigJlzIGJpbGwiLCJUaGUgYmlsbCwgcGxlYXNlIiwiQSBiaWxsIGJlZm9yZSBQYXJsaWFtZW50IiwiQmlsbCwgc2hvcnQgZm9yIFdpbGxpYW0iXSwiaW5kaWNlIjoiSW4gYSByZXN0YXVyYW50LCB5b3UgYXNrIGZvciBtZSB3aGVuIHlvdeKAmXZlIGZpbmlzaGVkLiIsInByZXMiOlsiYmVhayIsImNoZWNrIiwiY2hlcXVlIiwiaW52b2ljZSIsImxhdyIsImFjdCIsIndpbGxpYW0iLCJ3aWxsIiwicmVjZWlwdCIsInRhYiIsIm5vdGUiLCJiaWxseSIsInRpcCJdfSx7Im1vdCI6IlNlY29uZCIsIm5pdmVhdSI6MywidmVycyI6WyJCbGluaywgYW5kIEkgYW0gb3ZlciBhbmQgZG9uZTsiLCJJIHRha2UgdGhlIHNpbHZlciB3aGVuIHRoZSBnb2xkIGlzIHdvbjsiLCJNeSBoYW5kIGdvZXMgZmFzdGVzdCByb3VuZCB0aGUgY2xvY2ssIGl04oCZcyB0cnVlOyIsIllldCBub3RoaW5nIGJvdWdodCBmcm9tIGl0IGlzIGV2ZXIgbmV3LiJdLCJzZW5zIjpbIkEgc2Vjb25kIiwiU2Vjb25kIHBsYWNlIiwiVGhlIHNlY29uZCBoYW5kIG9mIGEgY2xvY2siLCJTZWNvbmQtaGFuZCJdLCJpbmRpY2UiOiJJdCB0YWtlcyBzaXh0eSBvZiBtZSB0byBtYWtlIGEgbWludXRlLiIsImFjY2VwdGUiOlsiMm5kIl0sInByZXMiOlsibWludXRlIiwibW9tZW50IiwiaW5zdGFudCIsInNpbHZlciIsImhvdXIiLCJ0aW1lIiwiZmlyc3QiLCJ0aGlyZCIsInVzZWQiLCJydW5uZXIiLCJ0d28iXX0seyJtb3QiOiJYIiwibml2ZWF1Ijo0LCJ2ZXJzIjpbIkEgcGlyYXRlIGRyYXdzIG1lIHdoZXJlIHRoZSBnb2xkIHdhcyBkdWc7IiwiQSBsb3ZlciBzZW5kcyBtZSB3aGVuIHNoZSBjYW5ub3QgaHVnOyIsIlRvIFJvbWFucywgSSB3YXMgd29ydGggdHdvIG9wZW4gaGFuZHM7IiwiQW5kIOKAnGZpbmQgbWUh4oCdIGlzIHdoYXQgYWxnZWJyYSBkZW1hbmRzLiJdLCJzZW5zIjpbIlggbWFya3MgdGhlIHNwb3QiLCJ4LCBhIGtpc3MiLCJYLCB0aGUgUm9tYW4gdGVuIiwiRmluZCB4Il0sImluZGljZSI6IknigJltIHRoZSB0aGlyZCBsZXR0ZXIgZnJvbSB0aGUgZW5kIG9mIHRoZSBhbHBoYWJldC4iLCJhY2NlcHRlIjpbImxldHRlciB4IiwiZXgiXSwicHJlcyI6WyJjcm9zcyIsImtpc3MiLCJ0ZW4iLCIxMCIsInkiLCJ6IiwidCIsInVua25vd24iLCJ0cmVhc3VyZSIsInNwb3QiLCJwbHVzIiwibWFwIl19LHsibW90IjoiQmFyayIsIm5pdmVhdSI6MSwidmVycyI6WyJBIHN0cmFuZ2Vy4oCZcyBrbm9jayB3aWxsIGJyaW5nIG1lLCBsb3VkIGFuZCBjbGVhcjsiLCJUaGV5IHNheSBJ4oCZbSB3b3JzZSB0aGFuIGFueSBiaXRlIHlvdeKAmWQgZmVhcjsiLCJJ4oCZbSB0aGUgcm91Z2ggY29hdCB0aGF0IGtlZXBzIGEgdHJlZSBmcm9tIGhhcm07IiwiQW5kIHVwIHRoZSB3cm9uZyBvbmUsIEnigJltIGEgZmFsc2UgYWxhcm0uIl0sInNlbnMiOlsiQSBkb2figJlzIGJhcmsiLCJIaXMgYmFyayBpcyB3b3JzZSB0aGFuIGhpcyBiaXRlIiwiVGhlIGJhcmsgb2YgYSB0cmVlIiwiQmFya2luZyB1cCB0aGUgd3JvbmcgdHJlZSJdLCJpbmRpY2UiOiJBIGRvZyBkb2VzIGl0OyBhIHRyZWUgd2VhcnMgaXQuIiwiYWNjZXB0ZSI6WyJiYXJraW5nIl0sInByZXMiOlsiYml0ZSIsImRvZyIsIndvb2YiLCJncm93bCIsInRyZWUiLCJza2luIiwicmluZCIsImhvd2wiLCJ0cnVuayIsImJlbGwiLCJhbGFybSJdfSx7Im1vdCI6IkVpZ2h0Iiwibml2ZWF1IjoyLCJ2ZXJzIjpbIlR1cm4gbWUgb24gbXkgc2lkZTogSeKAmW0gaW5maW5pdHk7IiwiQSBzcGlkZXIgY291bnRzIGhlciBsZWdzLCBhbmQgc3RvcHMgYXQgbWU7IiwiU2V2ZW4gZGlkIG1lIHRvIG5pbmUsIGFzIHRoZSBvbGQgam9rZSBnb2VzOyIsIkFuZCBhZnRlciBtZSwgdGhpbiBtaW50cyBjb21lIG91dCBpbiB0aWR5IHJvd3MuIl0sInNlbnMiOlsiOCBvbiBpdHMgc2lkZTog4oieIiwiQSBzcGlkZXLigJlzIGVpZ2h0IGxlZ3MiLCJTZXZlbiBhdGUgbmluZSIsIkFmdGVyIEVpZ2h0IG1pbnRzIl0sImluZGljZSI6IkkgY29tZSBzdHJhaWdodCBhZnRlciBzZXZlbi4iLCJhY2NlcHRlIjpbIjgiLCJhdGUiXSwicHJlcyI6WyJzZXZlbiIsIm5pbmUiLCJpbmZpbml0eSIsIm9jdG9wdXMiLCJzcGlkZXIiLCJ6ZXJvIiwidGVuIiwiNyIsIjkiLCJlYXQiXX0seyJtb3QiOiJCb3ciLCJuaXZlYXUiOjMsInZlcnMiOlsiSSByaHltZSB3aXRoIOKAmG5vd+KAmSB3aGVuIGFjdG9ycyB0YWtlIG1lLCBiZW5kaW5nIGxvdzsiLCJBbmQgd2hlbiBhIHNoaXAgY3V0cyB0aHJvdWdoIHRoZSB3YXZlcywgSeKAmW0gZmlyc3QgdG8gZ287IiwiSSByaHltZSB3aXRoIOKAmG5v4oCZIHdoZW4gYXJyb3dzIG5lZWQgYSBzdHJpbmc7IiwiQW5kIG9ubHkgd2l0aCBteSBoZWxwIGNhbiBhIHZpb2xpbiBzaW5nLiJdLCJzZW5zIjpbIlRvIHRha2UgYSBib3ciLCJUaGUgYm93IG9mIGEgc2hpcCIsIkEgYm93IGFuZCBhcnJvdyIsIkEgdmlvbGluIGJvdyJdLCJpbmRpY2UiOiJJ4oCZbSBhbHNvIHRoZSBrbm90IG9uIHRvcCBvZiBhIHByZXNlbnQuIiwicHJlcyI6WyJhcnJvdyIsImN1cnRzeSIsInByb3ciLCJzdGVybiIsInJpYmJvbiIsImtub3QiLCJ2aW9saW4iLCJyb3ciLCJib3VnaCIsInRpZSIsImZyb250Iiwic3RyaW5nIiwiYXJjaGVyIl19LHsibW90IjoiSSwgZXllLCBheWUiLCJuaXZlYXUiOjQsInZlcnMiOlsiQSBSb21hbiB3cm90ZSBtZSB3aGVuIGhlIGNvdW50ZWQgb25lOyIsIllvdSBzdGFydCB3aXRoIG1lIHRvIHRlbGwgd2hhdCB5b3UgaGF2ZSBkb25lOyIsIkEgbmVlZGxlIGhhcyBtZSwgdGhvdWdoIGl0IGNhbm5vdCBzZWU7IiwiQW5kIHNhaWxvcnMgc2F5IG1lIHR3aWNlLCBvYmVkaWVudGx5LiJdLCJzZW5zIjpbIkksIHRoZSBSb21hbiBvbmUiLCLigJxJIGNhbWUsIEkgc2F3LCBJIGRpZOKAnSIsIlRoZSBleWUgb2YgYSBuZWVkbGUiLCLigJxBeWUsIGF5ZSwgc2lyIeKAnSJdLCJpbmRpY2UiOiJPbmUgb2YgdXMgc2l0cyBvbiBlaXRoZXIgc2lkZSBvZiB5b3VyIG5vc2UuIiwicXVlc3Rpb24iOiJXaGF0IGFyZSB3ZT8iLCJub3RlIjoiVGhyZWUgd29yZHMsIG9uZSBzb3VuZC4iLCJhY2NlcHRlIjpbImkiLCJleWUiLCJheWUiLCJheSIsImxldHRlciBpIiwiaSBleWUiLCJleWUgaSIsImV5ZSBheWUiLCJheWUgYXllIl0sInByZXMiOlsib25lIiwibWUiLCJ5ZXMiLCJuZWVkbGUiLCJ5b3UiLCJjYXB0YWluIiwiMSIsIm5vc2UiLCJlYXIiXX0seyJtb3QiOiJCYXQiLCJuaXZlYXUiOjEsInZlcnMiOlsiSSBoYW5nIGJ5IG15IGZlZXQgdG8gc2xlZXAgdGlsbCBkYXkgaXMgZG9uZTsiLCJTd2luZyBtZSB3ZWxsLCBhbmQgeW91IG1pZ2h0IGhpdCBhIGhvbWUgcnVuOyIsIldpdGhvdXQgeW91ciBnbGFzc2VzLCB5b3XigJlyZSBhcyBibGluZCBhcyBtZSwgdGhleSBzYXk7IiwiQW5kIG9uZSBtYW4gZHJlc3NlZCBhcyBtZSBrZWVwcyBHb3RoYW3igJlzIGNyb29rcyBhd2F5LiJdLCJzZW5zIjpbIkEgYmF0LCB0aGUgZmx5aW5nIG1hbW1hbCIsIkEgYmFzZWJhbGwgYmF0IiwiQXMgYmxpbmQgYXMgYSBiYXQiLCJCYXRtYW4iXSwiaW5kaWNlIjoiSeKAmW0gdGhlIG9ubHkgbWFtbWFsIHRoYXQgdHJ1bHkgZmxpZXMuIiwicHJlcyI6WyJiaXJkIiwidmFtcGlyZSIsImJhdG1hbiIsInJhY2tldCIsInJhY3F1ZXQiLCJjbHViIiwic3RpY2siLCJvd2wiLCJiYXNlYmFsbCIsImNyaWNrZXQiLCJtb3VzZSIsIm1vbGUiLCJwYWRkbGUiLCJkcmFjdWxhIl19LHsibW90IjoiUmluZyIsIm5pdmVhdSI6MSwidmVycyI6WyJJ4oCZbSBvbiB5b3VyIGZpbmdlciBvbmNlIHlvdeKAmXZlIHNhaWQg4oCcSSBkb+KAnTsiLCJHaXZlIG1lIHRvIGEgZnJpZW5kOiB0aGF04oCZcyBhIHBob25lIGNhbGwgZnJvbSB5b3U7IiwiQ291bnQgbWluZSBpbnNpZGUgYSB0cmVlIHRvIGxlYXJuIGl0cyBhZ2U7IiwiQW5kIGZvciB0d28gYm94ZXJzLCBJ4oCZbSBhIGZvdXItY29ybmVyZWQgc3RhZ2UuIl0sInNlbnMiOlsiQSB3ZWRkaW5nIHJpbmciLCJUbyBnaXZlIHNvbWVvbmUgYSByaW5nIiwiVGhlIHJpbmdzIG9mIGEgdHJlZSIsIkEgYm94aW5nIHJpbmciXSwiaW5kaWNlIjoiSeKAmW0gcm91bmQsIGFuZCB5b3Ugd2VhciBtZSBvbiBhIGZpbmdlci4iLCJhY2NlcHRlIjpbInJpbmdpbmciXSwicHJlcyI6WyJjaXJjbGUiLCJiYW5kIiwiY2FsbCIsImJlbGwiLCJqZXdlbCIsIndlZGRpbmciLCJob29wIiwiYXJlbmEiLCJwaG9uZSIsImRpYW1vbmQiLCJsb29wIiwiYnJhY2VsZXQiLCJyb3VuZCJdfSx7Im1vdCI6IkZseSIsIm5pdmVhdSI6MSwidmVycyI6WyJUaGUgZ2VudGxlc3QgcGVvcGxlIHdvdWxkbuKAmXQgaHVydCBtZSwgc28gdGhleSBzYXk7IiwiTGVmdCBvcGVuIG9uIHlvdXIgamVhbnMsIEkgbWFrZSB5b3VyIGZyaWVuZHMgbG9vayBhd2F5OyIsIlRpbWUgZG9lcyBtZSB3aGVuZXZlciB5b3UgYXJlIGhhdmluZyBmdW47IiwiQW5kIG9uIHRoZSB3YWxsLCBJIGxpc3RlbiBpbiBvbiBldmVyeW9uZS4iXSwic2VucyI6WyJXb3VsZG7igJl0IGh1cnQgYSBmbHkiLCJUaGUgZmx5IG9mIHlvdXIgamVhbnMiLCJUaW1lIGZsaWVzIHdoZW4geW914oCZcmUgaGF2aW5nIGZ1biIsIkEgZmx5IG9uIHRoZSB3YWxsIl0sImluZGljZSI6IkkgYnV6eiBhcm91bmQgeW91ciBwaWNuaWMuIiwiYWNjZXB0ZSI6WyJmbGllcyIsImhvdXNlZmx5IiwiZmx5aW5nIl0sInByZXMiOlsiYmVlIiwid2FzcCIsIm1vc3F1aXRvIiwiemlwIiwiemlwcGVyIiwiaW5zZWN0IiwiYnVnIiwiZmxpZ2h0Iiwid2luZyIsImJpcmQiLCJnbmF0IiwibW90aCIsImJ1dHRvbiJdfSx7Im1vdCI6IktleSIsIm5pdmVhdSI6MSwidmVycyI6WyJUaGV5IGxlYXZlIG1lIHVuZGVyIHRoZSBtYXQgd2hlbiB0aGV54oCZcmUgYXdheTsiLCJBIHBpYW5vIG5lZWRzIGVpZ2h0eS1laWdodCBvZiBtZSB0byBwbGF5OyIsIllvdSB0YXAgbWUgb25jZSBmb3IgZXZlcnkgbGV0dGVyIHlvdSB3cml0ZTsiLCJBbmQgc2luZyBvZmYgbWU6IHRoZSB3aG9sZSByb29tIHRha2VzIGZsaWdodC4iXSwic2VucyI6WyJBIGRvb3Iga2V5IiwiVGhlIGtleXMgb2YgYSBwaWFubyIsIkEga2V5IG9uIGEga2V5Ym9hcmQiLCJUbyBzaW5nIG9mZiBrZXkiXSwiaW5kaWNlIjoiV2l0aG91dCBtZSwgdGhlIGRvb3Igc3RheXMgbG9ja2VkLiIsInByZXMiOlsibG9jayIsImRvb3IiLCJwaWFubyIsIm5vdGUiLCJidXR0b24iLCJrZXlib2FyZCIsInBhc3N3b3JkIiwiY29kZSIsImxldHRlciIsImFuc3dlciIsImNsdWUiLCJzZWNyZXQiLCJ0dW5lIiwicGl0Y2giXX0seyJtb3QiOiJDaGVzdCIsIm5pdmVhdSI6MSwidmVycyI6WyJQaXJhdGVzIGJ1cnkgbWUsIGZ1bGwgdG8gdGhlIGJyaW0gd2l0aCBnb2xkOyIsIllvdXIgaGVhcnQgYmVhdHMgaW4gbWUsIHNhZmUgZnJvbSB0aGUgY29sZDsiLCJHZXQgYSBzZWNyZXQgb2ZmIG1lLCBhbmQgYXQgbGFzdCB5b3UgZmVlbCBsaWdodDsiLCJBbmQgb2YgZHJhd2VycywgSSBrZWVwIHlvdXIgc29ja3MgdHVja2VkIG91dCBvZiBzaWdodC4iXSwic2VucyI6WyJBIHRyZWFzdXJlIGNoZXN0IiwiWW91ciBjaGVzdCIsIlRvIGdldCBpdCBvZmYgeW91ciBjaGVzdCIsIkEgY2hlc3Qgb2YgZHJhd2VycyJdLCJpbmRpY2UiOiJZb3VyIGhlYXJ0IGFuZCBsdW5ncyBsaXZlIGluc2lkZSBtZS4iLCJwcmVzIjpbImJveCIsImhlYXJ0IiwidHJlYXN1cmUiLCJicmVhc3QiLCJ0cnVuayIsInNhZmUiLCJkcmF3ZXIiLCJ0b3JzbyIsInJpYnMiLCJjb2ZmaW4iLCJ3YXJkcm9iZSIsImNhc2UiLCJjcmF0ZSIsImJvc29tIl19LHsibW90IjoiV2F2ZSIsIm5pdmVhdSI6MSwidmVycyI6WyJTdXJmZXJzIHdhaXQgYWxsIGRheSBmb3IgbWUgdG8gcmlzZTsiLCJZb3VyIGhhbmQgZ2l2ZXMgbWUgZm9yIGhlbGxvcyBhbmQgZ29vZGJ5ZXM7IiwiTWFkZSBvZiBoZWF0LCBJIHNlbmQgdGhlIHdob2xlIHRvd24gdG8gdGhlIHNoYWRlOyIsIkFuZCB3aXRoIOKAnG1pY3Jv4oCdIGluIGZyb250LCBJ4oCZdmUgZ290IHlvdXIgZGlubmVyIG1hZGUuIl0sInNlbnMiOlsiQSB3YXZlIHRvIHN1cmYiLCJBIHdhdmUgb2YgdGhlIGhhbmQiLCJBIGhlYXQgd2F2ZSIsIkEgbWljcm93YXZlIl0sImluZGljZSI6IkkgYnJlYWsgb24gdGhlIGJlYWNoLiIsImFjY2VwdGUiOlsid2F2aW5nIl0sInByZXMiOlsic2VhIiwib2NlYW4iLCJoZWxsbyIsImdvb2RieWUiLCJoYW5kIiwic3VyZiIsInRpZGUiLCJ3YXRlciIsImhlYXQiLCJncmVldGluZyIsIm92ZW4iLCJtaWNyb3dhdmUiLCJyaXBwbGUiLCJzd2VsbCJdfSx7Im1vdCI6IkRhdGUiLCJuaXZlYXUiOjEsInZlcnMiOlsiQmxpbmQsIEnigJltIGRpbm5lciB3aXRoIHNvbWVvbmUgeW914oCZdmUgbmV2ZXIgbWV0OyIsIk91dCBvZiBtZSwgdGhlIG1pbGsgaXMgYSBzaXAgeW914oCZbGwgcmVncmV0OyIsIkkgcmlwZW4sIHN3ZWV0IGFuZCBicm93biwgaW4gdGhlIGRlc2VydCBzdW47IiwiQW5kIGV2ZXJ5IG1vcm5pbmcsIHRoZSBjYWxlbmRhciBzaG93cyBhIG5ldyBvbmUuIl0sInNlbnMiOlsiQSBibGluZCBkYXRlIiwiT3V0IG9mIGRhdGUiLCJBIGRhdGUsIHRoZSBmcnVpdCIsIlRvZGF54oCZcyBkYXRlIl0sImluZGljZSI6IlRvZGF54oCZcyBpcyB3cml0dGVuIG9uIHRoZSBjYWxlbmRhci4iLCJwcmVzIjpbImRheSIsImZydWl0IiwiY2FsZW5kYXIiLCJhcHBvaW50bWVudCIsImZpZyIsIm1lZXRpbmciLCJ0aW1lIiwicGFsbSIsImRpbm5lciIsImRlYWRsaW5lIiwicmVuZGV6dm91cyIsInRvZGF5IiwicHJ1bmUiLCJyYWlzaW4iXX0seyJtb3QiOiJOYWlsIiwibml2ZWF1IjoxLCJ2ZXJzIjpbIlRoZSBuZXJ2b3VzIGJpdGUgbWUgd2hpbGUgdGhleSB3YWl0IGZvciBuZXdzOyIsIllvdSBwYWludCBtZSByZWQgdG8gbWF0Y2ggeW91ciBwYXJ0eSBzaG9lczsiLCJIaXQgbWUgb24gdGhlIGhlYWQsIGFuZCB5b3XigJl2ZSBnb3QgaXQganVzdCByaWdodDsiLCJBbmQgYSBoYW1tZXIgc2VuZHMgbWUgaW50byB3b29kLCBvdXQgb2Ygc2lnaHQuIl0sInNlbnMiOlsiVG8gYml0ZSB5b3VyIG5haWxzIiwiTmFpbCBwb2xpc2giLCJUbyBoaXQgdGhlIG5haWwgb24gdGhlIGhlYWQiLCJBIG5haWwgYW5kIGEgaGFtbWVyIl0sImluZGljZSI6IllvdSBoYXZlIHRlbiBvZiBtZSBvbiB5b3VyIGhhbmRzLiIsImFjY2VwdGUiOlsiZmluZ2VybmFpbCIsImZpbmdlcm5haWxzIiwidG9lbmFpbCJdLCJwcmVzIjpbImZpbmdlciIsImhhbW1lciIsInNjcmV3IiwidG9vdGgiLCJ0b2UiLCJjbGF3IiwicGluIiwiaGFuZCIsInRhY2siLCJuZWVkbGUiLCJsaXAiLCJ0aHVtYiIsImJvbHQiXX1dfQ==';
  const { debut, ordre, enigmes } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(DONNEES), c => c.charCodeAt(0))));
  const N = enigmes.length;
  const JOUR = 864e5;
  const $ = (s, d = document) => d.querySelector(s);
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;


  /* L'énigme du jour : la même pour tous, changée à minuit heure de Paris.
     Une énigme datée (jour) ne sort qu'à sa date ; elle est alors celle du jour. */

  const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  const numero = t => Date.parse(paris.format(t) + 'T00:00:00Z') / JOUR;
  const origine = Date.parse(debut + 'T00:00:00Z') / JOUR;

  const minuit = (t, sens) => {           // prochain (1) ou dernier (-1) minuit à Paris
    const j = numero(t);
    let a = 0, b = 26 * 36e5;
    while (b - a > 400) { const m = (a + b) / 2; numero(t + sens * m) === j ? a = m : b = m; }
    return Math.round((t + sens * b) / 1e3) * 1e3;
  };

  const rang = numero(Date.now()) - origine;
  const date = paris.format(Date.now());
  const sorties = enigmes.filter(e => !e.jour || e.jour <= date).length;     // les datées sont à la fin, dans l'ordre
  let duJour = ordre[((rang % N) + N) % N];
  if (duJour > sorties) duJour = ordre[0];


  /* Ce que le visiteur a trouvé, gardé dans son navigateur. */

  let etat = {};
  const relire = () => {                  // on ne reprend que ce qui a la forme attendue
    try {
      const lu = JSON.parse(localStorage.getItem(L.cle)) || {}, propre = {}, court = (v, forme) => forme.test(v) ? v : undefined;
      for (const n of Object.keys(lu)) if (enigmes[n - 1] && lu[n] && typeof lu[n] === 'object') {
        const { r, e, i, d, q, k, v } = lu[n];
        propre[n] = { r: court(r, /^[td]$/), e: court(e, /^\d{1,6}$/), i: court(i, /^1$/), d: court(d, /^[0-4]$/), q: court(q, /^[0-5]$/), k: court(k, /^[a-z0-9]{1,8}$/), v: court(v, /^[0-4][0-5]$/) };
      }
      etat = propre;
    } catch (e) {}
  };
  relire();
  const noter = (n, champs) => {
    etat[n] = { ...etat[n], ...champs };
    try { localStorage.setItem(L.cle, JSON.stringify(etat)); } catch (e) {}
  };


  /* Les avis et les retours partent dans le tableau privé de l'auteur : langue;numéro;difficulté;qualité;code;texte.
     Le code, tiré au hasard pour chaque énigme, sert seulement à reconnaître un avis modifié. */

  // Le texte d'un inconnu : lettres, chiffres, ponctuation courante et émojis, rien d'autre. Ni balise, ni formule de tableur, ni caractère invisible.
  const nettoyer = t => t.normalize('NFC').replace(/;/g, ',').replace(/’/g, "'").replace(/[^\p{L}\p{M}\p{N}\p{So} .,:!?'"«»()%€-]+/gu, ' ')
    .replace(/ +/g, ' ').replace(/^[ .,:!?'"%-]+(?=[\p{L}\p{N}])/u, '').trim().slice(0, 300);
  const FORME = /^(fr|en|de);[0-9]{1,4};[0-4];[0-5];[a-z0-9]{1,8};[\p{L}\p{M}\p{N}\p{So} .,:!?'"«»()%€-]{0,300}$/u;      // la même règle est posée sur le formulaire

  const envoyer = async (n, texte = '') => {
    const s = etat[n], k = s.k || Math.random().toString(36).slice(2, 8), note = `${s.d || 0}${s.q || 0}`;
    const ligne = [L.code, n, s.d || 0, s.q || 0, k, nettoyer(texte)].join(';');
    if (!FORME.test(ligne)) throw new Error('avis mal formé');
    noter(n, { k, v: note });             // noté parti d'avance : la page peut se fermer avant la réponse
    return fetch(ENVOI.url, {
      method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true,
      body: new URLSearchParams({ [ENVOI.champ]: ligne }),
    }).catch(err => { noter(n, { v: s.v }); throw err; });
  };
  const envoyerNotes = () => {            // en quittant la page, et à la visite suivante pour ce qui n'est pas parti
    if (!ENVOI) return;
    relire();
    Object.keys(etat).filter(n => (etat[n].v || '00') !== `${etat[n].d || 0}${etat[n].q || 0}`).slice(0, 20).forEach(n => envoyer(n).catch(() => {}));
  };
  envoyerNotes();
  document.addEventListener('visibilitychange', () => { if (document.hidden) envoyerNotes(); });


  /* La réponse : sans accents, sans article, singulier ou pluriel. */

  const VIDES = new Set(L.vides.split(' '));
  const PLURIEL = L.pluriel && new RegExp(L.pluriel);
  const mots = s => {
    s = s.toLowerCase().replace(/œ/g, 'oe').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (L.ue) s = s.replace(/([aou])e/g, '$1');                 // Fluegel vaut Flügel
    return s.split(/[^a-z0-9]+/).filter(m => m && !VIDES.has(m)).map(m => PLURIEL && m.length > 3 ? m.replace(PLURIEL, '') : m);
  };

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
    if (bons.includes(dit.join(' ')) || dit.length < 4 && dit.some(m => (m.length > 1 || /\d/.test(m)) && bons.includes(m))) return 'oui';   // une lettre seule ne compte que seule
    if ((e.pres || []).some(p => dit.includes(mots(p)[0]))) return 'presque';
    if (bons.some(b => b.length > 4 && b[0] === dit.join(' ')[0] && ecart(b, dit.join(' ')) === 1)) return 'presque';
    return 'non';
  };


  /* Une énigme */

  const corps = document.body;
  const ici = corps.dataset.page;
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



  /* La page est toute blanche (ou toute noire en thème sombre) tant qu'on cherche. Quand on trouve, la couleur
     du niveau monte et la remplit : pendant la montée, un reflet de la page, blanc sur couleur, la recouvre
     sous le niveau. À sec ou pleine, elle se passe de reflet. */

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
    eau.style.clipPath = `inset(${((1 - v) * page.offsetHeight).toFixed(1)}px 0 0)`;
  };

  const couler = (but, duree, courbe) => {
    cancelAnimationFrame(course);
    course = 0;
    if (calme) return poser(but);
    const de = niveau;
    let t0;
    const pas = t => {
      if (t0 === undefined) t0 = t;
      const p = Math.min(1, Math.max(0, (t - t0) / duree));
      course = p < 1 ? requestAnimationFrame(pas) : 0;
      poser(p < 1 ? de + (but - de) * courbe(p) : but);
    };
    course = requestAnimationFrame(pas);
  };
  const monter = p => 1 - (1 - p) ** 3;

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
    const fin = minuit(Date.now(), 1);

    if (ici && corps.classList.contains('attente'))     // page construite avant la sortie de l'énigme
      document.title = L.titre.replace('{niveau}', NIVEAUX[e.niveau].un.toLowerCase()).replace('{Niveau}', NIVEAUX[e.niveau].un).replace('{n}', n).replace('{vers}', e.vers[0].replace(/[\s\u00a0]*[;:,.…]+$/, ''));
    corps.className = `jeu n${e.niveau}`;
    if (!aujourdhui) $('.haut > a:last-child').href = `${RACINE}${L.toutes}#${NIVEAUX[e.niveau].id}`;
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
      main.innerHTML = solution(n, e, s.r === 't', autre(n), aujourdhui, s);
      main.className = 'fini' + (anime ? ' vient' : '');
      ajuster();
      document.fonts.ready.then(ajuster);
      onresize = ajuster;
      $('[data-partage]').onclick = partager;
      main.querySelectorAll('.rond').forEach(b => { b.onclick = donnerAvis; });
      if (ENVOI) brancherRetour($('.retour'));
    };

    const brancherRetour = form => {
      const lien = $('[data-retour]', form), zone = $('.ecrire', form), champ = $('textarea', form), dit = $('output', form);
      lien.onclick = () => {
        zone.hidden = !zone.hidden; dit.textContent = '';
        lien.setAttribute('aria-expanded', !zone.hidden);
        if (!zone.hidden) champ.focus();
      };
      form.onsubmit = async ev => {
        ev.preventDefault();
        const texte = nettoyer(champ.value), ok = $('.ok', form);
        if (!texte) return champ.focus();
        ok.disabled = true; dit.textContent = '';
        try {
          await envoyer(n, texte);
          champ.value = ''; zone.hidden = true; lien.setAttribute('aria-expanded', false);
          dit.textContent = L.merci; lien.focus({ preventScroll: true });
        } catch (err) { dit.textContent = L.echec; }     // hors ligne : le texte reste là
        ok.disabled = false;
      };
    };

    const donnerAvis = ({ currentTarget: b }) => {      // un second appui sur le même rond retire la note
      const c = b.dataset.avis[0], v = +b.dataset.avis[1];
      noter(n, { [c]: etat[n][c] === v ? 0 : v });
      b.parentNode.querySelectorAll('.rond').forEach((x, i) => {
        x.classList.toggle('pris', i < etat[n][c]);
        x.setAttribute('aria-pressed', i + 1 === etat[n][c]);
      });
    };

    const partager = async ({ currentTarget: b }) => {
      const s = etat[n];
      const comment = s.r !== 't' ? '' : s.i ? L.trouvee[0] : s.e ? L.trouvee[1].replace('{k}', s.e + 1) : L.trouvee[2];
      const text = `${L.enigme} ${n}${comment}`, url = `https://helazior.com${RACINE}${n}/`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ text, url }); } catch (err) {}
        return;
      }
      try { await navigator.clipboard.writeText(`${text}\n${url}`); b.textContent = L.copie; }
      catch (err) { prompt('', url); }
      setTimeout(() => { b.textContent = L.partager; }, 1800);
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
      main.innerHTML = enigme(n, e, aujourdhui) + formulaire(e);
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
        rep.dataset.sur = 1; rep.textContent = L.sur;
        setTimeout(() => { delete rep.dataset.sur; rep.textContent = L.reponse; }, 3000);
      };

      form.onsubmit = ev => {
        ev.preventDefault();
        const v = juger(e, champ.value);
        if (!v) return champ.focus();
        if (v === 'oui') return finir('t');
        noter(n, { e: ((etat[n] && etat[n].e) || 0) + 1 });
        dit.textContent = v === 'presque' ? L.presque : L.non;
        form.classList.remove('non'); void form.offsetWidth; form.classList.add('non');
        champ.select();
      };
      champ.oninput = () => { dit.textContent = ''; };
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) champ.focus({ preventScroll: true });
    }

    bas.innerHTML = (aujourdhui ? '<span class="delai"></span>' : '') + voisines(n, sorties, etat);

    if (!aujourdhui) return;
    const battre = () => {
      const s = Math.ceil((fin - Date.now()) / 6e4);
      if (s <= 0) {
        const champ = $('#r');
        if (!champ || !champ.value) return location.replace(RACINE);
        $('.delai').innerHTML = `<a class="lien" href="${RACINE}">${L.nouvelle}</a>`;
        return;
      }
      $('.delai').textContent = L.prochaine + (s >= 60 ? `${Math.floor(s / 60)}\u00a0h\u00a0${String(s % 60).padStart(2, '0')}` : `${s}\u00a0min`);
    };
    battre();
    setInterval(battre, 1e4);
    setTimeout(battre, fin - Date.now() + 200);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) battre(); });
  };


  /* Pas encore sortie */

  const aMinuit = () => {                 // la page se remet à jour seule
    const fin = minuit(Date.now(), 1);
    const veiller = () => { if (Date.now() >= fin) location.reload(); };
    setInterval(veiller, 3e4);
    setTimeout(veiller, fin - Date.now() + 200);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) veiller(); });
  };

  const attendre = n => {
    corps.className = 'jeu n4';
    main.innerHTML = attente(n, enigmes[n - 1].jour);
    bas.innerHTML = '';
    aMinuit();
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
          scrollTo(0, 0);
        };
      });
      const ancre = location.hash.slice(1);
      ouvrir(sections.some(s => s.id === ancre) ? ancre : '');
    };

    dessiner();
    large.onchange = () => ouvrir('');
    addEventListener('pageshow', ev => { if (ev.persisted) dessiner(); });
    aMinuit();
  };


  if (ici === 'toutes') lister();
  else if (+ici > sorties) attendre(+ici);
  else jouer(ici ? +ici : duJour);
})();
