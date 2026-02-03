"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("wordlgen", {
  generate: (word) => ipcRenderer.invoke("wordlgen:generate", word)
});
