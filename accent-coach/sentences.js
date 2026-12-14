// Training sentences, each aimed at a typical difficulty for French speakers.
// `rhythm` is the "solution" for stress, written by hand: syllables separated by "·", each with a
// level: 3 = main stress of the sentence, 2 = stressed syllable, 1 = light syllable,
// 0 = reduced (function words and swallowed syllables).
export const SENTENCES = [
  { text: "I think my clothes are in the other room.",
    rhythm: "I:1 think:2 my:0 clothes:2 are:0 in:0 the:0 o:2·ther:1 room:3", focus: "th, diphtongue /əʊ/" },
  { text: "Harry has a house on the hill, and he's home in an hour.",
    rhythm: "Ha:2·rry:1 has:0 a:0 house:2 on:0 the:0 hill:3 and:0 he's:1 home:2 in:0 an:0 hour:3", focus: "h soufflé (et h muet de « hour »)" },
  { text: "The ship is cheap, but the sheep are on the beach.",
    rhythm: "The:0 ship:2 is:0 cheap:3 but:0 the:0 sheep:2 are:0 on:0 the:0 beach:3", focus: "i court / i long" },
  { text: "It's a comfortable hotel with interesting vegetables.",
    rhythm: "It's:0 a:0 com:2·for:0·ta:0·ble:0 ho:1·tel:2 with:0 inte:2·res:0·ting:0 vege:3·ta:0·bles:0", focus: "accent tonique" },
  { text: "The photographer took a photograph of the development.",
    rhythm: "The:0 pho:1·tog:2·ra:1·pher:1 took:2 a:0 pho:2·to:1·graph:1 of:0 the:0 de:1·vel:3·op:1·ment:1", focus: "accent tonique qui se déplace" },
  { text: "I don't know why the boat was so slow.",
    rhythm: "I:1 don't:2 know:2 why:2 the:0 boat:2 was:0 so:2 slow:3", focus: "diphtongue /əʊ/" },
  { text: "Are you really coming on Thursday?",
    rhythm: "Are:0 you:1 rea:2·lly:1 co:2·ming:1 on:0 Thurs:3·day:1", focus: "r, th, intonation de question" },
  { text: "I didn't say he stole the money.",
    rhythm: "I:1 di:2·dn't:1 say:2 he:1 stole:2 the:0 mo:3·ney:1", focus: "accent de phrase, /ʌ/ de money" },
  { text: "This weather is better than the other day.",
    rhythm: "This:1 wea:2·ther:1 is:0 be:2·tter:1 than:0 the:0 o:2·ther:1 day:3", focus: "th sonore /ð/" },
  { text: "My mother and brother love running on Sundays.",
    rhythm: "My:0 mo:2·ther:1 and:0 bro:2·ther:1 love:2 ru:2·nning:1 on:0 Sun:3·days:1", focus: "/ʌ/ et th sonore" },
  { text: "The girl works early on the first Thursday.",
    rhythm: "The:0 girl:2 works:2 ear:2·ly:1 on:0 the:0 first:2 Thurs:3·day:1", focus: "voyelle /ɜː/" },
  { text: "The bad cat sat on the black mat.",
    rhythm: "The:0 bad:2 cat:2 sat:2 on:0 the:0 black:2 mat:3", focus: "voyelle /æ/" },
];

// Free-speech topics: people pronounce differently when they talk than when they read.
export const PROMPTS = [
  "What did you do last weekend?",
  "Describe the place where you live.",
  "What is your favourite sport, and why?",
  "Tell me about your job or your studies.",
  "What would you do with a free month and no money worries?",
  "Describe a film or a series you watched recently.",
  "What do you usually eat in a normal day?",
  "Explain something you are good at, as if to a beginner.",
];

// File name of a sentence's model-voice reference in refs/.
export const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const FUNCTION_WORDS = new Set("he's she's that's there's you're we're they're i'll you'll my your his our their this these those some any so a an the to of in on at for from with by and or but as than that is are was were am be been has have had do does did can could will would shall should may might must it its it's i'm i've he she we they you i me him her us them my your his our their this these those there so not n't".split(" "));
// Spelling cut into as many chunks as the word has syllables, or null when the spelling does not line up.
function syllables(word, count) {
  const groups = [...word.matchAll(/[aeiouy]+/gi)].map((m) => [m.index, m.index + m[0].length]);
  const low = word.toLowerCase();
  if (groups.length === count + 1 && /[^aeiouy]e[sd]?$/.test(low) && !/[^aeiouy]le$/.test(low)) groups.pop();   // silent final e
  if (groups.length !== count || count < 2) return null;
  const cuts = [0];
  for (let i = 1; i < groups.length; i++) { const gap = groups[i][0] - groups[i - 1][1]; const at = groups[i][0]; cuts.push(at - (gap >= 2 && /^(th|ph|sh|ch|wh|gh|qu)$/.test(low.slice(at - 2, at)) ? 2 : gap > 0 ? 1 : 0)); }
  return cuts.map((c, i) => word.slice(c, cuts[i + 1] ?? word.length));
}

let STRESS = null;   // word -> one digit per syllable (1 main stress, 2 secondary, 0 none), loaded on demand
export async function loadStress(url) { try { STRESS ||= await (await fetch(url)).json(); } catch { /* word-level rhythm only */ } }
export function setStress(table) { STRESS = table; }
export const stressPattern = (word) => STRESS?.[word.toLowerCase()] || null;
export const isFunctionWord = (word) => FUNCTION_WORDS.has(word.toLowerCase());

// Automatic rhythm for any sentence: content words strong, the last one strongest, small grammar words
// swallowed; inside long words the stressed syllable comes from the pronunciation dictionary.
export function guessRhythm(text) {
  const words = text.match(/[A-Za-z']+/g) || [];
  let last = -1;
  words.forEach((w, i) => { if (!FUNCTION_WORDS.has(w.toLowerCase())) last = i; });
  return words.map((w, i) => {
    const fn = FUNCTION_WORDS.has(w.toLowerCase()), top = fn ? 1 : i === last ? 3 : 2;
    const pattern = STRESS?.[w.toLowerCase()], parts = pattern ? syllables(w, pattern.length) : null;
    if (!parts) return `${w}:${fn ? 0 : top}`;
    return parts.map((part, k) => `${part}:${pattern[k] === "1" ? top : pattern[k] === "2" && !fn ? 1 : 0}`).join("·");
  }).join(" ");
}
