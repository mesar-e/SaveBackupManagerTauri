#!/usr/bin/env node
/**
 * Repeatable builder for src-tauri/resources/manifest.json.gz
 * Fetches the official Ludusavi manifest.yaml (or reads a local path passed as argv[2]),
 * applies the exact cross-platform filtering rules from docs/milestones/M2-discovery-covers.md,
 * and writes a gzipped CompactManifest to src-tauri/resources/manifest.json.gz.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const OUTPUT_PATH = path.join(REPO_ROOT, "src-tauri", "resources", "manifest.json.gz");
const MANIFEST_URL =
  "https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml";

const BROAD_ROOTS = new Set([
  "<winuserprofile>",
  "<windocuments>",
  "<winappdata>",
  "<winlocalappdata>",
  "<winlocalappdatalow>",
  "<winsavedgames>",
  "<winpublic>",
  "<winprogramdata>",
  "<home>",
  "<xdgdata>",
  "<xdgconfig>",
]);

function isBroadRoot(rawPath) {
  const normalized = rawPath.trim().replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return BROAD_ROOTS.has(normalized);
}

function slugify(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "game"
  );
}

function routePathByPlaceholder(p, sets) {
  const lower = p.toLowerCase();
  if (lower.startsWith("<win")) {
    sets.win.add(p);
  } else if (lower.startsWith("<xdg")) {
    sets.linux.add(p);
  } else if (lower.includes("library/application support") || lower.includes("library/preferences")) {
    sets.mac.add(p);
  } else if (lower.startsWith("<home>")) {
    sets.linux.add(p);
    sets.mac.add(p);
  } else if (lower.startsWith("<steamuserdata>") || lower.startsWith("<base>")) {
    sets.win.add(p);
    sets.linux.add(p);
    sets.mac.add(p);
  } else {
    sets.win.add(p);
  }
}

/**
 * Focused streaming YAML parser tailored to Ludusavi's well-structured manifest.yaml.
 * Handles top-level games, `files:` entries (`tags`, `when[].os`), `steam.id`, and `launch:`.
 */
function parseLudusaviYaml(yamlText) {
  const lines = yamlText.split(/\r?\n/);
  const games = [];

  let currentName = null;
  let section = null; // "files" | "steam" | "launch" | "registry" | other
  let currentFile = null; // { path, tags: [], osSet: Set, inTags, inWhen }
  let steamId = null;
  let launchProcs = new Set();
  let pathsWin = new Set();
  let pathsLinux = new Set();
  let pathsMac = new Set();

  function unquote(s) {
    const t = s.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
    return t;
  }

  function flushFile() {
    if (!currentFile) return;
    const { path: rawPath, tags, osSet } = currentFile;
    currentFile = null;
    if (!rawPath || isBroadRoot(rawPath)) return;
    if (tags.length > 0 && !tags.includes("save")) return;

    const sets = { win: pathsWin, linux: pathsLinux, mac: pathsMac };
    if (osSet.size === 0) {
      routePathByPlaceholder(rawPath, sets);
    } else {
      for (const os of osSet) {
        if (os === "windows") pathsWin.add(rawPath);
        else if (os === "linux") pathsLinux.add(rawPath);
        else if (os === "mac") pathsMac.add(rawPath);
      }
    }
  }

  function flushGame() {
    flushFile();
    if (!currentName) return;
    if (pathsWin.size > 0 || pathsLinux.size > 0 || pathsMac.size > 0) {
      games.push({
        id: slugify(currentName),
        name: currentName,
        pathsWindows: [...pathsWin],
        pathsLinux: [...pathsLinux],
        pathsMacos: [...pathsMac],
        processNames: [...launchProcs],
        steamAppId: steamId,
      });
    }
    currentName = null;
    section = null;
    steamId = null;
    launchProcs = new Set();
    pathsWin = new Set();
    pathsLinux = new Set();
    pathsMac = new Set();
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim().startsWith("#")) continue;

    const indent = line.length - line.trimStart().length;
    const trimmed = line.trim();

    if (indent === 0) {
      if (trimmed.endsWith(":")) {
        flushGame();
        currentName = unquote(trimmed.slice(0, -1));
      }
      continue;
    }

    if (!currentName) continue;

    if (indent === 2) {
      flushFile();
      if (trimmed === "files:") section = "files";
      else if (trimmed === "steam:") section = "steam";
      else if (trimmed === "launch:") section = "launch";
      else section = trimmed.split(":")[0];
      continue;
    }

    if (section === "steam" && indent === 4 && trimmed.startsWith("id:")) {
      const val = parseInt(trimmed.slice(3).trim(), 10);
      if (Number.isInteger(val) && val > 0) steamId = val;
      continue;
    }

    if (section === "launch" && indent === 4 && trimmed.endsWith(":")) {
      const launchPath = unquote(trimmed.slice(0, -1)).replace(/\\/g, "/");
      const base = launchPath.split("/").pop();
      if (base && !base.startsWith("<")) launchProcs.add(base);
      continue;
    }

    if (section === "files") {
      if (indent === 4 && trimmed.endsWith(":")) {
        flushFile();
        currentFile = {
          path: unquote(trimmed.slice(0, -1)),
          tags: [],
          osSet: new Set(),
          inTags: false,
          inWhen: false,
        };
      } else if (currentFile && indent === 6) {
        if (trimmed === "tags:") {
          currentFile.inTags = true;
          currentFile.inWhen = false;
        } else if (trimmed === "when:") {
          currentFile.inWhen = true;
          currentFile.inTags = false;
        } else {
          currentFile.inTags = false;
          currentFile.inWhen = false;
        }
      } else if (currentFile && currentFile.inTags && indent >= 8 && trimmed.startsWith("- ")) {
        currentFile.tags.push(unquote(trimmed.slice(2)).toLowerCase());
      } else if (currentFile && currentFile.inWhen && indent >= 8) {
        const m = trimmed.match(/^(?:-\s*)?os:\s*(.+)$/);
        if (m) currentFile.osSet.add(unquote(m[1]).toLowerCase());
      }
    }
  }

  flushGame();
  return { schemaVersion: 1, games };
}

async function main() {
  const localArg = process.argv[2];
  let yamlText;
  if (localArg) {
    yamlText = fs.readFileSync(localArg, "utf8");
  } else {
    console.log(`Fetching Ludusavi manifest from ${MANIFEST_URL}...`);
    const res = await fetch(MANIFEST_URL);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching manifest.yaml`);
    }
    yamlText = await res.text();
  }

  const compact = parseLudusaviYaml(yamlText);
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const jsonBytes = Buffer.from(JSON.stringify(compact), "utf8");
  const gzBytes = zlib.gzipSync(jsonBytes, { level: 9 });
  fs.writeFileSync(OUTPUT_PATH, gzBytes);

  console.log(
    `Wrote ${compact.games.length} games to ${OUTPUT_PATH} (${(gzBytes.length / 1024).toFixed(1)} KB gzipped, ${(jsonBytes.length / 1024 / 1024).toFixed(2)} MB raw JSON)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
