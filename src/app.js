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
  parseVideosFile,
  validateVideo,
  nextId,
  advanceStage,
} from "./rules.js";
import { loadStoredVideos, saveVideos } from "./storage.js";

const DATA_URL = "data/videos.json";
const LOAD_ERROR_MESSAGE =
  "Não foi possível carregar os dados dos vídeos. " +
  "Verifique se a página está aberta pelo servidor local (python -m http.server).";
const INITIAL_SAVE_ERROR_MESSAGE = "Não foi possível salvar os dados no navegador.";
const SAVE_ERROR_MESSAGE =
  "Não foi possível salvar no navegador. As alterações não foram aplicadas.";

// Links each validateVideo message, by its prefix, to the field it refers to.
const FORM_FIELDS = [
  { prefix: "Título:", inputId: "field-title", errorId: "error-title" },
  { prefix: "Tema:", inputId: "field-theme", errorId: "error-theme" },
  { prefix: "Data:", inputId: "field-due-date", errorId: "error-due-date" },
  { prefix: "Etapa:", inputId: "field-stage", errorId: "error-stage" },
];

// Current list shown on the page. After loading, change it only through commitVideos.
let videos = [];

// Id of the video open in the form, or null when the form adds a new one.
let editingId = null;

// The only source of "today": local time, built from date parts.
// Never use toISOString(), which is UTC and can shift the day.
function getToday() {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function fetchInitialVideos() {
  const response = await fetch(DATA_URL);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const result = parseVideosFile(await response.text());
  if (!result.ok) {
    throw new Error(`Invalid data file: ${result.errors.join(" ")}`);
  }
  return result.videos;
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

// The aria-label includes the title so screen readers can tell the buttons apart.
function createVideoButton(label, video, action, onClick) {
  const button = createElement("button", "button", label);
  button.type = "button";
  button.dataset.action = action;
  button.setAttribute("aria-label", `${label}: ${video.title}`);
  button.addEventListener("click", onClick);
  return button;
}

function createVideoActions(video) {
  const actions = createElement("div", "video__actions");
  actions.append(createVideoButton("Editar", video, "edit", () => openForm(video)));
  if (video.stage !== "published") {
    actions.append(
      createVideoButton("Avançar etapa", video, "advance", () => handleAdvance(video)),
    );
  }
  return actions;
}

// The list is rebuilt on every change, so focus has to be restored by video id.
// Falls back to "Editar" when the wanted button is gone (published video).
function focusVideoButton(id, action) {
  const items = [...document.getElementById("video-list").children];
  const item = items.find((element) => element.dataset.videoId === id);
  const button =
    item?.querySelector(`[data-action="${action}"]`) ??
    item?.querySelector('[data-action="edit"]');
  button?.focus();
}

function renderVideoList(videos, today) {
  const list = document.getElementById("video-list");
  list.replaceChildren();
  for (const video of sortByDueDate(videos)) {
    const overdue = isOverdue(video, today);
    const item = createElement("li", overdue ? "video is-overdue" : "video");
    item.dataset.videoId = video.id;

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

    item.append(header, details, createVideoActions(video));
    list.append(item);
  }
}

function showError(message) {
  const error = document.getElementById("error");
  error.textContent = message;
  error.hidden = false;
  document.getElementById("content").hidden = true;
}

// Unlike showError, keeps the page content visible.
function showSaveError(message) {
  const error = document.getElementById("save-error");
  error.textContent = message;
  error.hidden = false;
}

function clearSaveError() {
  const error = document.getElementById("save-error");
  error.textContent = "";
  error.hidden = true;
}

function renderAll() {
  const today = getToday();
  document.getElementById("today-label").textContent = formatDateBR(today);
  renderOverdueCount(videos, today);
  renderStageCounts(videos);
  renderNextToPublish(videos, today);
  renderVideoList(videos, today);
}

// Saves first and only then updates the page, so the screen never shows
// something that was not saved. Returns whether the change was applied.
function commitVideos(newVideos) {
  if (!saveVideos(newVideos)) {
    showSaveError(SAVE_ERROR_MESSAGE);
    // The message is at the top of the page, possibly far from the form.
    document.getElementById("save-error").scrollIntoView({ block: "nearest" });
    return false;
  }
  videos = newVideos;
  clearSaveError();
  renderAll();
  return true;
}

function clearFormErrors() {
  document.getElementById("form-error").textContent = "";
  for (const { inputId, errorId } of FORM_FIELDS) {
    document.getElementById(inputId).removeAttribute("aria-invalid");
    document.getElementById(errorId).textContent = "";
  }
}

// Shows each error next to its field and focuses the first invalid one.
// An error without a matching field goes to the general form message.
function showFormErrors(errors) {
  clearFormErrors();
  const generalErrors = [];
  let firstInvalid = null;
  for (const error of errors) {
    const field = FORM_FIELDS.find(({ prefix }) => error.startsWith(prefix));
    if (!field) {
      generalErrors.push(error);
      continue;
    }
    const input = document.getElementById(field.inputId);
    input.setAttribute("aria-invalid", "true");
    document.getElementById(field.errorId).textContent = error;
    firstInvalid ??= input;
  }
  document.getElementById("form-error").textContent = generalErrors.join(" ");
  firstInvalid?.focus();
}

// Always starts from scratch, even when the form is already open.
function resetForm() {
  document.getElementById("video-form").reset();
  document.getElementById("field-stage").value = STAGES[0];
  clearFormErrors();
  clearSaveError();
}

// Without a video the form adds a new one; with a video it edits that one.
function openForm(video = null) {
  resetForm();
  editingId = video === null ? null : video.id;
  document.getElementById("form-title").textContent =
    video === null ? "Adicionar vídeo" : "Editar vídeo";
  if (video !== null) {
    document.getElementById("field-title").value = video.title;
    document.getElementById("field-theme").value = video.theme;
    document.getElementById("field-due-date").value = video.dueDate;
    document.getElementById("field-stage").value = video.stage;
  }
  document.getElementById("video-form").hidden = false;
  document.getElementById("field-title").focus();
}

// Focus goes back to the button that opened the form.
function closeForm() {
  const closedId = editingId;
  resetForm();
  editingId = null;
  document.getElementById("video-form").hidden = true;
  if (closedId === null) {
    document.getElementById("add-video").focus();
  } else {
    focusVideoButton(closedId, "edit");
  }
}

function readFormFields() {
  return {
    title: document.getElementById("field-title").value.trim(),
    theme: document.getElementById("field-theme").value.trim(),
    dueDate: document.getElementById("field-due-date").value,
    stage: document.getElementById("field-stage").value,
  };
}

function handleFormSubmit(event) {
  event.preventDefault();
  const isNew = editingId === null;
  const video = { id: isNew ? nextId(videos) : editingId, ...readFormFields() };
  // When adding, editingId is null and removes nothing from the list.
  const existingIds = videos.map(({ id }) => id).filter((id) => id !== editingId);
  const errors = validateVideo(video, existingIds);
  if (errors.length > 0) {
    showFormErrors(errors);
    return;
  }
  clearFormErrors();
  const newVideos = isNew ? [...videos, video] : replaceVideo(video);
  if (commitVideos(newVideos)) {
    closeForm();
  }
}

// New list with the video of the same id replaced, in the same position.
function replaceVideo(video) {
  return videos.map((current) => (current.id === video.id ? video : current));
}

function handleAdvance(video) {
  const advanced = advanceStage(video);
  if (!commitVideos(replaceVideo(advanced))) {
    return;
  }
  // Keeps the open form in step, so saving it does not undo the advance.
  if (editingId === advanced.id) {
    document.getElementById("field-stage").value = advanced.stage;
  }
  focusVideoButton(advanced.id, "advance");
}

function setUpForm() {
  const stageSelect = document.getElementById("field-stage");
  for (const stage of STAGES) {
    const option = createElement("option", "", STAGE_LABELS[stage]);
    option.value = stage;
    stageSelect.append(option);
  }
  document.getElementById("add-video").addEventListener("click", () => openForm());
  document.getElementById("cancel-form").addEventListener("click", closeForm);
  document.getElementById("video-form").addEventListener("submit", handleFormSubmit);
}

async function init() {
  document.getElementById("today-label").textContent = formatDateBR(getToday());

  const storedVideos = loadStoredVideos();
  if (storedVideos !== null) {
    videos = storedVideos;
  } else {
    try {
      videos = await fetchInitialVideos();
    } catch (error) {
      console.warn("Failed to load videos:", error);
      showError(LOAD_ERROR_MESSAGE);
      return;
    }
    if (!saveVideos(videos)) {
      showSaveError(INITIAL_SAVE_ERROR_MESSAGE);
    }
  }

  renderAll();
  // Only after loading, so nothing can be added to a list that is not ready.
  setUpForm();
}

init();
