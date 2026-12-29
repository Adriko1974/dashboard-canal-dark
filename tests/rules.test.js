import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  STAGES,
  STAGE_LABELS,
  isOverdue,
  countOverdue,
  getNextToPublish,
  countByStage,
  sortByDueDate,
  formatDateBR,
  advanceStage,
  nextId,
  validateVideo,
  parseVideosFile,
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

describe("countOverdue (R2)", () => {
  test("empty list returns 0", () => {
    assert.equal(countOverdue([], TODAY), 0);
  });

  test("no overdue videos (future, due today, published) returns 0", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: TOMORROW, stage: "idea" }),
      makeVideo({ id: "v002", dueDate: TODAY, stage: "editing" }),
      makeVideo({ id: "v003", dueDate: YESTERDAY, stage: "published" }),
    ];
    assert.equal(countOverdue(videos, TODAY), 0);
  });

  test("mixed list counts only the 2 overdue videos", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: YESTERDAY, stage: "script" }),
      makeVideo({ id: "v002", dueDate: "2026-11-10", stage: "editing" }),
      makeVideo({ id: "v003", dueDate: "2026-10-05", stage: "published" }),
      makeVideo({ id: "v004", dueDate: TODAY, stage: "voiceover" }),
      makeVideo({ id: "v005", dueDate: TOMORROW, stage: "idea" }),
    ];
    assert.equal(countOverdue(videos, TODAY), 2);
  });

  test("all overdue returns the list size", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: YESTERDAY, stage: "idea" }),
      makeVideo({ id: "v002", dueDate: "2026-11-01", stage: "thumbnail" }),
      makeVideo({ id: "v003", dueDate: "2026-10-15", stage: "script" }),
    ];
    assert.equal(countOverdue(videos, TODAY), videos.length);
  });

  test("does not change the input list", () => {
    const videos = Object.freeze([
      Object.freeze(makeVideo({ id: "v001", dueDate: YESTERDAY, stage: "idea" })),
      Object.freeze(makeVideo({ id: "v002", dueDate: TOMORROW, stage: "idea" })),
    ]);
    const snapshot = structuredClone(videos);
    countOverdue(videos, TODAY);
    assert.deepEqual(videos, snapshot);
  });
});

describe("getNextToPublish (R3)", () => {
  test("empty list returns null", () => {
    assert.equal(getNextToPublish([], TODAY), null);
  });

  test("unpublished video due today is returned", () => {
    const video = makeVideo({ id: "v001", dueDate: TODAY, stage: "editing" });
    assert.equal(getNextToPublish([video], TODAY), video);
  });

  test("due today wins over due tomorrow", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: TOMORROW, stage: "script" }),
      makeVideo({ id: "v002", dueDate: TODAY, stage: "script" }),
    ];
    assert.equal(getNextToPublish(videos, TODAY).id, "v002");
  });

  test("unordered list returns the smallest date regardless of position", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: "2027-05-10", stage: "idea" }),
      makeVideo({ id: "v002", dueDate: "2027-06-01", stage: "idea" }),
      makeVideo({ id: "v003", dueDate: "2027-03-15", stage: "idea" }),
      makeVideo({ id: "v004", dueDate: "2027-04-20", stage: "idea" }),
    ];
    assert.equal(getNextToPublish(videos, TODAY).id, "v003");
  });

  test("only overdue videos returns null", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: YESTERDAY, stage: "editing" }),
      makeVideo({ id: "v002", dueDate: "2026-11-01", stage: "idea" }),
    ];
    assert.equal(getNextToPublish(videos, TODAY), null);
  });

  test("only published videos (even with future dates) returns null", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: "2026-10-01", stage: "published" }),
      makeVideo({ id: "v002", dueDate: TODAY, stage: "published" }),
      makeVideo({ id: "v003", dueDate: "2027-04-01", stage: "published" }),
    ];
    assert.equal(getNextToPublish(videos, TODAY), null);
  });

  test("closer published video loses to a later unpublished one", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: TOMORROW, stage: "published" }),
      makeVideo({ id: "v002", dueDate: "2027-03-01", stage: "thumbnail" }),
    ];
    assert.equal(getNextToPublish(videos, TODAY).id, "v002");
  });

  test("tie on the smallest date returns the first one in the list", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: "2027-04-01", stage: "idea" }),
      makeVideo({ id: "v002", dueDate: "2027-03-01", stage: "script" }),
      makeVideo({ id: "v003", dueDate: "2027-03-01", stage: "editing" }),
    ];
    assert.equal(getNextToPublish(videos, TODAY).id, "v002");
  });

  test("does not change or reorder the input list", () => {
    const videos = Object.freeze([
      Object.freeze(makeVideo({ id: "v001", dueDate: "2027-05-01", stage: "idea" })),
      Object.freeze(makeVideo({ id: "v002", dueDate: "2027-03-01", stage: "idea" })),
    ]);
    const snapshot = structuredClone(videos);
    getNextToPublish(videos, TODAY);
    assert.deepEqual(videos, snapshot);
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

describe("sortByDueDate (R5)", () => {
  test("empty list returns an empty array", () => {
    assert.deepEqual(sortByDueDate([]), []);
  });

  test("unordered list comes back in ascending date order", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: "2027-05-10" }),
      makeVideo({ id: "v002", dueDate: "2026-10-01" }),
      makeVideo({ id: "v003", dueDate: "2027-01-01" }),
      makeVideo({ id: "v004", dueDate: "2026-12-31" }),
    ];
    const ids = sortByDueDate(videos).map((video) => video.id);
    assert.deepEqual(ids, ["v002", "v004", "v003", "v001"]);
  });

  test("equal dates keep their original order", () => {
    const videos = [
      makeVideo({ id: "v001", dueDate: "2027-03-01" }),
      makeVideo({ id: "v002", dueDate: "2026-11-01" }),
      makeVideo({ id: "v003", dueDate: "2027-03-01" }),
      makeVideo({ id: "v004", dueDate: "2027-03-01" }),
    ];
    const ids = sortByDueDate(videos).map((video) => video.id);
    assert.deepEqual(ids, ["v002", "v001", "v003", "v004"]);
  });

  test("returns a new array and does not change the input", () => {
    const videos = Object.freeze([
      Object.freeze(makeVideo({ id: "v001", dueDate: "2027-05-01" })),
      Object.freeze(makeVideo({ id: "v002", dueDate: "2027-03-01" })),
    ]);
    const snapshot = structuredClone(videos);
    const sorted = sortByDueDate(videos);
    assert.notEqual(sorted, videos);
    assert.deepEqual(videos, snapshot);
  });
});

describe("formatDateBR (R6)", () => {
  test("2026-12-14 becomes 14/12/2026", () => {
    assert.equal(formatDateBR("2026-12-14"), "14/12/2026");
  });

  test("keeps leading zeros: 2027-01-05 becomes 05/01/2027", () => {
    assert.equal(formatDateBR("2027-01-05"), "05/01/2027");
  });

  test("end of year: 2026-12-31 becomes 31/12/2026", () => {
    assert.equal(formatDateBR("2026-12-31"), "31/12/2026");
  });

  test("start of year: 2027-01-01 becomes 01/01/2027", () => {
    assert.equal(formatDateBR("2027-01-01"), "01/01/2027");
  });
});

describe("advanceStage (R8)", () => {
  test("each stage moves to the next one", () => {
    const transitions = [
      ["idea", "script"],
      ["script", "voiceover"],
      ["voiceover", "editing"],
      ["editing", "thumbnail"],
      ["thumbnail", "published"],
    ];
    for (const [from, to] of transitions) {
      assert.equal(advanceStage(makeVideo({ stage: from })).stage, to, `from ${from}`);
    }
  });

  test("published stays published", () => {
    const video = makeVideo({ stage: "published" });
    assert.deepEqual(advanceStage(video), video);
  });

  test("returns a copy and does not change the input", () => {
    for (const stage of ["idea", "published"]) {
      const video = Object.freeze(makeVideo({ stage }));
      const snapshot = structuredClone(video);
      const result = advanceStage(video);
      assert.notEqual(result, video);
      assert.deepEqual({ ...result, stage }, snapshot);
      assert.deepEqual(video, snapshot);
    }
  });

  test("unknown stage returns an unchanged copy", () => {
    const video = makeVideo({ stage: "archived" });
    const result = advanceStage(video);
    assert.notEqual(result, video);
    assert.deepEqual(result, video);
  });
});

describe("nextId (R9)", () => {
  const withIds = (...ids) => ids.map((id) => makeVideo({ id }));

  test("empty list returns v001", () => {
    assert.equal(nextId([]), "v001");
  });

  test("uses the highest number + 1 and does not fill gaps", () => {
    assert.equal(nextId(withIds("v001", "v007")), "v008");
  });

  test("list order does not matter", () => {
    assert.equal(nextId(withIds("v007", "v001")), "v008");
  });

  test("ids outside the pattern are ignored", () => {
    assert.equal(nextId(withIds("abc", "v12", "v002", "x999", "v050a")), "v003");
  });

  test("only ids outside the pattern returns v001", () => {
    assert.equal(nextId(withIds("abc", "v12")), "v001");
  });

  test("keeps 3 digits when the number grows", () => {
    assert.equal(nextId(withIds("v009")), "v010");
    assert.equal(nextId(withIds("v099")), "v100");
  });

  test("continues with 4 digits after v999", () => {
    assert.equal(nextId(withIds("v999")), "v1000");
    assert.equal(nextId(withIds("v999", "v1000")), "v1001");
  });

  test("does not change the input list", () => {
    const videos = Object.freeze(withIds("v007", "v001").map(Object.freeze));
    const snapshot = structuredClone(videos);
    nextId(videos);
    assert.deepEqual(videos, snapshot);
  });
});

describe("validateVideo (R7)", () => {
  const ERRORS = {
    emptyId: "Id: não pode ficar vazio.",
    title: "Título: não pode ficar vazio.",
    theme: "Tema: não pode ficar vazio.",
    dueDate: "Data: use uma data válida no formato AAAA-MM-DD.",
    stage: "Etapa: escolha uma etapa válida.",
  };

  test("valid video returns an empty list", () => {
    assert.deepEqual(validateVideo(makeVideo(), []), []);
  });

  test("empty or blank title is an error", () => {
    for (const title of ["", "   "]) {
      assert.deepEqual(validateVideo(makeVideo({ title }), []), [ERRORS.title]);
    }
  });

  test("empty or blank theme is an error", () => {
    for (const theme of ["", "   "]) {
      assert.deepEqual(validateVideo(makeVideo({ theme }), []), [ERRORS.theme]);
    }
  });

  test("badly formatted, impossible month or empty due day is an error", () => {
    for (const dueDate of ["2026-1-5", "05/01/2026", "2026-13-01", ""]) {
      assert.deepEqual(
        validateVideo(makeVideo({ dueDate }), []),
        [ERRORS.dueDate],
        `dueDate "${dueDate}"`,
      );
    }
  });

  test("month must be 01-12 and day 01-31", () => {
    for (const dueDate of ["2026-00-10", "2026-01-00", "2026-01-32"]) {
      assert.deepEqual(validateVideo(makeVideo({ dueDate }), []), [ERRORS.dueDate], dueDate);
    }
    for (const dueDate of ["2026-01-01", "2026-12-31"]) {
      assert.deepEqual(validateVideo(makeVideo({ dueDate }), []), [], dueDate);
    }
  });

  test("days per month are not checked: 2026-02-31 is accepted", () => {
    assert.deepEqual(validateVideo(makeVideo({ dueDate: "2026-02-31" }), []), []);
  });

  test("unknown stage is an error", () => {
    assert.deepEqual(validateVideo(makeVideo({ stage: "archived" }), []), [ERRORS.stage]);
  });

  test("id present in existingIds is a duplicate", () => {
    assert.deepEqual(validateVideo(makeVideo({ id: "v001" }), ["v001", "v002"]), [
      'Id: "v001" já está em uso.',
    ]);
  });

  test("editing with existingIds without its own id gives no id error", () => {
    assert.deepEqual(validateVideo(makeVideo({ id: "v001" }), ["v002", "v003"]), []);
  });

  test("empty, blank or missing id is an error", () => {
    for (const id of ["", "   ", undefined]) {
      assert.deepEqual(validateVideo(makeVideo({ id }), []), [ERRORS.emptyId]);
    }
  });

  test("returns every error, in field order", () => {
    const video = { id: "", title: "", theme: "", dueDate: "", stage: "" };
    assert.deepEqual(validateVideo(video, []), Object.values(ERRORS));
  });

  test("missing or non-string fields are errors and do not throw", () => {
    assert.deepEqual(validateVideo({}, []), Object.values(ERRORS));
    const numeric = { id: 1, title: 2, theme: 3, dueDate: 20261218, stage: 0 };
    assert.deepEqual(validateVideo(numeric, []), Object.values(ERRORS));
  });

  test("does not change the inputs", () => {
    const video = Object.freeze(makeVideo({ title: "" }));
    const existingIds = Object.freeze(["v001"]);
    const snapshot = structuredClone({ video, existingIds });
    validateVideo(video, existingIds);
    assert.deepEqual({ video, existingIds }, snapshot);
  });
});

describe("parseVideosFile (R10)", () => {
  const toText = (videos, version = 1) => JSON.stringify({ version, videos });

  test("valid file returns the videos as they are in the text", () => {
    const videos = [makeVideo({ id: "v001" }), makeVideo({ id: "v002", stage: "editing" })];
    assert.deepEqual(parseVideosFile(toText(videos)), { ok: true, videos });
  });

  test("text that is not JSON is an error", () => {
    for (const text of ["isto não é JSON", ""]) {
      assert.deepEqual(parseVideosFile(text), {
        ok: false,
        errors: ["O arquivo não é um JSON válido."],
      });
    }
  });

  test("root that is not an object is an error", () => {
    for (const text of ["null", "[]", "42"]) {
      assert.deepEqual(parseVideosFile(text), {
        ok: false,
        errors: ["O arquivo não está no formato esperado."],
      });
    }
  });

  test("missing or non-array videos is an error", () => {
    for (const videos of [undefined, {}, "v001"]) {
      assert.deepEqual(parseVideosFile(toText(videos)), {
        ok: false,
        errors: ["O arquivo não tem uma lista de vídeos."],
      });
    }
  });

  test("version other than the number 1 is an error", () => {
    const texts = [toText([], 2), toText([], "1"), JSON.stringify({ videos: [] })];
    for (const text of texts) {
      assert.deepEqual(parseVideosFile(text), {
        ok: false,
        errors: ["Versão do arquivo não suportada (esperada: 1)."],
      });
    }
  });

  test("invalid video error shows its position, counting from 1", () => {
    const videos = [makeVideo({ id: "v001" }), makeVideo({ id: "v002", title: "" })];
    assert.deepEqual(parseVideosFile(toText(videos)), {
      ok: false,
      errors: ["Vídeo 2: Título: não pode ficar vazio."],
    });
  });

  test("collects the errors of every invalid video", () => {
    const videos = [
      makeVideo({ id: "v001", theme: "" }),
      makeVideo({ id: "v002" }),
      makeVideo({ id: "v003", stage: "archived" }),
    ];
    assert.deepEqual(parseVideosFile(toText(videos)), {
      ok: false,
      errors: [
        "Vídeo 1: Tema: não pode ficar vazio.",
        "Vídeo 3: Etapa: escolha uma etapa válida.",
      ],
    });
  });

  test("list item that is not an object is an error and does not throw", () => {
    assert.deepEqual(parseVideosFile(toText([null])), {
      ok: false,
      errors: ["Vídeo 1: não está no formato esperado."],
    });
  });

  test("duplicate id is reported once, on the repeated video", () => {
    const videos = ["v001", "v002", "v001"].map((id) => makeVideo({ id }));
    assert.deepEqual(parseVideosFile(toText(videos)), {
      ok: false,
      errors: ['Vídeo 3: Id: "v001" já está em uso.'],
    });
  });

  test("empty videos list is accepted", () => {
    assert.deepEqual(parseVideosFile(toText([])), { ok: true, videos: [] });
  });
});
