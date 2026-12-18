import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  STAGES,
  STAGE_LABELS,
  isOverdue,
  countByStage,
} from "../src/rules.js";

const TODAY = "2026-12-18";
const YESTERDAY = "2026-12-17";
const TOMORROW = "2026-12-19";

function makeVideo(overrides = {}) {
  return {
    id: "v001",
    title: "O farol que ninguém visita",
    theme: "Mistérios",
    dueDate: TODAY,
    stage: "idea",
    ...overrides,
  };
}

describe("STAGES and STAGE_LABELS", () => {
  test("STAGES has the 6 ids in the spec order", () => {
    assert.deepEqual(
      [...STAGES],
      ["idea", "script", "voiceover", "editing", "thumbnail", "published"],
    );
  });

  test("STAGE_LABELS has a Portuguese label for every stage", () => {
    assert.deepEqual(Object.keys(STAGE_LABELS), [...STAGES]);
    assert.equal(STAGE_LABELS.voiceover, "Narração");
    assert.equal(STAGE_LABELS.published, "Publicado");
  });
});

describe("isOverdue (R1)", () => {
  test("due yesterday and in editing is overdue", () => {
    const video = makeVideo({ dueDate: YESTERDAY, stage: "editing" });
    assert.equal(isOverdue(video, TODAY), true);
  });

  test("due today is not overdue yet", () => {
    const video = makeVideo({ dueDate: TODAY, stage: "editing" });
    assert.equal(isOverdue(video, TODAY), false);
  });

  test("due tomorrow is not overdue", () => {
    const video = makeVideo({ dueDate: TOMORROW, stage: "idea" });
    assert.equal(isOverdue(video, TODAY), false);
  });

  test("published with a past due day is never overdue", () => {
    const video = makeVideo({ dueDate: "2026-10-01", stage: "published" });
    assert.equal(isOverdue(video, TODAY), false);
  });

  test("month boundary: 2026-11-30 is overdue on 2026-12-01", () => {
    const video = makeVideo({ dueDate: "2026-11-30", stage: "script" });
    assert.equal(isOverdue(video, "2026-12-01"), true);
  });

  test("year boundary: 2026-12-31 is overdue on 2027-01-01", () => {
    const video = makeVideo({ dueDate: "2026-12-31", stage: "script" });
    assert.equal(isOverdue(video, "2027-01-01"), true);
  });

  test("every non-published stage with a past due day is overdue", () => {
    const openStages = STAGES.filter((stage) => stage !== "published");
    assert.equal(openStages.length, 5);
    for (const stage of openStages) {
      const video = makeVideo({ dueDate: YESTERDAY, stage });
      assert.equal(isOverdue(video, TODAY), true, `stage ${stage}`);
    }
  });

  test("does not change the input object", () => {
    const video = Object.freeze(makeVideo({ dueDate: YESTERDAY, stage: "editing" }));
    const snapshot = structuredClone(video);
    isOverdue(video, TODAY);
    assert.deepEqual(video, snapshot);
  });
});

describe("countByStage (R4)", () => {
  const allZero = {
    idea: 0,
    script: 0,
    voiceover: 0,
    editing: 0,
    thumbnail: 0,
    published: 0,
  };

  test("empty list returns the 6 keys, all zero", () => {
    assert.deepEqual(countByStage([]), allZero);
  });

  test("all videos in the same stage", () => {
    const videos = [
      makeVideo({ id: "v001", stage: "voiceover" }),
      makeVideo({ id: "v002", stage: "voiceover" }),
      makeVideo({ id: "v003", stage: "voiceover" }),
    ];
    assert.deepEqual(countByStage(videos), { ...allZero, voiceover: 3 });
  });

  test("mixed list gives correct counts and the sum equals the list size", () => {
    const videos = [
      makeVideo({ id: "v001", stage: "idea" }),
      makeVideo({ id: "v002", stage: "script" }),
      makeVideo({ id: "v003", stage: "script" }),
      makeVideo({ id: "v004", stage: "editing" }),
      makeVideo({ id: "v005", stage: "published" }),
      makeVideo({ id: "v006", stage: "published" }),
      makeVideo({ id: "v007", stage: "published" }),
    ];
    const result = countByStage(videos);
    assert.deepEqual(result, {
      idea: 1,
      script: 2,
      voiceover: 0,
      editing: 1,
      thumbnail: 0,
      published: 3,
    });
    const sum = Object.values(result).reduce((total, n) => total + n, 0);
    assert.equal(sum, videos.length);
  });

  test("keys follow STAGES order even with unordered input", () => {
    const videos = [
      makeVideo({ id: "v001", stage: "published" }),
      makeVideo({ id: "v002", stage: "thumbnail" }),
      makeVideo({ id: "v003", stage: "idea" }),
    ];
    assert.deepEqual(Object.keys(countByStage(videos)), [...STAGES]);
  });

  test("unknown stages are ignored and add no keys", () => {
    const videos = [
      makeVideo({ id: "v001", stage: "archived" }),
      makeVideo({ id: "v002", stage: "toString" }),
      makeVideo({ id: "v003", stage: "idea" }),
    ];
    const result = countByStage(videos);
    assert.deepEqual(Object.keys(result), [...STAGES]);
    assert.deepEqual(result, { ...allZero, idea: 1 });
  });

  test("does not change the input list", () => {
    const videos = Object.freeze([
      Object.freeze(makeVideo({ id: "v001", stage: "idea" })),
      Object.freeze(makeVideo({ id: "v002", stage: "editing" })),
    ]);
    const snapshot = structuredClone(videos);
    countByStage(videos);
    assert.deepEqual(videos, snapshot);
  });
});
