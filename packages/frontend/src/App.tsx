import { useState, useCallback, useRef } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { setupWsHandler } from "./ws-handler.js";

const STORAGE_KEY = "excalidraw-mcp-scene";
const SAVE_DEBOUNCE_MS = 500;

function loadSavedScene(): ExcalidrawElement[] | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return undefined;
}

export default function App() {
  const [, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const [initialElements] = useState(loadSavedScene);

  const onMount = useCallback((api: ExcalidrawImperativeAPI) => {
    setApi(api);
    setupWsHandler(api);
  }, []);

  const onChange = useCallback((elements: readonly ExcalidrawElement[]) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(elements));
    }, SAVE_DEBOUNCE_MS);
  }, []);

  return (
    <div style={{ width: "100%", height: "100vh" }}>
      <Excalidraw
        excalidrawAPI={onMount}
        initialData={initialElements ? { elements: initialElements } : undefined}
        onChange={onChange}
      />
    </div>
  );
}
