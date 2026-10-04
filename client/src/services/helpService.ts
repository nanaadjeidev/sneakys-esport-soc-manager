export interface HelpStep {
  title: string;
  description: string;
  screenshot_caption?: string;
  image_url?: string;
}

export interface MathBlock {
  heading: string;
  latex: string;
  description: string;
}

export interface RelatedTopic {
  slug: string;
  label: string;
}

export interface HelpTopic {
  id: number;
  slug: string;
  parent_slug: string | null;
  title: string;
  intro: string;
  steps: HelpStep[];
  tips: string[];
  math_blocks: MathBlock[];
  steps_label?: string | null;
  related_topics?: RelatedTopic[];
  sort_order: number;
  is_published?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface HelpTopicTree extends HelpTopic {
  children: HelpTopicTree[];
}

export function buildTree(topics: HelpTopic[]): HelpTopicTree[] {
  const map = new Map<string, HelpTopicTree>();
  for (const t of topics) map.set(t.slug, { ...t, children: [] });

  const roots: HelpTopicTree[] = [];
  for (const node of map.values()) {
    if (node.parent_slug) {
      map.get(node.parent_slug)?.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export async function fetchHelpTopics(): Promise<HelpTopic[]> {
  const res = await fetch('/api/help/topics');
  if (!res.ok) throw new Error('Failed to fetch help topics');
  const data = await res.json();
  return data.topics;
}

export async function fetchAdminHelpTopics(): Promise<HelpTopic[]> {
  const res = await fetch('/api/admin/help/topics', { credentials: 'include' });
  if (!res.ok) throw new Error('Failed to fetch help topics');
  const data = await res.json();
  return data.topics;
}

export async function createHelpTopic(body: Omit<HelpTopic, 'id' | 'created_at' | 'updated_at'>): Promise<HelpTopic> {
  const res = await fetch('/api/admin/help/topics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? 'Failed to create topic');
  }
  return (await res.json()).topic;
}

export async function updateHelpTopic(id: number, body: Omit<HelpTopic, 'id' | 'created_at' | 'updated_at'>): Promise<HelpTopic> {
  const res = await fetch(`/api/admin/help/topics/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? 'Failed to update topic');
  }
  return (await res.json()).topic;
}

export async function deleteHelpTopic(id: number): Promise<void> {
  const res = await fetch(`/api/admin/help/topics/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? 'Failed to delete topic');
  }
}

export async function uploadHelpScreenshot(file: File): Promise<{ url: string }> {
  const fd = new FormData();
  fd.append('screenshot', file);
  const res = await fetch('/api/admin/help/screenshot', {
    method: 'POST',
    credentials: 'include',
    body: fd,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? 'Upload failed');
  }
  return res.json();
}

export async function reorderHelpTopics(updates: { id: number; sort_order: number }[]): Promise<void> {
  const res = await fetch('/api/admin/help/topics/reorder', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ updates }),
  });
  if (!res.ok) throw new Error('Failed to reorder topics');
}
