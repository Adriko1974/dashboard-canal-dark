// Page logic: loads data, computes "today" and renders the dashboard.
// Business rules live in rules.js; this file only touches the DOM.

import {
  STAGES,
  STAGE_LABELS,
  isOverdue,
  countOverdue,
  getNextToPublish,
  countByStage,
  sortByDueDate,
  formatDateBR,
} from "./rules.js";

const DATA_URL = "data/videos.json";
const LOAD_ERROR_MESSAGE =
  "Não foi possível carregar os dados dos vídeos. " +
  "Verifique se a página está aberta pelo servidor local (python -m http.server).";

// The only source of "today": local time, built from date parts.
// Never use toISOString(), which is UTC and can shift the day.
function getToday() {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function loadVideos() {
  const response = await fetch(DATA_URL);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = await response.json();
  if (!data || !Array.isArray(data.videos)) {
    throw new Error("Invalid data file: missing videos array");
  }
  return data.videos;
}

// Small helper: creates an element with an optional class and text.
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderOverdueCount(videos, today) {
  document.getElementById("overdue-count").textContent = String(
    countOverdue(videos, today),
  );
}

function renderStageCounts(videos) {
  const counts = countByStage(videos);
  const list = document.getElementById("stage-counts");
  list.replaceChildren();
  for (const stage of STAGES) {
    const item = createElement("li", "stage-counts__item");
    item.append(
      createElement("span", "stage-counts__label", STAGE_LABELS[stage]),
      createElement("strong", "stage-counts__value", String(counts[stage])),
    );
    list.append(item);
  }
}

function renderNextToPublish(videos, today) {
  const container = document.getElementById("next-video");
  container.replaceChildren();
  const next = getNextToPublish(videos, today);
  if (next === null) {
    container.append(createElement("p", "empty", "Nenhum vídeo programado"));
    return;
  }
  container.append(
    createElement("p", "next__title", next.title),
    createElement("p", "meta", `${next.theme} · ${STAGE_LABELS[next.stage]}`),
    createElement("p", "meta", `Data: ${formatDateBR(next.dueDate)}`),
  );
}

function renderVideoList(videos, today) {
  const list = document.getElementById("video-list");
  list.replaceChildren();
  for (const video of sortByDueDate(videos)) {
    const overdue = isOverdue(video, today);
    const item = createElement("li", overdue ? "video is-overdue" : "video");

    const header = createElement("div", "video__header");
    header.append(createElement("h3", "video__title", video.title));
    if (overdue) {
      header.append(createElement("span", "badge badge--overdue", "Atrasado"));
    }

    const details = createElement("p", "meta");
    details.append(
      createElement("span", "video__theme", video.theme),
      document.createTextNode(" · "),
      createElement("span", "video__date", formatDateBR(video.dueDate)),
      document.createTextNode(" · "),
      createElement(
        "span",
        `stage stage--${video.stage}`,
        STAGE_LABELS[video.stage] ?? video.stage,
      ),
    );

    item.append(header, details);
    list.append(item);
  }
}

function showError(message) {
  const error = document.getElementById("error");
  error.textContent = message;
  error.hidden = false;
  document.getElementById("content").hidden = true;
}

async function init() {
  const today = getToday();
  document.getElementById("today-label").textContent = formatDateBR(today);

  let videos;
  try {
    videos = await loadVideos();
  } catch (error) {
    console.warn("Failed to load videos:", error);
    showError(LOAD_ERROR_MESSAGE);
    return;
  }

  renderOverdueCount(videos, today);
  renderStageCounts(videos);
  renderNextToPublish(videos, today);
  renderVideoList(videos, today);
}

init();
