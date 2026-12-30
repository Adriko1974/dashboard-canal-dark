// Browser storage: reads and writes the videos in the data file format.
// Validation belongs to parseVideosFile in rules.js; there is no DOM here.

import { parseVideosFile } from "./rules.js";

const STORAGE_KEY = "dashboardCanalDark.videos";
const FILE_VERSION = 1;

// Returns the stored videos, or null when the key is missing, the content
// is invalid or the browser blocks access to the storage.
export function loadStoredVideos() {
  let text;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (text === null) {
    return null;
  }
  const result = parseVideosFile(text);
  return result.ok ? result.videos : null;
}

// Returns true when saved, false when the browser refuses the write
// (storage blocked or full).
export function saveVideos(videos) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: FILE_VERSION, videos }),
    );
    return true;
  } catch {
    return false;
  }
}
