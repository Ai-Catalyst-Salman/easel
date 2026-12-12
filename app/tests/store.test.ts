import { beforeEach, describe, expect, it } from "vitest";
import { HISTORY_LIMIT, getActivePage, redo, undo, useEditor } from "@/store/editor";
import { createShape, createText } from "@/lib/factory";

const temporal = () => useEditor.temporal.getState();
const els = () => getActivePage().elements;

beforeEach(() => {
  useEditor.getState().newDocument();
});

describe("history", () => {
  it("undoes and redoes element creation", () => {
    useEditor.getState().addElement(createShape("rect", 100, 100));
    expect(els()).toHaveLength(1);
    undo();
    expect(els()).toHaveLength(0);
    redo();
    expect(els()).toHaveLength(1);
  });

  it("caps history at 50 steps", () => {
    const s = useEditor.getState();
    for (let i = 0; i < 70; i++) s.addElement(createShape("rect", i, i));
    expect(temporal().pastStates.length).toBe(HISTORY_LIMIT);
  });

  it("does not record selection or zoom changes", () => {
    const s = useEditor.getState();
    s.setZoom(1.5);
    s.select([]);
    expect(temporal().pastStates.length).toBe(0);
  });

  it("records a whole drag gesture as one step", () => {
    const s = useEditor.getState();
    const el = createShape("rect", 100, 100);
    s.addElement(el);
    const before = temporal().pastStates.length;
    s.beginGesture();
    for (let i = 1; i <= 20; i++) s.updateElements([el.id], { x: el.x + i });
    s.endGesture();
    expect(temporal().pastStates.length).toBe(before + 1);
    undo();
    expect(els()[0].x).toBe(el.x);
  });

  it("coalesces rapid nudges into one step", () => {
    const s = useEditor.getState();
    const el = createShape("rect", 100, 100);
    s.addElement(el);
    const before = temporal().pastStates.length;
    for (let i = 0; i < 5; i++) s.nudgeSelected(1, 0);
    expect(els()[0].x).toBe(el.x + 5);
    expect(temporal().pastStates.length).toBe(before + 1);
  });
});

describe("element operations", () => {
  it("duplicates, deletes and reorders", () => {
    const s = useEditor.getState();
    const a = createShape("rect", 0, 0);
    const b = createText("body", 0, 0);
    s.addElement(a);
    s.addElement(b);
    s.select([a.id]);
    s.reorderSelected("front");
    expect(els().map((e) => e.id)).toEqual([b.id, a.id]);
    s.duplicateSelected();
    expect(els()).toHaveLength(3);
    s.deleteSelected();
    expect(els()).toHaveLength(2);
  });

  it("copies and pastes with an offset and fresh ids", () => {
    const s = useEditor.getState();
    const a = createShape("ellipse", 200, 200);
    s.addElement(a);
    s.copySelected();
    s.pasteElements();
    const pasted = els()[1];
    expect(pasted.id).not.toBe(a.id);
    expect(pasted.x).toBe(a.x + 24);
  });

  it("does not move or delete locked elements", () => {
    const s = useEditor.getState();
    const a = { ...createShape("rect", 0, 0), locked: true };
    s.addElement(a);
    s.nudgeSelected(10, 0);
    s.deleteSelected();
    expect(els()).toHaveLength(1);
    expect(els()[0].x).toBe(a.x);
  });
});

describe("pages", () => {
  it("adds, duplicates, moves and deletes pages", () => {
    const s = useEditor.getState();
    const first = s.doc.pages[0].id;
    s.addPage(first);
    s.duplicatePage(first);
    expect(useEditor.getState().doc.pages).toHaveLength(3);
    useEditor.getState().movePage(first, 2);
    expect(useEditor.getState().doc.pages[2].id).toBe(first);
    useEditor.getState().deletePage(first);
    expect(useEditor.getState().doc.pages).toHaveLength(2);
  });
});
