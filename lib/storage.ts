import { get, set } from "idb-keyval";
import type { Result } from "./engine";

export type Saved = { id: string; title: string; pgn: string; evals: Result[]; savedAt: number };

export const listSaved = async () => (await get<Saved[]>("games")) ?? [];
export const saveGame = async (g: Saved) => set("games", [g, ...(await listSaved())]);
export const removeGame = async (id: string) =>
  set("games", (await listSaved()).filter((g) => g.id !== id));
