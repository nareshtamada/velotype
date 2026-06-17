/* words.js — level definitions, word pools, and sentence fragments.
 * Levels progressively unlock keys. Each level lists the *new* keys it adds;
 * the allowed set is cumulative. Word pools are filtered at runtime to the
 * allowed character set (see passage.js).
 */

const ROW_OF = {
  home: "asdfghjkl;",
  top:  "qwertyuiop",
  bottom: "zxcvbnm,.",
  number: "1234567890",
};

function rowForChar(ch) {
  ch = ch.toLowerCase();
  if (ROW_OF.home.includes(ch)) return "home row";
  if (ROW_OF.top.includes(ch)) return "top row";
  if (ROW_OF.bottom.includes(ch)) return "bottom row";
  if (ROW_OF.number.includes(ch)) return "number row";
  return "punctuation";
}

const LEVELS = [
  { name: "Home Row",      newKeys: "asdfjkl",           target: 18, allowCaps: false, sentences: false },
  { name: "Home Complete", newKeys: "ghASDFJKL;",        target: 22, allowCaps: false, sentences: false },
  { name: "Top Row",       newKeys: "eruiotpwqy",        target: 25, allowCaps: false, sentences: false },
  { name: "Bottom Row",    newKeys: "cvbnmxz",           target: 28, allowCaps: false, sentences: false },
  { name: "Full Letters",  newKeys: "",                  target: 32, allowCaps: true,  sentences: true  },
  { name: "Capitals",      newKeys: "",                  target: 36, allowCaps: true,  sentences: true  },
  { name: "Punctuation",   newKeys: ",.'\"!?-",          target: 40, allowCaps: true,  sentences: true  },
  { name: "Numbers",       newKeys: "1234567890",        target: 44, allowCaps: true,  sentences: true  },
  { name: "Velocity",      newKeys: "():;",              target: 52, allowCaps: true,  sentences: true  },
];

/* Difficulty presets — a global modifier applied on top of the level.
 *  ghost     : multiplies the ghost pacer's speed (how fast you must race)
 *  targetMult: scales the level's WPM target needed to clear it
 *  accGate   : accuracy % required to clear the level
 *  lenMult   : scales how many words a generated passage contains
 */
const DIFFICULTIES = {
  easy:   { name: "Easy",   ghost: 0.70, targetMult: 0.80, accGate: 90, lenMult: 0.8 },
  normal: { name: "Normal", ghost: 1.00, targetMult: 1.00, accGate: 95, lenMult: 1.0 },
  hard:   { name: "Hard",   ghost: 1.30, targetMult: 1.20, accGate: 98, lenMult: 1.3 },
};
const DIFFICULTY_ORDER = ["easy", "normal", "hard"];

/* Big general word pool — drawn from common English words.
 * passage.js filters these down to whatever the current level allows. */
const WORD_POOL = [
  // short / home-row friendly
  "a","as","ad","add","fad","lad","sad","dad","all","fall","ask","lass","flask",
  "salad","alfalfa","jak","ash","gash","glad","half","hall","jag","lag","saga",
  "the","and","for","you","are","but","not","was","his","her","one","our","out",
  "day","get","has","him","how","man","new","now","old","see","two","way","who",
  "use","work","word","this","that","with","have","from","they","know","want",
  "been","good","much","some","time","very","when","come","here","just","like",
  "long","make","many","over","such","take","than","them","well","were","what",
  "your","about","after","again","could","every","first","found","great","house",
  "large","learn","never","other","place","right","small","sound","spell","still",
  "study","their","there","these","thing","think","three","under","water","where",
  "which","while","world","would","write","years","quick","brown","fox","jump",
  "lazy","zebra","vivid","mixer","fuzzy","jazzy","blaze","crave","vexed","prize",
  "type","fast","race","speed","focus","level","skill","train","power","drive",
  "track","ghost","combo","streak","keys","pace","flow","sharp","clean","smooth",
  "code","data","logic","array","value","stack","queue","model","graph","index",
  "north","south","plant","river","stone","light","cloud","storm","grass","field",
  "music","paint","dance","laugh","dream","peace","brave","smile","grace","spark",
];

/* Sentence fragments unlocked at higher levels for real-world practice. */
const SENTENCES = [
  "The quick brown fox jumps over the lazy dog.",
  "Practice every day and your speed will follow naturally.",
  "Accuracy first, then the speed comes on its own.",
  "Keep your fingers on the home row and trust your hands.",
  "A smooth rhythm beats a frantic burst of typing.",
  "Look at the screen, not at the keyboard.",
  "Small daily gains add up to a huge difference over time.",
  "Stay calm, breathe, and let the words flow through you.",
  "Every expert typist was once a slow beginner too.",
  "Confidence grows with each clean line you complete.",
  "The best way to type faster is to stop making mistakes.",
  "Light fingers, steady pace, eyes ahead on the road.",
  "Good habits today become effortless speed tomorrow.",
  "Trust the muscle memory you are building right now.",
  "Focus on the next word, not the whole paragraph.",
];

/* Sentences that also exercise numbers and punctuation (top levels). */
const SENTENCES_HARD = [
  "In 2024, she typed 95 words per minute without a single error!",
  "Did you know? Roughly 60% of speed comes from accuracy, not haste.",
  "The score was 7-3; nobody expected such a comeback.",
  "He saved $1,250 by switching plans (a 15% drop).",
  "\"Slow is smooth, and smooth is fast,\" the coach said.",
  "Room 404 was empty, but the lights were still on.",
  "Press Ctrl+S often: you will thank yourself at 11:59 PM.",
  "Out of 100 trials, 98 landed within the target zone.",
];
