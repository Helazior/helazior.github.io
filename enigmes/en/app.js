const L = {"code":"en","racine":"/enigmes/en/","toutes":"all/","cle":"riddles","vu":"vu-en","sigle":"EN","langue":"Language","site":"Riddles","tout":"All","jour":"Today","question":"What am I?","indice":"Hint","reponse":"Answer","sur":"Sure?","presque":"Close.","non":"No.","partager":"Share","copie":"Copied","autre":"Another","prochaine":"Next in ","nouvelle":"New riddle","enigme":"Riddle","duJour":"Riddle of the day, number ","voisines":"Previous and next riddles","toutesLes":"All riddles","avant":"","apres":" riddles","sur_":" of ","date":"en-GB","le":"","titre":"{Niveau} riddle no. {n}: {vers}","trouvee":[", solved with the hint",", solved in {k} tries",", solved first time"],"niveaux":[null,{"un":"Easy","des":"Easy","id":"easy"},{"un":"Tricky","des":"Tricky","id":"tricky"},{"un":"Hard","des":"Hard","id":"hard"},{"un":"Fiendish","des":"Fiendish","id":"fiendish"}],"vides":"the a an it is s am m are its","pluriel":"s$"};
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

const solution = (n, e, trouvee, autre, jour) => {
  return tete(n, e, trouvee, jour) +
    `<p class="mot" role="heading" aria-level="2" tabindex="-1">${e.mot.replace(/\b(le|la|les|de|et|the|der|die|das)\s/gi, '$1\u00a0').replace(/, /g, ',\u00a0').replace(/\S+-\S+/g, '<span class="bloc">$&</span>')}</p>` +
    `<ol class="vers">${e.vers.map((v, i) =>
      `<li><span>${v}</span>${e.sens[i] ? ` <b class="sens" style="--i:${i}">${e.sens[i]}</b>` : ''}</li>`).join('')}</ol>` +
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
  const DONNEES = 'eyJkZWJ1dCI6IjIwMjYtMTItMjYiLCJvcmRyZSI6WzIsMywxLDQsNiw3LDUsOF0sImVuaWdtZXMiOlt7Im1vdCI6IlNwcmluZyIsIm5pdmVhdSI6MSwidmVycyI6WyJJIGJyaW5nIHRoZSBibG9zc29tIHdoZW4gdGhlIGZyb3N0IGhhcyBnb25lOyIsIknigJltIGNvaWxlZCBpbnNpZGUgdGhlIGJlZCB5b3XigJlyZSBseWluZyBvbjsiLCJJ4oCZbSB3aGVyZSBhIHJpdmVyIGJ1YmJsZXMgZnJvbSB0aGUgZ3JvdW5kOyIsIkFuZCBpbiB5b3VyIHN0ZXAsIEkgc2hvdyB0aGVyZeKAmXMgam95IGFyb3VuZC4iXSwic2VucyI6WyJTcHJpbmcsIHRoZSBzZWFzb24iLCJBIGJlZCBzcHJpbmciLCJBIHNwcmluZywgd2hlcmUgYSByaXZlciByaXNlcyIsIkEgc3ByaW5nIGluIHlvdXIgc3RlcCJdLCJpbmRpY2UiOiJJIGNvbWUganVzdCBiZWZvcmUgc3VtbWVyLiIsImFjY2VwdGUiOlsic3ByaW5ndGltZSJdLCJwcmVzIjpbInN1bW1lciIsInNlYXNvbiIsImNvaWwiLCJzb3VyY2UiLCJ3ZWxsIiwiYXV0dW1uIiwid2ludGVyIiwibGVhcCIsImp1bXAiLCJib3VuY2UiLCJmb3VudGFpbiIsIm1hdHRyZXNzIiwic3BydW5nIl19LHsibW90IjoiQmlsbCIsIm5pdmVhdSI6MiwidmVycyI6WyJUaGUgZHVjayB3ZWFycyBtZSwgYW5kIG5ldmVyIGhhcyB0byBwYXk7IiwiVGhlIHdhaXRlciBicmluZ3MgbWUgb24gYSBsaXR0bGUgdHJheTsiLCJVbnRpbCB0aGUgSG91c2UgaGFzIHZvdGVkLCBJ4oCZbSBub3QgbGF3IGF0IGFsbDsiLCJBbmQgV2lsbGlhbSBiZWNvbWVzIG1lIHdoZW4gaGlzIG9sZCBmcmllbmRzIGNhbGwuIl0sInNlbnMiOlsiQSBkdWNr4oCZcyBiaWxsIiwiVGhlIGJpbGwsIHBsZWFzZSIsIkEgYmlsbCBiZWZvcmUgUGFybGlhbWVudCIsIkJpbGwsIHNob3J0IGZvciBXaWxsaWFtIl0sImluZGljZSI6IkluIGEgcmVzdGF1cmFudCwgeW91IGFzayBmb3IgbWUgd2hlbiB5b3XigJl2ZSBmaW5pc2hlZC4iLCJwcmVzIjpbImJlYWsiLCJjaGVjayIsImNoZXF1ZSIsImludm9pY2UiLCJsYXciLCJhY3QiLCJ3aWxsaWFtIiwid2lsbCIsInJlY2VpcHQiLCJ0YWIiLCJub3RlIiwiYmlsbHkiLCJ0aXAiXX0seyJtb3QiOiJTZWNvbmQiLCJuaXZlYXUiOjMsInZlcnMiOlsiQmxpbmssIGFuZCBJIGFtIG92ZXIgYW5kIGRvbmU7IiwiSSB0YWtlIHRoZSBzaWx2ZXIgd2hlbiB0aGUgZ29sZCBpcyB3b247IiwiTXkgaGFuZCBnb2VzIGZhc3Rlc3Qgcm91bmQgdGhlIGNsb2NrLCBpdOKAmXMgdHJ1ZTsiLCJZZXQgbm90aGluZyBib3VnaHQgZnJvbSBpdCBpcyBldmVyIG5ldy4iXSwic2VucyI6WyJBIHNlY29uZCIsIlNlY29uZCBwbGFjZSIsIlRoZSBzZWNvbmQgaGFuZCBvZiBhIGNsb2NrIiwiU2Vjb25kLWhhbmQiXSwiaW5kaWNlIjoiSXQgdGFrZXMgc2l4dHkgb2YgbWUgdG8gbWFrZSBhIG1pbnV0ZS4iLCJhY2NlcHRlIjpbIjJuZCJdLCJwcmVzIjpbIm1pbnV0ZSIsIm1vbWVudCIsImluc3RhbnQiLCJzaWx2ZXIiLCJob3VyIiwidGltZSIsImZpcnN0IiwidGhpcmQiLCJ1c2VkIiwicnVubmVyIiwidHdvIl19LHsibW90IjoiWCIsIm5pdmVhdSI6NCwidmVycyI6WyJBIHBpcmF0ZSBkcmF3cyBtZSB3aGVyZSB0aGUgZ29sZCB3YXMgZHVnOyIsIkEgbG92ZXIgc2VuZHMgbWUgd2hlbiBzaGUgY2Fubm90IGh1ZzsiLCJUbyBSb21hbnMsIEkgd2FzIHdvcnRoIHR3byBvcGVuIGhhbmRzOyIsIkFuZCDigJxmaW5kIG1lIeKAnSBpcyB3aGF0IGFsZ2VicmEgZGVtYW5kcy4iXSwic2VucyI6WyJYIG1hcmtzIHRoZSBzcG90IiwieCwgYSBraXNzIiwiWCwgdGhlIFJvbWFuIHRlbiIsIkZpbmQgeCJdLCJpbmRpY2UiOiJJ4oCZbSB0aGUgdGhpcmQgbGV0dGVyIGZyb20gdGhlIGVuZCBvZiB0aGUgYWxwaGFiZXQuIiwiYWNjZXB0ZSI6WyJsZXR0ZXIgeCIsImV4Il0sInByZXMiOlsiY3Jvc3MiLCJraXNzIiwidGVuIiwiMTAiLCJ5IiwieiIsInQiLCJ1bmtub3duIiwidHJlYXN1cmUiLCJzcG90IiwicGx1cyIsIm1hcCJdfSx7Im1vdCI6IkJhcmsiLCJuaXZlYXUiOjEsInZlcnMiOlsiQSBzdHJhbmdlcuKAmXMga25vY2sgd2lsbCBicmluZyBtZSwgbG91ZCBhbmQgY2xlYXI7IiwiVGhleSBzYXkgSeKAmW0gd29yc2UgdGhhbiBhbnkgYml0ZSB5b3XigJlkIGZlYXI7IiwiSeKAmW0gdGhlIHJvdWdoIGNvYXQgdGhhdCBrZWVwcyBhIHRyZWUgZnJvbSBoYXJtOyIsIkFuZCB1cCB0aGUgd3Jvbmcgb25lLCBJ4oCZbSBhIGZhbHNlIGFsYXJtLiJdLCJzZW5zIjpbIkEgZG9n4oCZcyBiYXJrIiwiSGlzIGJhcmsgaXMgd29yc2UgdGhhbiBoaXMgYml0ZSIsIlRoZSBiYXJrIG9mIGEgdHJlZSIsIkJhcmtpbmcgdXAgdGhlIHdyb25nIHRyZWUiXSwiaW5kaWNlIjoiQSBkb2cgZG9lcyBpdDsgYSB0cmVlIHdlYXJzIGl0LiIsImFjY2VwdGUiOlsiYmFya2luZyJdLCJwcmVzIjpbImJpdGUiLCJkb2ciLCJ3b29mIiwiZ3Jvd2wiLCJ0cmVlIiwic2tpbiIsInJpbmQiLCJob3dsIiwidHJ1bmsiLCJiZWxsIiwiYWxhcm0iXX0seyJtb3QiOiJFaWdodCIsIm5pdmVhdSI6MiwidmVycyI6WyJUdXJuIG1lIG9uIG15IHNpZGU6IEnigJltIGluZmluaXR5OyIsIkEgc3BpZGVyIGNvdW50cyBoZXIgbGVncywgYW5kIHN0b3BzIGF0IG1lOyIsIlNldmVuIGRpZCBtZSB0byBuaW5lLCBhcyB0aGUgb2xkIGpva2UgZ29lczsiLCJBbmQgYWZ0ZXIgbWUsIHRoaW4gbWludHMgY29tZSBvdXQgaW4gdGlkeSByb3dzLiJdLCJzZW5zIjpbIjggb24gaXRzIHNpZGU6IOKIniIsIkEgc3BpZGVy4oCZcyBlaWdodCBsZWdzIiwiU2V2ZW4gYXRlIG5pbmUiLCJBZnRlciBFaWdodCBtaW50cyJdLCJpbmRpY2UiOiJJIGNvbWUgc3RyYWlnaHQgYWZ0ZXIgc2V2ZW4uIiwiYWNjZXB0ZSI6WyI4IiwiYXRlIl0sInByZXMiOlsic2V2ZW4iLCJuaW5lIiwiaW5maW5pdHkiLCJvY3RvcHVzIiwic3BpZGVyIiwiemVybyIsInRlbiIsIjciLCI5IiwiZWF0Il19LHsibW90IjoiQm93Iiwibml2ZWF1IjozLCJ2ZXJzIjpbIkkgcmh5bWUgd2l0aCDigJhub3figJkgd2hlbiBhY3RvcnMgdGFrZSBtZSwgYmVuZGluZyBsb3c7IiwiQW5kIHdoZW4gYSBzaGlwIGN1dHMgdGhyb3VnaCB0aGUgd2F2ZXMsIEnigJltIGZpcnN0IHRvIGdvOyIsIkkgcmh5bWUgd2l0aCDigJhub+KAmSB3aGVuIGFycm93cyBuZWVkIGEgc3RyaW5nOyIsIkFuZCBvbmx5IHdpdGggbXkgaGVscCBjYW4gYSB2aW9saW4gc2luZy4iXSwic2VucyI6WyJUbyB0YWtlIGEgYm93IiwiVGhlIGJvdyBvZiBhIHNoaXAiLCJBIGJvdyBhbmQgYXJyb3ciLCJBIHZpb2xpbiBib3ciXSwiaW5kaWNlIjoiSeKAmW0gYWxzbyB0aGUga25vdCBvbiB0b3Agb2YgYSBwcmVzZW50LiIsInByZXMiOlsiYXJyb3ciLCJjdXJ0c3kiLCJwcm93Iiwic3Rlcm4iLCJyaWJib24iLCJrbm90IiwidmlvbGluIiwicm93IiwiYm91Z2giLCJ0aWUiLCJmcm9udCIsInN0cmluZyIsImFyY2hlciJdfSx7Im1vdCI6IkksIGV5ZSwgYXllIiwibml2ZWF1Ijo0LCJ2ZXJzIjpbIkEgUm9tYW4gd3JvdGUgbWUgd2hlbiBoZSBjb3VudGVkIG9uZTsiLCJZb3Ugc3RhcnQgd2l0aCBtZSB0byB0ZWxsIHdoYXQgeW91IGhhdmUgZG9uZTsiLCJBIG5lZWRsZSBoYXMgbWUsIHRob3VnaCBpdCBjYW5ub3Qgc2VlOyIsIkFuZCBzYWlsb3JzIHNheSBtZSB0d2ljZSwgb2JlZGllbnRseS4iXSwic2VucyI6WyJJLCB0aGUgUm9tYW4gb25lIiwi4oCcSSBjYW1lLCBJIHNhdywgSSBkaWTigJ0iLCJUaGUgZXllIG9mIGEgbmVlZGxlIiwi4oCcQXllLCBheWUsIHNpciHigJ0iXSwiaW5kaWNlIjoiT25lIG9mIHVzIHNpdHMgb24gZWl0aGVyIHNpZGUgb2YgeW91ciBub3NlLiIsInF1ZXN0aW9uIjoiV2hhdCBhcmUgd2U/Iiwibm90ZSI6IlRocmVlIHdvcmRzLCBvbmUgc291bmQuIiwiYWNjZXB0ZSI6WyJpIiwiZXllIiwiYXllIiwiYXkiLCJsZXR0ZXIgaSIsImkgZXllIiwiZXllIGkiLCJleWUgYXllIiwiYXllIGF5ZSJdLCJwcmVzIjpbIm9uZSIsIm1lIiwieWVzIiwibmVlZGxlIiwieW91IiwiY2FwdGFpbiIsIjEiLCJub3NlIiwiZWFyIl19XX0=';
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
  const relire = () => { try { etat = JSON.parse(localStorage.getItem(L.cle)) || {}; } catch (e) {} };
  relire();
  const noter = (n, champs) => {
    etat[n] = { ...etat[n], ...champs };
    try { localStorage.setItem(L.cle, JSON.stringify(etat)); } catch (e) {}
  };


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
      main.innerHTML = solution(n, e, s.r === 't', autre(n), aujourdhui);
      main.className = 'fini' + (anime ? ' vient' : '');
      ajuster();
      document.fonts.ready.then(ajuster);
      onresize = ajuster;
      $('[data-partage]').onclick = partager;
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

      if (aujourdhui) {
        let vu; try { vu = sessionStorage.getItem(L.vu); sessionStorage.setItem(L.vu, rang); } catch (err) {}
        if (vu === String(rang) || calme) poser(reste());
        else { poser(1); couler(reste(), 1500, descendre, 250); }
      }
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
      if (!course && !(etat[n] && etat[n].r)) poser(reste());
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
