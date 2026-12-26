import { getDB, DIRECTOR_DEFINITIONS_STORE, DIRECTOR_JOBS_STORE } from '../storage/db';
import type { DirectorDefinition } from './definitionTypes';
import { contentHash, type DirectorCompileJob } from './definitionCompiler';
import { validateDirectorDefinition, validateDirectorDraft, type DirectorDraft } from './definitionSchema';
import { getBuiltinDirectorDefinition, listBuiltinDirectorDefinitions } from '../data/directors';

export const directorDefinitionKey = (id: string, version: string) => JSON.stringify([id, version]);
export interface DirectorDefinitionRecord { id: string; definition: DirectorDefinition }

/** Immutable content version. Concurrent imports can only insert identical content. */
export async function saveDirectorDefinition(definition: DirectorDefinition): Promise<void> {
  validateDirectorDefinition(definition);
  const builtin = getBuiltinDirectorDefinition(definition.id, definition.version);
  if (builtin) {
    const { createdAt: builtinTime, ...builtinContent } = builtin;
    const { createdAt: incomingTime, ...incomingContent } = definition;
    if (contentHash(builtinContent) !== contentHash(incomingContent)) {
      throw new Error(`该内置剧情版本禁止覆盖：${definition.title}（${definition.id} / ${definition.version}）。请保存为新的修订版本。`);
    }
    return;
  }
  const db = await getDB();
  const tx = db.transaction(DIRECTOR_DEFINITIONS_STORE, 'readwrite');
  const key = directorDefinitionKey(definition.id, definition.version);
  const existing: DirectorDefinitionRecord | undefined = await tx.store.get(key);
  if (existing) {
    const { createdAt: oldTime, ...oldContent } = existing.definition;
    const { createdAt: newTime, ...newContent } = definition;
    if (contentHash(oldContent) !== contentHash(newContent)) {
      await tx.done;
      throw new Error(`该剧情版本已存在，禁止覆盖：${definition.title}（${definition.id} / ${definition.version}）。导入文件与本地版本内容不同；请使用更新版本号的存档或世界文件，已有存档无需删除。`);
    }
  } else await tx.store.add({ id: key, definition: structuredClone(definition) } satisfies DirectorDefinitionRecord);
  await tx.done;
}

export async function getDirectorDefinition(id: string, version: string): Promise<DirectorDefinition | undefined> {
  const db = await getDB();
  const record: DirectorDefinitionRecord | undefined = await db.get(DIRECTOR_DEFINITIONS_STORE, directorDefinitionKey(id, version));
  if (record) return validateDirectorDefinition(record.definition);
  return getBuiltinDirectorDefinition(id, version);
}

export async function listDirectorDefinitions(id?: string): Promise<DirectorDefinition[]> {
  const db = await getDB();
  const records: DirectorDefinitionRecord[] = await db.getAll(DIRECTOR_DEFINITIONS_STORE);
  const merged = new Map<string, DirectorDefinition>();
  for (const definition of listBuiltinDirectorDefinitions(id)) {
    merged.set(directorDefinitionKey(definition.id, definition.version), definition);
  }
  for (const record of records) {
    const definition = validateDirectorDefinition(record.definition);
    if (!id || definition.id === id) {
      merged.set(directorDefinitionKey(definition.id, definition.version), definition);
    }
  }
  return [...merged.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveDirectorAuthorRevision(base: DirectorDefinition, changes: DirectorDraft): Promise<DirectorDefinition> {
  validateDirectorDraft(changes);
  const definition: DirectorDefinition = { ...structuredClone(base), ...changes, version: `edit-${crypto.randomUUID()}`, createdAt: Math.max(Date.now(), base.createdAt + 1), editedByAuthor: true };
  await saveDirectorDefinition(definition);
  return definition;
}

export async function saveDirectorCompileJob(job: DirectorCompileJob): Promise<void> {
  const db = await getDB();
  await db.put(DIRECTOR_JOBS_STORE, structuredClone(job));
}

export async function getDirectorCompileJob(id: string): Promise<DirectorCompileJob | undefined> {
  return (await getDB()).get(DIRECTOR_JOBS_STORE, id);
}

export async function listDirectorCompileJobs(definitionId?: string): Promise<DirectorCompileJob[]> {
  const jobs: DirectorCompileJob[] = await (await getDB()).getAll(DIRECTOR_JOBS_STORE);
  return jobs.filter(job => !definitionId || job.definitionId === definitionId).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 回收某个工作区（definitionId）下的全部编译任务与剧情版本，用于资料被删除时清理孤儿数据。 */
export async function deleteDirectorWorkspace(definitionId: string): Promise<void> {
  if (!definitionId) return;
  const db = await getDB();
  const jobs: DirectorCompileJob[] = await db.getAll(DIRECTOR_JOBS_STORE);
  for (const job of jobs) if (job.definitionId === definitionId) await db.delete(DIRECTOR_JOBS_STORE, job.id);
  const records = await db.getAll(DIRECTOR_DEFINITIONS_STORE) as DirectorDefinitionRecord[];
  for (const record of records) if (record.definition.id === definitionId) await db.delete(DIRECTOR_DEFINITIONS_STORE, record.id);
}
