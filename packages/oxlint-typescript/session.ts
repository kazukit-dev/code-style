/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { createFileSystemLayer } from "typescript/fs";
import { API } from "typescript/sync";
import type { Snapshot } from "typescript/sync";

import { createTypeServices } from "./services.ts";
import type { TypeServices } from "./services.ts";

/** Settings read from `settings["@kazukit/oxlint-typescript"]`. */
export type TypeScriptSettings = {
  /**
   * tsconfig to use for every linted file, resolved against the cwd. Without
   * it, the nearest tsconfig.json above each file is used.
   */
  project?: string;
};

export const SETTINGS_KEY = "@kazukit/oxlint-typescript";

type LintedFile = { configFile: string; filename: string; text: string };

type Session = {
  api: API;
  diskSnapshot: Snapshot | undefined;
  unsavedSnapshot: Snapshot | undefined;
  refreshedThisTurn: boolean;
  lastResult: (LintedFile & { services: TypeServices | undefined }) | undefined;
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

const createSession = (cwd: string): Session => ({
  api: new API({ cwd }),
  diskSnapshot: undefined,
  unsavedSnapshot: undefined,
  refreshedThisTurn: false,
  lastResult: undefined,
});

const replaceDiskSnapshot = (current: Session, snapshot: Snapshot): void => {
  const previous = current.diskSnapshot;
  current.diskSnapshot = snapshot;
  // TypeScript returns the same snapshot when an update changes nothing.
  if (previous !== snapshot) previous?.dispose();
};

// Starts from a new snapshot once per lint run, instead of tracking what
// changed: saved files, tsconfigs and the files they extend, files that change
// how imports resolve, and relinked packages all count, and tracking each kind
// missed some of them.
const refreshFromDisk = (current: Session, configFile: string): void => {
  if (current.refreshedThisTurn) return;
  // Once per event loop turn, not per call: rules ask for each function, and
  // each refresh disposes the snapshot behind the services handed out before.
  // oxlint makes the calls of one run synchronously, so each run and each
  // language server check still starts from the disk.
  current.refreshedThisTurn = true;
  setImmediate(() => {
    current.refreshedThisTurn = false;
  });
  current.lastResult = undefined;
  replaceDiskSnapshot(
    current,
    current.api.createSnapshot({ openProjects: [configFile] }),
  );
};

// `openProjects` is passed even for a project that is already open: without it,
// an update leaves the project's program as it was before the change.
const updateDiskSnapshot = (
  current: Session,
  configFile: string,
  changed: string[],
): Snapshot => {
  const base = current.diskSnapshot ?? current.api.createSnapshot();
  const updated = base.update({
    openProjects: [configFile],
    ...(changed.length > 0 ? { fileNotifications: { changed } } : {}),
  });
  replaceDiskSnapshot(current, updated);
  return updated;
};

const findServices = (
  current: Session,
  { configFile, filename, text }: LintedFile,
): TypeServices | undefined => {
  const filesIn = (snapshot: Snapshot | undefined) => {
    const project = snapshot?.getConfiguredProject(configFile);
    const sourceFile = project?.program.getSourceFile(filename);
    return project && sourceFile
      ? { checker: project.checker, sourceFile }
      : undefined;
  };

  if (!current.diskSnapshot?.getConfiguredProject(configFile)) {
    updateDiskSnapshot(current, configFile, []);
  }
  let found = filesIn(current.diskSnapshot);
  if (found && found.sourceFile.text !== text) {
    if (readDisk(filename) === text) {
      found = filesIn(updateDiskSnapshot(current, configFile, [filename]));
    } else {
      current.unsavedSnapshot = current.diskSnapshot?.update({
        openProjects: [configFile],
        fileSystem: createFileSystemLayer([[filename, text]]),
      });
      found = filesIn(current.unsavedSnapshot);
    }
  }
  if (!found) {
    warnSkipped(`${filename} is not part of the project ${configFile}.`);
  }
  return found && found.sourceFile.text === text
    ? createTypeServices(found.checker, found.sourceFile)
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
  refreshFromDisk(current, configFile);

  const last = current.lastResult;
  if (
    last?.configFile === configFile &&
    last.filename === filename &&
    last.text === text
  ) {
    return last.services;
  }

  // Dropped before another file is checked: the buffer may have been saved or
  // discarded since, and only the linted text is known.
  current.unsavedSnapshot?.dispose();
  current.unsavedSnapshot = undefined;

  const linted = { configFile, filename, text };
  const services = findServices(current, linted);
  current.lastResult = { ...linted, services };
  return services;
};
