"use strict";

const form = document.getElementById("wordlgen-form");
const input = document.getElementById("word-input");
const statusEl = document.getElementById("status");
const pathEl = document.getElementById("output-path");

function setStatus(message, tone = "neutral") {
  statusEl.textContent = message;
  statusEl.dataset.tone = tone;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus("Generating…", "neutral");
  pathEl.textContent = "";

  const word = input.value;
  const result = await globalThis.wordlgen.generate(word);

  if (!result.ok) {
    setStatus(result.message, "error");
    return;
  }

  setStatus(result.message, "success");
  pathEl.textContent = result.outputPath || "";
});
