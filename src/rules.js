// Business rules: pure functions only.
// Dates are "YYYY-MM-DD" strings compared as text; "today" is always a parameter.

export const STAGES = Object.freeze([
  "idea",
  "script",
  "voiceover",
  "editing",
  "thumbnail",
  "published",
]);

export const STAGE_LABELS = Object.freeze({
  idea: "Ideia",
  script: "Roteiro",
  voiceover: "Narração",
  editing: "Edição",
  thumbnail: "Thumbnail",
  published: "Publicado",
});

// R1: a video is overdue when its due day has passed and it is not published.
// A video due today is not overdue yet.
export function isOverdue(video, today) {
  return video.dueDate < today && video.stage !== "published";
}

// R2: how many videos are overdue on the given day.
export function countOverdue(videos, today) {
  return videos.filter((video) => isOverdue(video, today)).length;
}

// R3: the unpublished video with the smallest due day that is today or later.
// Ties go to the one that appears first in the list. Returns null if none qualify.
export function getNextToPublish(videos, today) {
  let next = null;
  for (const video of videos) {
    if (video.stage === "published" || video.dueDate < today) {
      continue;
    }
    // Strict "<" keeps the earlier video on ties.
    if (next === null || video.dueDate < next.dueDate) {
      next = video;
    }
  }
  return next;
}

// R4: count videos per stage. Always returns all STAGES keys, in STAGES order.
// Unknown stages are ignored and never add new keys.
export function countByStage(videos) {
  const counts = {};
  for (const stage of STAGES) {
    counts[stage] = 0;
  }
  for (const video of videos) {
    if (Object.hasOwn(counts, video.stage)) {
      counts[video.stage] += 1;
    }
  }
  return counts;
}

// R5: new array in ascending due day order. Array sort is stable,
// so videos with the same due day keep their original order.
export function sortByDueDate(videos) {
  return [...videos].sort((a, b) => {
    if (a.dueDate < b.dueDate) return -1;
    if (a.dueDate > b.dueDate) return 1;
    return 0;
  });
}

// R6: "YYYY-MM-DD" to "DD/MM/YYYY" using text operations only.
// Assumes a well-formed input (validation belongs to R7).
export function formatDateBR(date) {
  const [year, month, day] = date.split("-");
  return [day, month, year].join("/");
}

function isBlank(value) {
  return typeof value !== "string" || value.trim() === "";
}

// Format check plus month 01-12 and day 01-31. Days per month are not checked.
function isValidDueDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [, month, day] = value.split("-");
  return month >= "01" && month <= "12" && day >= "01" && day <= "31";
}

// R7: list of error messages ready for the screen; empty means valid.
// When editing, the caller removes the video's own id from existingIds.
export function validateVideo(video, existingIds) {
  const errors = [];
  if (isBlank(video.id)) {
    errors.push("Id: não pode ficar vazio.");
  } else if (existingIds.includes(video.id)) {
    errors.push(`Id: "${video.id}" já está em uso.`);
  }
  if (isBlank(video.title)) {
    errors.push("Título: não pode ficar vazio.");
  }
  if (isBlank(video.theme)) {
    errors.push("Tema: não pode ficar vazio.");
  }
  if (!isValidDueDate(video.dueDate)) {
    errors.push("Data: use uma data válida no formato AAAA-MM-DD.");
  }
  if (!STAGES.includes(video.stage)) {
    errors.push("Etapa: escolha uma etapa válida.");
  }
  return errors;
}

// R8: copy of the video moved to the next stage. A published video stays
// published, and an unknown stage is kept as is.
export function advanceStage(video) {
  const index = STAGES.indexOf(video.stage);
  if (index === -1 || index === STAGES.length - 1) {
    return { ...video };
  }
  return { ...video, stage: STAGES[index + 1] };
}

// R9: next id is "v" plus the highest existing number + 1, padded to at least
// 3 digits. Ids that do not follow the pattern are ignored.
export function nextId(videos) {
  let highest = 0;
  for (const { id } of videos) {
    if (/^v\d{3,}$/.test(id)) {
      highest = Math.max(highest, Number(id.slice(1)));
    }
  }
  return `v${String(highest + 1).padStart(3, "0")}`;
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// R10: reads a text in the data file format. Collects every error found;
// videos are numbered from 1 in the messages.
export function parseVideosFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["O arquivo não é um JSON válido."] };
  }
  if (!isPlainObject(data)) {
    return { ok: false, errors: ["O arquivo não está no formato esperado."] };
  }

  const errors = [];
  if (data.version !== 1) {
    errors.push("Versão do arquivo não suportada (esperada: 1).");
  }
  if (!Array.isArray(data.videos)) {
    errors.push("O arquivo não tem uma lista de vídeos.");
    return { ok: false, errors };
  }

  // Only ids seen before the current video count, so a duplicate is
  // reported on the repeated video and not on the first one.
  const seenIds = [];
  data.videos.forEach((video, index) => {
    const prefix = `Vídeo ${index + 1}: `;
    if (!isPlainObject(video)) {
      errors.push(`${prefix}não está no formato esperado.`);
      return;
    }
    for (const error of validateVideo(video, seenIds)) {
      errors.push(prefix + error);
    }
    seenIds.push(video.id);
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, videos: data.videos };
}
