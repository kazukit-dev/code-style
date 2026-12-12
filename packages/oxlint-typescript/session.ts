/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import type { SourceFile } from "typescript/unstable/ast";
import { API } from "typescript/unstable/sync";
import type { Checker, Snapshot } from "typescript/unstable/sync";

import { createTypeServices } from "./services.ts";
import type { TypeServices } from "./services.ts";

type FileChanges = NonNullable<
  NonNullable<Parameters<API["updateSnapshot"]>[0]>["fileChanges"]
>;

/** Settings read from `settings["@kazukit/oxlint-typescript"]`. */
export type TypeScriptSettings = {
  /**
   * tsconfig to use for every linted file, resolved against the cwd. Without
   * it, the nearest tsconfig.json above each file is used.
   */
  project?: string;
};

export const SETTINGS_KEY = "@kazukit/oxlint-typescript";

type Session = {
  api: API;
  snapshot: Snapshot | undefined;
  configFiles: Set<string>;
  unsavedBuffers: Map<string, string>;
  refreshedThisTurn: boolean;
  servicesInSnapshot: Map<
    string,
    { text: string; services: TypeServices | undefined }
  >;
};

// One TypeScript 7 process per lint process: starting it costs ~400 ms. The
// child is killed by the API's sync channel on process exit.
let session: Session | undefined;
const warned = new Set<"skipped" | "invalid-project">();

const warnOnce = (
  kind: "skipped" | "invalid-project",
  message: string,
): void => {
  if (warned.has(kind)) return;
  warned.add(kind);
  console.warn(`[@kazukit/oxlint-typescript] ${message}`);
};

const warnSkipped = (message: string): void => {
  warnOnce(
    "skipped",
    `${message} Type-aware checks are skipped for such files.`,
  );
};

const findTsconfig = (filename: string): string | undefined => {
  for (let dir = dirname(filename); ; dir = dirname(dir)) {
    const candidate = join(dir, "tsconfig.json");
    if (existsSync(candidate)) return candidate;
    if (dirname(dir) === dir) return undefined;
  }
};

const readDisk = (file: string): string | undefined => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
};

const createSession = (cwd: string): Session => {
  const unsavedBuffers = new Map<string, string>();
  return {
    api: new API({ cwd, fs: { readFile: (file) => unsavedBuffers.get(file) } }),
    snapshot: undefined,
    configFiles: new Set(),
    unsavedBuffers,
    refreshedThisTurn: false,
    servicesInSnapshot: new Map(),
  };
};

const updateSnapshot = (
  current: Session,
  fileChanges: FileChanges | undefined,
): void => {
  const previous = current.snapshot;
  current.snapshot = current.api.updateSnapshot({
    openProjects: [...current.configFiles],
    ...(fileChanges ? { fileChanges } : {}),
  });
  previous?.dispose();
  current.servicesInSnapshot.clear();
};

// Rebuilds the snapshot from the disk once per lint run, instead of tracking
// what changed: saved files, tsconfigs and the files they extend, files that
// change how imports resolve, and relinked packages all count, and tracking
// each kind missed some of them.
const refreshFromDisk = (current: Session): void => {
  if (current.refreshedThisTurn) return;
  // Once per event loop turn, not per call: rules ask for each function, and
  // each refresh disposes the snapshot behind the services handed out before.
  // oxlint makes the calls of one run synchronously, so each run and each
  // language server check still starts from the disk.
  current.refreshedThisTurn = true;
  setImmediate(() => {
    current.refreshedThisTurn = false;
  });
  if (!current.snapshot) return;
  // The server cannot update a project whose tsconfig is gone.
  for (const configFile of current.configFiles) {
    if (!existsSync(configFile)) current.configFiles.delete(configFile);
  }
  // Two updates: `invalidateAll` reads sources, resolutions and links again
  // but keeps parsed tsconfigs. Naming the tsconfigs as changed makes the
  // server parse them, and every file they extend, again.
  updateSnapshot(current, { invalidateAll: true });
  updateSnapshot(current, { changed: [...current.configFiles] });
};

const sourceFileIn = (
  current: Session,
  configFile: string,
  filename: string,
): { checker: Checker; sourceFile: SourceFile } | undefined => {
  const project = current.snapshot?.getProject(configFile);
  const sourceFile = project?.program.getSourceFile(filename);
  return project && sourceFile
    ? { checker: project.checker, sourceFile }
    : undefined;
};

export const getTypeServices = (context: {
  cwd: string;
  filename: string;
  sourceCode: { text: string };
  settings?: Record<string, unknown>;
}): TypeServices | undefined => {
  const filename = resolve(context.cwd, context.filename);
  const text = context.sourceCode.text;
  const settings = context.settings?.[SETTINGS_KEY] as
    | { project?: unknown }
    | undefined;
  const project = settings?.project;
  if (project !== undefined && typeof project !== "string") {
    warnOnce(
      "invalid-project",
      `settings["${SETTINGS_KEY}"].project must be a path to a tsconfig, so it is ignored.`,
    );
  }
  const configFile =
    typeof project === "string"
      ? resolve(context.cwd, project)
      : findTsconfig(filename);
  if (!configFile) {
    warnSkipped(`No tsconfig.json was found for ${filename}.`);
    return undefined;
  }
  if (!existsSync(configFile)) {
    warnSkipped(`The project ${configFile} does not exist.`);
    return undefined;
  }

  session ??= createSession(context.cwd);
  const current = session;
  refreshFromDisk(current);
  if (!current.configFiles.has(configFile)) {
    current.configFiles.add(configFile);
    updateSnapshot(current, undefined);
  }

  // Another file's unsaved buffer is dropped before this file is checked: it
  // may have been saved or discarded since, and only the linted text is known.
  const othersBuffers = [...current.unsavedBuffers.keys()].filter(
    (file) => file !== filename,
  );
  if (othersBuffers.length > 0) {
    for (const file of othersBuffers) current.unsavedBuffers.delete(file);
    updateSnapshot(current, { changed: othersBuffers });
  }

  const cacheKey = `${configFile}\0${filename}`;
  const cached = current.servicesInSnapshot.get(cacheKey);
  if (cached?.text === text) return cached.services;

  let found = sourceFileIn(current, configFile, filename);
  if (found && found.sourceFile.text !== text) {
    if (readDisk(filename) === text) {
      current.unsavedBuffers.delete(filename);
    } else {
      current.unsavedBuffers.set(filename, text);
    }
    updateSnapshot(current, { changed: [filename] });
    found = sourceFileIn(current, configFile, filename);
  }
  if (!found) {
    warnSkipped(`${filename} is not part of the project ${configFile}.`);
  }

  const services =
    found && found.sourceFile.text === text
      ? createTypeServices(found.checker, found.sourceFile)
      : undefined;
  current.servicesInSnapshot.set(cacheKey, { text, services });
  return services;
};
