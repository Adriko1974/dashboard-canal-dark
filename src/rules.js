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
