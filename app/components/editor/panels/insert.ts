import { useEditor } from "@/store/editor";
import { stageApi } from "../stageApi";
import { insertPayloadAt, DND_MIME, type InsertPayload } from "../Stage";

/** Insert at the visible centre of the page (click-to-add). */
export function insertAtCenter(payload: InsertPayload, recent?: { key: string; label: string }) {
  const { width, height } = useEditor.getState().doc.size;
  const [cx, cy] = stageApi.visibleCenter() ?? [width / 2, height / 2];
  if (recent) useEditor.getState().pushRecent({ ...recent, payload });
  return insertPayloadAt(payload, cx, cy);
}

/** Props that make a panel item draggable onto the stage. */
export function dragProps(payload: InsertPayload, recent?: { key: string; label: string }) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
      e.dataTransfer.effectAllowed = "copy";
      if (recent) useEditor.getState().pushRecent({ ...recent, payload });
    },
  };
}
