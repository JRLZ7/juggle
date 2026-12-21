/**
 * Links attached to a step. Juggle never stores files: a resource is a link
 * to a doc somewhere else, or a named placeholder for one that does not exist
 * yet ("Meeting notes").
 */
export interface Resource {
  id: string;
  /** Given by the person; a link without one is named from its URL. */
  title?: string;
  /** Missing on a placeholder. */
  url?: string;
}

export type ResourceKind =
  | 'google-doc'
  | 'google-sheet'
  | 'google-slides'
  | 'google-drive'
  | 'notability'
  | 'arxiv'
  | 'youtube'
  | 'github'
  | 'link';

/** Where "Create doc" goes: a new blank Google Doc. */
export const NEW_DOC_URL = 'https://docs.new';

const SCHEME = /^https?:\/\//i;
const HOST = /^https?:\/\/([^/?#:\s]+)/i;

/**
 * The link in some pasted or typed text, with https:// added when it was
 * left off, or null when the text is not a link.
 */
export function parseLink(raw: string): string | null {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return null;
  const url = SCHEME.test(text) ? text : `https://${text}`;
  const host = linkHost(url);
  if (!host) return null;
  // A host needs a dot and a name on each side of it, or be localhost.
  if (host !== 'localhost' && !/^[^.]+(\.[^.]+)+$/.test(host)) return null;
  return url;
}

/** "docs.google.com" from a link, without "www.", or null. */
export function linkHost(url: string): string | null {
  const match = HOST.exec(url.trim());
  if (!match?.[1]) return null;
  return match[1].toLowerCase().replace(/^www\./, '');
}

function linkPath(url: string): string {
  return url.trim().replace(HOST, '').split(/[?#]/)[0] ?? '';
}

export function resourceKind(url: string): ResourceKind {
  const host = linkHost(url) ?? '';
  const path = linkPath(url);
  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return 'google-sheet';
    if (path.startsWith('/presentation')) return 'google-slides';
    if (path.startsWith('/document')) return 'google-doc';
    return 'google-drive';
  }
  if (host === 'drive.google.com') return 'google-drive';
  if (host === 'notability.com' || host.endsWith('.notability.com')) {
    return 'notability';
  }
  if (host === 'arxiv.org' || host.endsWith('.arxiv.org')) return 'arxiv';
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'm.youtube.com')
    return 'youtube';
  if (host === 'github.com') return 'github';
  return 'link';
}

/** A readable name for a link nobody named. */
export function linkTitle(url: string): string {
  const kind = resourceKind(url);
  const path = linkPath(url);
  switch (kind) {
    case 'google-doc':
      return 'Google Doc';
    case 'google-sheet':
      return 'Google Sheet';
    case 'google-slides':
      return 'Google Slides';
    case 'google-drive':
      return 'Google Drive file';
    case 'notability':
      return 'Notability note';
    case 'arxiv': {
      const id = /\/(?:abs|pdf)\/([^/]+?)(?:\.pdf)?$/.exec(path)?.[1];
      return id ? `arXiv ${id}` : 'arXiv paper';
    }
    case 'youtube':
      return 'YouTube video';
    case 'github': {
      const [owner, repo] = path.split('/').filter(Boolean);
      if (owner && repo) return `${owner}/${repo}`;
      return owner ?? 'GitHub';
    }
    case 'link':
      return linkHost(url) ?? url;
  }
}

/** What a resource shows: its own title, or one made from its link. */
export function resourceTitle(resource: Resource): string {
  if (resource.title?.trim()) return resource.title.trim();
  return resource.url ? linkTitle(resource.url) : 'Untitled';
}

const SUGGESTIONS: { pattern: RegExp; title: string }[] = [
  {
    pattern: /\b(meet|meets|meeting|meetings|call|calls)\b/i,
    title: 'Meeting notes',
  },
  {
    pattern: /\b(read|reading|paper|papers|article|articles)\b/i,
    title: 'Paper link',
  },
  {
    pattern: /\b(write|writing|draft|drafts|drafting|essay|essays)\b/i,
    title: 'Draft doc',
  },
  {
    pattern: /\b(slide|slides|presentation|presentations|deck)\b/i,
    title: 'Slides',
  },
];

/**
 * Placeholders a step's wording hints at ("Call Prof. Lee" suggests
 * "Meeting notes"), leaving out any the step already has.
 */
export function suggestedPlaceholders(
  stepText: string,
  existing: readonly Resource[] = [],
): string[] {
  const have = new Set(
    existing.map((resource) => resourceTitle(resource).toLowerCase()),
  );
  return SUGGESTIONS.filter(
    ({ pattern, title }) =>
      pattern.test(stepText) && !have.has(title.toLowerCase()),
  ).map(({ title }) => title);
}
