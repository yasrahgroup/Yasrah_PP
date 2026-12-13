import { PREDEFINED_TEMPLATES } from './predefinedTemplates';
import {
  TemplateUnavailableError,
  type DocumentTemplate,
  type ExportFormat,
  type TemplateCategory,
} from './types';

const STORAGE_KEY = 'yasrah-document-templates-v1';

type TemplateListener = () => void;
const listeners = new Set<TemplateListener>();
let memoryTemplates: DocumentTemplate[] | null = null;

function emitChange() {
  listeners.forEach((fn) => fn());
}

export function subscribeTemplates(listener: TemplateListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function mergeWithPredefined(items: DocumentTemplate[]): DocumentTemplate[] {
  const existingIds = new Set(items.map((t) => t.id));
  const merged = [...items];
  for (const def of PREDEFINED_TEMPLATES) {
    if (!existingIds.has(def.id)) {
      merged.push({ ...def });
    }
  }
  return merged;
}

function readStoredTemplates(): DocumentTemplate[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          const merged = mergeWithPredefined(parsed as DocumentTemplate[]);
          memoryTemplates = merged;
          return merged;
        }
      }
    } catch {
      // Fall back to in-memory cache in restricted/sandboxed environments
    }
  }
  if (memoryTemplates && memoryTemplates.length > 0) {
    return memoryTemplates.map((t) => ({ ...t }));
  }
  const initial = PREDEFINED_TEMPLATES.map((t) => ({ ...t }));
  memoryTemplates = initial;
  return initial.map((t) => ({ ...t }));
}

function writeStoredTemplates(templates: DocumentTemplate[]): void {
  memoryTemplates = templates.map((t) => ({ ...t }));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
    } catch {
      // Ignore storage quota issues in restricted browsers
    }
  }
  emitChange();
}

export function listAllTemplates(): DocumentTemplate[] {
  return readStoredTemplates();
}

export function hydrateTemplatesFromServer(serverTemplates: DocumentTemplate[]): void {
  if (!Array.isArray(serverTemplates) || serverTemplates.length === 0) return;
  const local = readStoredTemplates();
  const byId = new Map<string, DocumentTemplate>();
  for (const t of serverTemplates) byId.set(t.id, t);
  for (const t of local) {
    const existing = byId.get(t.id);
    if (!existing || new Date(t.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
      byId.set(t.id, t);
    }
  }
  writeStoredTemplates(Array.from(byId.values()));
}

export function listTemplatesFor(
  category: TemplateCategory,
  format: ExportFormat,
  includeInactive = false
): DocumentTemplate[] {
  return readStoredTemplates().filter(
    (t) =>
      t.category === category &&
      t.format === format &&
      (includeInactive || t.isActive)
  );
}

/**
 * Strictly resolves the applicable template for a requested (category, format).
 *
 * Enforcement Rules:
 * 1. Never substitutes a template of a different category or format.
 * 2. Prefers an active CUSTOM template (default custom first, then latest active custom)
 *    whenever a custom template is configured and applicable.
 * 3. Falls back to the active PREDEFINED template for the exact (category, format).
 * 4. Throws TemplateUnavailableError if no active matching template exists — NEVER silently
 *    generates a plain-data unformatted export.
 */
export function resolveTemplate(
  category: TemplateCategory,
  format: ExportFormat,
  explicitTemplateId?: string
): DocumentTemplate {
  const all = readStoredTemplates();

  if (explicitTemplateId) {
    const found = all.find((t) => t.id === explicitTemplateId);
    if (!found) {
      throw new TemplateUnavailableError(
        category,
        format,
        `Requested template "${explicitTemplateId}" was not found. Select an active ${format} template in Document Templates.`
      );
    }
    if (found.category !== category || found.format !== format) {
      throw new TemplateUnavailableError(
        category,
        format,
        `Template "${found.name}" (${found.category} / ${found.format}) cannot be substituted for ${category} / ${format}.`
      );
    }
    if (!found.isActive) {
      throw new TemplateUnavailableError(
        category,
        format,
        `Template "${found.name}" is currently disabled. Activate it or choose another active ${format} template.`
      );
    }
    return found;
  }

  const eligible = all.filter(
    (t) => t.category === category && t.format === format && t.isActive
  );

  if (eligible.length === 0) {
    throw new TemplateUnavailableError(category, format);
  }

  // Rule: Custom templates take precedence whenever configured & applicable
  const customDefault = eligible.find((t) => t.origin === 'CUSTOM' && t.isDefault);
  if (customDefault) return customDefault;

  const customTemplates = eligible
    .filter((t) => t.origin === 'CUSTOM')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  if (customTemplates.length > 0) return customTemplates[0];

  const predefinedDefault = eligible.find((t) => t.origin === 'PREDEFINED' && t.isDefault);
  if (predefinedDefault) return predefinedDefault;

  return eligible[0];
}

export function saveTemplate(template: DocumentTemplate): DocumentTemplate {
  const all = readStoredTemplates();
  const now = new Date().toISOString();
  const idx = all.findIndex((t) => t.id === template.id);

  let nextList = [...all];
  const nextRecord: DocumentTemplate = {
    ...template,
    updatedAt: now,
    version: idx >= 0 ? all[idx].version + 1 : Math.max(1, template.version || 1),
  };

  if (nextRecord.isDefault) {
    nextList = nextList.map((item) =>
      item.category === nextRecord.category &&
      item.format === nextRecord.format &&
      item.id !== nextRecord.id
        ? { ...item, isDefault: false }
        : item
    );
  }

  if (idx >= 0) {
    nextList[idx] = nextRecord;
  } else {
    nextList.unshift(nextRecord);
  }

  writeStoredTemplates(nextList);
  return nextRecord;
}

export function toggleTemplateActive(templateId: string, isActive: boolean): DocumentTemplate | null {
  const all = readStoredTemplates();
  const idx = all.findIndex((t) => t.id === templateId);
  if (idx < 0) return null;
  const updated: DocumentTemplate = {
    ...all[idx],
    isActive,
    updatedAt: new Date().toISOString(),
  };
  const next = [...all];
  next[idx] = updated;
  writeStoredTemplates(next);
  return updated;
}

export function setTemplateAsDefault(templateId: string): DocumentTemplate | null {
  const all = readStoredTemplates();
  const target = all.find((t) => t.id === templateId);
  if (!target) return null;
  const now = new Date().toISOString();
  const next = all.map((t) => {
    if (t.category === target.category && t.format === target.format) {
      return {
        ...t,
        isDefault: t.id === templateId,
        isActive: t.id === templateId ? true : t.isActive,
        updatedAt: t.id === templateId ? now : t.updatedAt,
      };
    }
    return t;
  });
  writeStoredTemplates(next);
  return next.find((t) => t.id === templateId) ?? null;
}

export function deleteCustomTemplate(templateId: string): boolean {
  const all = readStoredTemplates();
  const target = all.find((t) => t.id === templateId);
  if (!target || target.origin !== 'CUSTOM') return false;
  const next = all.filter((t) => t.id !== templateId);
  writeStoredTemplates(next);
  return true;
}

export function resetPredefinedTemplates(): DocumentTemplate[] {
  const customOnly = readStoredTemplates().filter((t) => t.origin === 'CUSTOM');
  const next = [...customOnly, ...PREDEFINED_TEMPLATES.map((t) => ({ ...t }))];
  writeStoredTemplates(next);
  return next;
}
