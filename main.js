"use strict";

const { app, BrowserWindow, ipcMain, clipboard, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const https = require("node:https");
const { pathToFileURL } = require("node:url");

let mainWindow;
// no local word list cache when using live dictionary validation

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 900,
        height: 720,
        minWidth: 720,
        minHeight: 640,
        backgroundColor: "#121213",
        icon: path.join(__dirname, "assets", "icon.ico"),
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile(path.join(__dirname, "index.html"));
}

function normalizeWord(word) {
    if (!word) return "";
    return String(word).trim().toLowerCase();
}

function validateWord(word) {
  return /^[a-z]{5}$/.test(word);
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          try {
            const parsed = JSON.parse(data);
            resolve(parsed);
          } catch (error) {
            reject(error);
          }
        });
      })
      .on("error", reject);
  });
}


async function isDictionaryWord(word) {
  if (!validateWord(word)) {
    return false;
  }
  try {
    await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
    return true;
  } catch (error) {
    return false;
  }
}

function buildWordlgenHtml(targetWord) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Wordlgen</title>
  <style>
    :root {
      --bg: #121213;
      --fg: #d7dadc;
      --tile-bg: #3a3a3c;
      --tile-border: #565758;
      --correct: #538d4e;
      --present: #b59f3b;
      --absent: #3a3a3c;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
      background: var(--bg);
      color: var(--fg);
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      align-items: center;
    }
    header {
      padding: 24px 12px 12px;
      font-weight: 700;
      font-size: 24px;
      letter-spacing: 0.08em;
    }
    #board {
      display: grid;
      grid-template-rows: repeat(6, 1fr);
      gap: 8px;
      padding: 12px;
    }
    .row {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
    }
    .tile {
      width: 56px;
      height: 56px;
      border: 2px solid var(--tile-border);
      background: var(--bg);
      color: var(--fg);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .tile.filled { border-color: #878a8c; }
    .tile.correct { background: var(--correct); border-color: var(--correct); }
    .tile.present { background: var(--present); border-color: var(--present); }
    .tile.absent { background: var(--absent); border-color: var(--absent); }
    #keyboard {
      display: grid;
      grid-template-rows: repeat(3, 1fr);
      gap: 8px;
      padding: 8px 12px 24px;
      width: min(650px, 95vw);
    }
    .key-row {
      display: flex;
      gap: 6px;
      justify-content: center;
    }
    .key {
      flex: 1;
      min-width: 34px;
      height: 48px;
      background: #818384;
      color: #fff;
      border: none;
      border-radius: 4px;
      font-weight: 700;
      text-transform: uppercase;
      cursor: pointer;
    }
    .key.wide { flex: 1.5; }
    .key.correct { background: var(--correct); }
    .key.present { background: var(--present); }
    .key.absent { background: #3a3a3c; }
    #message {
      min-height: 24px;
      margin: 6px 0 0;
      font-weight: 600;
    }
    footer {
      padding-bottom: 16px;
      color: #9aa0a6;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <header>WORDLGEN</header>
  <div id="message"></div>
  <main id="board" aria-label="Wordlgen board"></main>
  <section id="keyboard" aria-label="Keyboard"></section>
  <footer>Generated locally</footer>

  <script>
    const TARGET = "${targetWord}";
    const ROWS = 6;
    const COLS = 5;

    const board = document.getElementById("board");
    const keyboard = document.getElementById("keyboard");
    const message = document.getElementById("message");

    let row = 0;
    let col = 0;
    let isGameOver = false;
    const guesses = Array.from({ length: ROWS }, () => Array(COLS).fill(""));

    const keyRows = [
      "qwertyuiop".split(""),
      "asdfghjkl".split(""),
      ["enter", ..."zxcvbnm".split(""), "back"]
    ];

    function buildBoard() {
      for (let r = 0; r < ROWS; r++) {
        const rowEl = document.createElement("div");
        rowEl.className = "row";
        rowEl.setAttribute("data-row", r);
        for (let c = 0; c < COLS; c++) {
          const tile = document.createElement("div");
          tile.className = "tile";
          tile.setAttribute("data-col", c);
          rowEl.appendChild(tile);
        }
        board.appendChild(rowEl);
      }
    }

    function buildKeyboard() {
      keyRows.forEach((keys) => {
        const rowEl = document.createElement("div");
        rowEl.className = "key-row";
        keys.forEach((k) => {
          const btn = document.createElement("button");
          btn.className = "key" + (k === "enter" || k === "back" ? " wide" : "");
          btn.textContent = k === "back" ? "⌫" : k;
          btn.setAttribute("data-key", k);
          btn.addEventListener("click", () => handleKey(k));
          rowEl.appendChild(btn);
        });
        keyboard.appendChild(rowEl);
      });
    }

    function handleKey(key) {
      if (isGameOver) return;
      if (key === "enter") return submitGuess();
      if (key === "back") return removeLetter();
      if (/^[a-z]$/.test(key)) return addLetter(key);
    }

    function addLetter(letter) {
      if (col >= COLS) return;
      guesses[row][col] = letter;
      const tile = getTile(row, col);
      tile.textContent = letter;
      tile.classList.add("filled");
      col++;
    }

    function removeLetter() {
      if (col <= 0) return;
      col--;
      guesses[row][col] = "";
      const tile = getTile(row, col);
      tile.textContent = "";
      tile.classList.remove("filled");
    }

    async function isDictionaryWord(word) {
      if (!/^[a-z]{5}$/.test(word)) {
        return false;
      }
      try {
        const response = await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + word);
        return response.ok;
      } catch (error) {
        return false;
      }
    }

    async function submitGuess() {
      const guess = guesses[row].join("");
      if (guess.length < COLS) {
        showMessage("Not enough letters");
        return;
      }
      const isValid = await isDictionaryWord(guess);
      if (!isValid) {
        showMessage("Not in dictionary");
        return;
      }
      const evaluation = evaluateGuess(guess, TARGET);
      applyEvaluation(row, guess, evaluation);
      if (guess === TARGET) {
        showMessage("You solved it!");
        isGameOver = true;
        return;
      }
      row++;
      col = 0;
      if (row >= ROWS) {
        showMessage("Answer: " + TARGET.toUpperCase());
        isGameOver = true;
      }
    }

    function evaluateGuess(guess, target) {
      const result = Array(COLS).fill("absent");
      const targetLetters = target.split("");
      const used = Array(COLS).fill(false);

      for (let i = 0; i < COLS; i++) {
        if (guess[i] === target[i]) {
          result[i] = "correct";
          used[i] = true;
        }
      }
      for (let i = 0; i < COLS; i++) {
        if (result[i] === "correct") continue;
        const idx = targetLetters.findIndex((ch, tIdx) => ch === guess[i] && !used[tIdx]);
        if (idx !== -1) {
          result[i] = "present";
          used[idx] = true;
        }
      }
      return result;
    }

    function applyEvaluation(r, guess, evaluation) {
      for (let c = 0; c < COLS; c++) {
        const tile = getTile(r, c);
        tile.classList.remove("filled");
        tile.classList.add(evaluation[c]);
        updateKey(guess[c], evaluation[c]);
      }
    }

    function updateKey(letter, state) {
      const key = keyboard.querySelector('[data-key="' + letter + '"]');
      if (!key) return;
      const priority = { correct: 3, present: 2, absent: 1 };
      const current = key.dataset.state;
      if (!current || priority[state] > priority[current]) {
        key.classList.remove("correct", "present", "absent");
        key.classList.add(state);
        key.dataset.state = state;
      }
    }

    function getTile(r, c) {
      return board.querySelector('[data-row="' + r + '"] [data-col="' + c + '"]');
    }

    function showMessage(text) {
      message.textContent = text;
      clearTimeout(showMessage._t);
      showMessage._t = setTimeout(() => (message.textContent = ""), 2000);
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter") return handleKey("enter");
      if (e.key === "Backspace") return handleKey("back");
      const key = e.key.toLowerCase();
      if (/^[a-z]$/.test(key)) handleKey(key);
    });

    buildBoard();
    buildKeyboard();
  </script>
</body>
</html>`;
}

ipcMain.handle("wordlgen:generate", async (_event, word) => {
    const normalized = normalizeWord(word);
    if (!validateWord(normalized)) {
        return { ok: false, message: "Word must be exactly 5 letters (A-Z only)." };
    }
    try {
    const isValid = await isDictionaryWord(normalized);
    if (!isValid) {
      return { ok: false, message: "Word not found in dictionary." };
    }
    const html = buildWordlgenHtml(normalized);
        const fileName = `wordlgen-${Date.now()}.html`;
        const outputPath = path.join(app.getPath("documents"), fileName);

        fs.writeFileSync(outputPath, html, "utf8");
        clipboard.writeText(html);

        const fileUrl = pathToFileURL(outputPath).toString();
        await shell.openExternal(fileUrl);

        return { ok: true, message: "Generated and copied to clipboard.", outputPath };
    } catch (error) {
        return {
            ok: false,
            message: `Failed to generate: ${error.message || "Unknown error"}`
        };
    }
});

app.whenReady().then(() => {
  createWindow();
});

app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});
