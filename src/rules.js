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
