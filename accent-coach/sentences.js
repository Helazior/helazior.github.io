// Training sentences, each aimed at a typical difficulty for French speakers.
export const SENTENCES = [
  { text: "I think my clothes are in the other room.", focus: "th, diphtongue /əʊ/" },
  { text: "Harry has a house on the hill, and he's home in an hour.", focus: "h soufflé (et h muet de « hour »)" },
  { text: "The ship is cheap, but the sheep are on the beach.", focus: "i court / i long" },
  { text: "It's a comfortable hotel with interesting vegetables.", focus: "accent tonique" },
  { text: "The photographer took a photograph of the development.", focus: "accent tonique qui se déplace" },
  { text: "I don't know why the boat was so slow.", focus: "diphtongue /əʊ/" },
  { text: "Are you really coming on Thursday?", focus: "r, th, intonation de question" },
  { text: "I didn't say he stole the money.", focus: "accent de phrase, /ʌ/ de money" },
  { text: "This weather is better than the other day.", focus: "th sonore /ð/" },
  { text: "My mother and brother love running on Sundays.", focus: "/ʌ/ et th sonore" },
  { text: "The girl works early on the first Thursday.", focus: "voyelle /ɜː/" },
  { text: "The bad cat sat on the black mat.", focus: "voyelle /æ/" },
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
