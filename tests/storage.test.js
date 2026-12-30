import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadStoredVideos, saveVideos } from "../src/storage.js";

const KEY = "dashboardCanalDark.videos";

const VIDEOS = [
  {
    id: "v001",
    title: "O farol que ninguém visita",
    theme: "Mistérios",
    dueDate: "2026-12-20",
    stage: "script",
  },
  {
    id: "v002",
    title: "A noiva da estrada velha",
    theme: "Lendas urbanas",
    dueDate: "2027-03-15",
    stage: "idea",
  },
];

function useStorage(storage) {
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
    writable: true,
  });
}

function makeFakeStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
  };
}

const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

beforeEach(() => {
  useStorage(makeFakeStorage());
});

afterEach(() => {
  if (originalDescriptor) {
    Object.defineProperty(globalThis, "localStorage", originalDescriptor);
  } else {
    delete globalThis.localStorage;
  }
});

describe("loadStoredVideos", () => {
  test("missing key returns null", () => {
    assert.equal(loadStoredVideos(), null);
  });

  test("invalid content returns null", () => {
    for (const text of ["lixo", "", '{"version":2,"videos":[]}']) {
      localStorage.setItem(KEY, text);
      assert.equal(loadStoredVideos(), null, `text "${text}"`);
    }
  });

  test("returns null when reading throws", () => {
    useStorage({
      getItem() {
        throw new Error("blocked");
      },
    });
    assert.equal(loadStoredVideos(), null);
  });
});

describe("saveVideos", () => {
  test("saved videos are read back unchanged", () => {
    assert.equal(saveVideos(VIDEOS), true);
    assert.deepEqual(loadStoredVideos(), VIDEOS);
  });

  test("an empty list is saved and read back", () => {
    assert.equal(saveVideos([]), true);
    assert.deepEqual(loadStoredVideos(), []);
  });

  test("writes the data file format", () => {
    saveVideos(VIDEOS);
    assert.deepEqual(JSON.parse(localStorage.getItem(KEY)), { version: 1, videos: VIDEOS });
  });

  test("returns false when writing throws", () => {
    useStorage({
      setItem() {
        throw new Error("quota exceeded");
      },
    });
    assert.equal(saveVideos(VIDEOS), false);
  });
});
