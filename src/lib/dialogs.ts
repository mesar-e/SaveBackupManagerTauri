import { open } from "@tauri-apps/plugin-dialog";
import { isTauriRuntime } from "./ipc";

export async function pickFolder(title: string): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const selected = await open({
    directory: true,
    multiple: false,
    title,
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickCoverImage(title: string): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const selected = await open({
    directory: false,
    multiple: false,
    title,
    filters: [
      {
        name: "Images",
        extensions: ["jpg", "jpeg", "png", "webp"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}
