import { beforeAll, expect, test } from "vite-plus/test";
import controlled from "../../fixtures/controlled/office.ifc?raw";
import { readIfc, type IfcModel } from "../model/reader";
import { investigate } from "./investigation";
import type { ChatRequest, ChatReply } from "./chat";

let office: IfcModel;
beforeAll(async () => {
  office = await readIfc(new TextEncoder().encode(controlled));
});
const draft = {
  prompt: "Which floor leads?",
  context: "Model",
  history: [{ question: "Earlier?", answer: "Earlier." }],
  image: "first image",
};
const list: ChatReply = {
  answer: "999 m²",
  intent: { action: "list", criteria: { use: "Meeting", minArea: 20 } },
};
const top: ChatReply = { answer: "Ground 999 m²", claim: { read: 1, metric: "leaders" } };
function play(replies: ChatReply[], requests: ChatRequest[] = []) {
  return investigate(
    office,
    null,
    draft,
    new AbortController().signal,
    () => {},
    async (request) => {
      requests.push(request);
      const reply = replies.shift();
      if (!reply) throw new Error("unexpected provider call");
      return reply;
    },
  );
}
test("resolves an earlier read and never resends history or an attachment", async () => {
  const requests: ChatRequest[] = [];
  const result = await play(
    [list, { answer: "More", intent: { action: "inspect", id: 101 } }, top],
    requests,
  );
  expect(requests.map((r) => r.investigation)).toEqual([0, 1, 2]);
  for (const r of requests.slice(1)) {
    expect(r.image).toBeUndefined();
    expect(r.history).toEqual([]);
    expect(r.context).not.toContain("999 m²");
    expect(r.context.length).toBeLessThanOrEqual(8000);
  }
  expect(result).toMatchObject({
    kind: "leaders",
    leaders: [40],
    ids: [103],
    unknown: [104],
    value: 21,
  });
});
test("a claim cannot substitute the losing storey or a different read", async () => {
  for (const claim of [
    { read: 1, metric: "leaders", storeyId: 30 },
    { read: 1, metric: "total", storeyId: 999 },
    { read: 2, metric: "leaders" },
    { read: 1, metric: "area" },
  ] as const) {
    expect((await play([list, { answer: "Wrong", claim }])).kind).toBe("unsupported");
  }
});
test("ambiguity stops before a second request; missing area is not zero", async () => {
  expect(
    await play([{ answer: "Pick", intent: { action: "inspect", criteria: { name: "Cedar" } } }]),
  ).toMatchObject({ kind: "choices", ids: [101, 103] });
  expect(
    await play([
      { answer: "Maple", intent: { action: "inspect", id: 104 } },
      { answer: "0", claim: { read: 1, metric: "area" } },
    ]),
  ).toMatchObject({ kind: "area", ids: [104], value: null });
});
test("an injected view operation or fourth read never executes", async () => {
  expect((await play([{ answer: "Hide", intent: { action: "hide", id: 101 } }])).kind).toBe(
    "unsupported",
  );
  const requests: ChatRequest[] = [];
  expect((await play([list, list, list, list], requests)).kind).toBe("unsupported");
  expect(requests).toHaveLength(4);
});
test("a window is not a source for a room-area claim", async () => {
  expect(
    (
      await play([
        { answer: "Window", intent: { action: "inspect", id: 201 } },
        { answer: "Area", claim: { read: 1, metric: "area" } },
      ])
    ).kind,
  ).toBe("unsupported");
});

test("redact before shortening and use the chosen measurement method", async () => {
  const objects = new Map(office.objects);
  objects.set(40, { ...objects.get(40)!, name: `confidential/${"x".repeat(60)}.ifc` });
  const areas = new Map(office.netFloorAreas);
  const base = areas.get(103)![0]!;
  areas.set(103, [base, { ...base, method: "Survey", squareMetres: 18 }]);
  const inspected = await investigate(
    { ...office, objects, netFloorAreas: areas },
    null,
    draft,
    new AbortController().signal,
    () => {},
    async (request) => {
      expect(request.context).not.toContain("confidential");
      if (!request.investigation)
        return { answer: "list", intent: { action: "list", criteria: { method: "Survey" } } };
      if (request.investigation === 1)
        return {
          answer: "inspect",
          intent: {
            action: "inspect",
            criteria: { name: "Cedar", storey: "#40", method: "Survey" },
          },
        };
      return { answer: "area", claim: { read: 2, metric: "area" } };
    },
  );
  expect(inspected).toMatchObject({ kind: "area", value: 18 });
});

test("late continuation is discarded on cancellation", async () => {
  const ctrl = new AbortController();
  await expect(
    investigate(
      office,
      null,
      draft,
      ctrl.signal,
      () => {},
      async (request) => {
        if (!request.investigation) return list;
        ctrl.abort();
        return top;
      },
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
});
