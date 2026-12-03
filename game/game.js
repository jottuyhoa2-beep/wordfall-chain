// game.js — Wordfall Chain v2. One job: play a 90-second round.
// Twist, v2 (Zhen 03/12: v1 was too plain, any typed word counted):
// words are NOT typed free. You trace them on a 5x5 letter board, tile
// by tile, each next tile touching the last. A word you use VANISHES,
// the letters above fall down, new letters drop in. And the next word
// must still start with the last letter of the word before it.
// Random typing cannot work: a word must be on the board, traceable,
// in the word list, and start with the required letter.
import { WORD_LIST, WORD_SET, LETTER_VALUES, wordsStartingWith } from "./words.js";
import { soundGood, soundBad, soundFever, soundTick, soundEnd, setMuted, isMuted } from "./audio.js";

const GAME_SECONDS = 90;
const ROWS = 5, COLS = 5;
const $ = (id) => document.getElementById(id);
const PREFIX_SET = new Set();
for (const w of WORD_LIST) for (let i = 1; i <= w.length; i++) PREFIX_SET.add(w.slice(0, i));

const state = {
  playing: false, score: 0, words: [], used: new Set(),
  required: "", streak: 0, bestStreak: 0, hintsLeft: 3,
  timeLeft: GAME_SECONDS, timer: null, feverUntil: 0, feverOn: false,
  longest: "", board: [], trace: [],
};
const params = new URLSearchParams(location.search);
const idx = (r, c) => r * COLS + c;
const rc = (i) => [Math.floor(i / COLS), i % COLS];
function adjacent(a, b) {
  const [r1, c1] = rc(a), [r2, c2] = rc(b);
  return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) === 1;
}
function randomLetter() {
  const bag = "EEEEAAAAIIOOONNRRTTLLSSUUDDGG BBCCMMPF HVWYKJXQZ".replace(/ /g, "");
  return bag[Math.floor(Math.random() * bag.length)];
}
function randomPath(len) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const path = [Math.floor(Math.random() * ROWS * COLS)];
    while (path.length < len) {
      const [r, c] = rc(path[path.length - 1]);
      const opts = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const ni = idx(nr, nc);
        if (!path.includes(ni)) opts.push(ni);
      }
      if (!opts.length) break;
      path.push(opts[Math.floor(Math.random() * opts.length)]);
    }
    if (path.length === len) return path;
  }
  return null;
}
function makeBoard(seedWord) {
  const board = Array.from({ length: ROWS * COLS }, () => randomLetter());
  if (seedWord) {
    const path = randomPath(seedWord.length);
    if (path) path.forEach((cell, i) => { board[cell] = seedWord[i].toUpperCase(); });
  }
  return board;
}
// Find a playable word on the board starting with `letter`, by tracing.
function findWordOnBoard(letter) {
  const L = letter.toUpperCase();
  const dfs = (cell, word, path, seen) => {
    if (word.length >= 3 && WORD_SET.has(word.toLowerCase())) return { word, path: [...path] };
    if (word.length >= 6) return null;
    const [r, c] = rc(cell);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const ni = idx(nr, nc);
      if (seen.has(ni)) continue;
      const nw = word + state.board[ni];
      if (!PREFIX_SET.has(nw.toLowerCase())) continue;
      seen.add(ni); path.push(ni);
      const hit = dfs(ni, nw, path, seen);
      if (hit) return hit;
      path.pop(); seen.delete(ni);
    }
    return null;
  };
  for (let i = 0; i < state.board.length; i++) {
    if (state.board[i] !== L) continue;
    const hit = dfs(i, L, [i], new Set([i]));
    if (hit) return hit;
  }
  return null;
}
function ensurePlayable() {
  if (findWordOnBoard(state.required)) return true;
  const options = wordsStartingWith(state.required).filter(w => w.length >= 3 && w.length <= 5);
  const seed = options[Math.floor(Math.random() * options.length)] || "sun";
  state.board = makeBoard(seed);
  return false;
}
function letterScore(word) {
  return [...word.toUpperCase()].reduce((s, ch) => s + (LETTER_VALUES[ch] || 1), 0);
}
function scoreFor(word) {
  const base = letterScore(word) + (word.length >= 6 ? 10 : word.length === 5 ? 5 : 0);
  let pts = base + Math.min(state.streak, 8) * 2;
  if (state.feverOn) pts *= 2;
  return pts;
}
function rankFor(score, count) {
  if (score >= 300) return "Chain Master";
  if (score >= 200) return "Word Weaver";
  if (score >= 120) return "Letter Linker";
  if (count >= 8) return "Steady Chainer";
  return "First Link";
}
function show(id, on) { $(id).classList.toggle("hidden", !on); }
function feedback(msg, kind) {
  const el = $("feedback"); el.textContent = msg; el.className = kind || "info";
}
function traceWord() { return state.trace.map(i => state.board[i]).join("").toLowerCase(); }
function render() {
  $("score").textContent = state.score;
  $("wordCount").textContent = state.words.length;
  $("streak").textContent = state.streak;
  $("time").textContent = state.timeLeft + "s";
  $("timerFill").style.width = (state.timeLeft / GAME_SECONDS * 100) + "%";
  $("timerBar").classList.toggle("low", state.timeLeft <= 10);
  $("reqLetter").textContent = state.required;
  $("hintsLeft").textContent = state.hintsLeft;
  $("feverBox").classList.toggle("on", state.feverOn);
  const boardEl = $("board"); boardEl.innerHTML = "";
  state.board.forEach((ch, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cell" + (state.trace.includes(i) ? " picked" : "");
    const pos = state.trace.indexOf(i);
    b.innerHTML = ch + "<small>" + (LETTER_VALUES[ch] || 1) + "</small>" + (pos >= 0 ? "<span class='ord'>" + (pos + 1) + "</span>" : "");
    b.onclick = () => clickCell(i);
    boardEl.appendChild(b);
  });
  const w = traceWord();
  $("traced").textContent = w ? w.toUpperCase() : "Tap tiles on the board…";
  $("submitBtn").disabled = w.length < 3;
  const chain = $("chain"); chain.innerHTML = "";
  state.words.forEach((entry, i) => {
    if (i) { const a = document.createElement("span"); a.className = "chainarrow"; a.textContent = "→"; chain.appendChild(a); }
    const s = document.createElement("span"); s.className = "chainword";
    s.innerHTML = entry.word.toUpperCase() + " <small>+" + entry.points + "</small>";
    chain.appendChild(s);
  });
}
function pickStartLetter() {
  const easy = "AEINRSTLMOCDPBFGH";
  return easy[Math.floor(Math.random() * easy.length)];
}
function startGame() {
  Object.assign(state, {
    playing: true, score: 0, words: [], used: new Set(),
    required: pickStartLetter(), streak: 0, bestStreak: 0, hintsLeft: 3,
    timeLeft: GAME_SECONDS, feverUntil: 0, feverOn: false, longest: "", trace: [],
  });
  const seed = (wordsStartingWith(state.required).filter(w => w.length >= 3 && w.length <= 5)[0]) || "sun";
  state.board = makeBoard(seed);
  ensurePlayable();
  show("startScreen", false); show("endScreen", false); show("gameScreen", true);
  feedback("First word must start with " + state.required + " — tap its tile on the board.", "info");
  render();
  clearInterval(state.timer);
  state.timer = setInterval(tick, 1000);
}
function tick() {
  if (!state.playing) return;
  state.timeLeft--;
  state.feverOn = Date.now() < state.feverUntil;
  if (state.timeLeft === 10) soundTick();
  if (state.timeLeft <= 0) { endGame(); return; }
  render();
}
function endGame() {
  state.playing = false; clearInterval(state.timer); soundEnd();
  const best = Number(localStorage.getItem("wordfallBest") || 0);
  const isBest = state.score > best;
  if (isBest) localStorage.setItem("wordfallBest", String(state.score));
  show("gameScreen", false); show("endScreen", true);
  $("finalScore").textContent = state.score;
  $("finalWords").textContent = state.words.length;
  $("finalLongest").textContent = (state.longest || "—").toUpperCase();
  $("finalBestChain").textContent = state.bestStreak;
  $("finalRank").textContent = rankFor(state.score, state.words.length);
  $("finalBest").textContent = Math.max(best, state.score) + (isBest ? " — new best!" : "");
  const list = $("finalList"); list.innerHTML = "";
  state.words.forEach(entry => {
    const li = document.createElement("li");
    li.textContent = entry.word.toUpperCase() + "  (+" + entry.points + ")";
    list.appendChild(li);
  });
}
function clickCell(i) {
  if (!state.playing) return;
  const pos = state.trace.indexOf(i);
  if (pos >= 0) {
    if (pos === state.trace.length - 1) state.trace.pop();
    render(); return;
  }
  if (!state.trace.length) {
    if (state.board[i] !== state.required) {
      feedback("First tile must be " + state.required + " — the last letter of the word before it.", "bad");
      soundBad(); return;
    }
  } else if (!adjacent(state.trace[state.trace.length - 1], i)) {
    feedback("Tiles must touch — pick a tile next to the last one, corners count.", "bad");
    soundBad(); return;
  }
  state.trace.push(i);
  render();
}
function clearTrace() { state.trace = []; render(); }
function fallAndRefill(removed) {
  for (let c = 0; c < COLS; c++) {
    const kept = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      const i = idx(r, c);
      if (!removed.has(i)) kept.push(state.board[i]);
    }
    for (let r = ROWS - 1, k = 0; r >= 0; r--, k++) {
      state.board[idx(r, c)] = k < kept.length ? kept[k] : randomLetter();
    }
  }
}
function submitWord() {
  if (!state.playing || state.trace.length < 3) return;
  const word = traceWord();
  if (word[0].toUpperCase() !== state.required) { feedback("It must start with " + state.required + ".", "bad"); soundBad(); state.streak = 0; clearTrace(); return; }
  if (state.used.has(word)) { feedback("Already used. Find a fresh word.", "bad"); soundBad(); state.streak = 0; clearTrace(); return; }
  if (!WORD_SET.has(word)) {
    feedback(word.toUpperCase() + " is not in this game's word list. Try another trace.", "bad");
    soundBad(); state.streak = 0; clearTrace(); return;
  }
  const removed = new Set(state.trace);
  state.streak++; state.bestStreak = Math.max(state.bestStreak, state.streak);
  const pts = scoreFor(word);
  state.score += pts;
  state.words.push({ word, points: pts });
  state.used.add(word);
  if (word.length > state.longest.length) state.longest = word;
  state.required = word[word.length - 1].toUpperCase();
  state.trace = [];
  fallAndRefill(removed);
  const hadPlayable = ensurePlayable();
  if (state.streak === 5 && !state.feverOn) {
    state.feverUntil = Date.now() + 10000; state.feverOn = true; soundFever();
    feedback("FEVER! 5 in a row — double points for 10 seconds!", "good");
  } else {
    soundGood();
    feedback("+" + pts + " — " + word.toUpperCase() + "! Tiles fell, new letters dropped in. Next word starts with " + state.required + "." + (hadPlayable ? "" : " Board shuffled — a word with " + state.required + " is on it."), "good");
  }
  render();
}
function hint() {
  if (!state.playing || state.hintsLeft <= 0) return;
  const hit = findWordOnBoard(state.required);
  if (!hit) { feedback("No word with " + state.required + " on this board. Use Shuffle.", "bad"); return; }
  state.hintsLeft--;
  state.trace = hit.path;
  feedback("Hint: " + hit.word.toUpperCase() + " — tap Submit to take it (" + state.hintsLeft + " hints left)", "info");
  render();
}
function shuffleBoard() {
  if (!state.playing) return;
  state.score = Math.max(0, state.score - 10);
  state.streak = 0; state.trace = [];
  const options = wordsStartingWith(state.required).filter(w => w.length >= 3 && w.length <= 5);
  const seed = options[Math.floor(Math.random() * options.length)] || "sun";
  state.board = makeBoard(seed);
  feedback("Board shuffled (−10). A word with " + state.required + " is on it.", "info");
  render();
}
// Demo states, only for the maker's screenshots: ?demo=mid, ?demo=fever, ?demo=end.
// Every demo state is reachable by real play; demo only jumps straight to it.
function applyDemo() {
  const demo = params.get("demo");
  if (!demo) return;
  state.board = ["S","U","N","E","T","E","S","T","I","G","R","A","I","N","B","T","R","E","E","O","G","O","A","T","L"];
  state.words = [
    { word: "sun", points: 8 }, { word: "nest", points: 14 }, { word: "tiger", points: 22 },
  ];
  if (demo !== "mid") state.words.push({ word: "rain", points: 16 }, { word: "night", points: 24 }, { word: "tree", points: 18 });
  state.used = new Set(state.words.map(w => w.word));
  state.score = state.words.reduce((s, w) => s + w.points, 0);
  state.streak = state.words.length; state.bestStreak = state.streak;
  state.longest = "tiger";
  state.required = demo === "mid" ? "R" : "E";
  state.timeLeft = demo === "mid" ? 61 : 47;
  state.playing = true;
  state.trace = demo === "mid" ? [10, 11, 12, 13] : [3, 2, 7, 12, 16, 17];
  if (demo === "fever") { state.feverOn = true; state.feverUntil = Date.now() + 60000; }
  if (demo === "end") { state.playing = false; state.timeLeft = 0; state.score = 128; state.trace = []; show("startScreen", false); endGame(); return; }
  show("startScreen", false); show("endScreen", false); show("gameScreen", true);
  feedback(demo === "fever" ? "FEVER! 5 in a row — double points for 10 seconds!" : "+22 — TIGER! Tiles fell, new letters dropped in. Next word starts with R.", "good");
  render();
}
$("startBtn").onclick = startGame;
$("againBtn").onclick = startGame;
$("howBtn").onclick = () => { show("startScreen", true); show("gameScreen", false); show("endScreen", false); };
$("hintBtn").onclick = hint;
$("shuffleBtn").onclick = shuffleBoard;
$("submitBtn").onclick = submitWord;
$("clearBtn").onclick = clearTrace;
$("muteBtn").onclick = () => { setMuted(!isMuted()); $("muteBtn").textContent = isMuted() ? "Sound: off" : "Sound: on"; };
$("bestScore").textContent = localStorage.getItem("wordfallBest") || "0";
applyDemo();
if (!params.get("demo")) { state.board = makeBoard("sun"); state.required = "S"; render(); }
