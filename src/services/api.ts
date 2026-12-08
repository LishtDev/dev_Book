import type {
  NotebookDetail,
  NotebookSummary,
  PageDetail,
  ResourceCategory,
  ResourceItem,
  UrlMetadataPreview,
} from '../types/devbook.ts';

type TokenGetter = () => Promise<string>;

async function apiFetch<T>(
  path: string,
  getToken: TokenGetter,
  options: RequestInit = {}
): Promise<T> {
  const token = await getToken();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Une erreur serveur est survenue.'
    );
  }
  return data as T;
}

export const devbookApi = {
  listNotebooks: (getToken: TokenGetter) =>
    apiFetch<NotebookSummary[]>('/notebooks', getToken),

  createNotebook: (
    getToken: TokenGetter,
    payload: { title: string; description: string }
  ) =>
    apiFetch<NotebookSummary>('/notebooks', getToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNotebook: (getToken: TokenGetter, notebookId: number) =>
    apiFetch<NotebookDetail>(`/notebooks/${notebookId}`, getToken),

  updateNotebook: (
    getToken: TokenGetter,
    notebookId: number,
    payload: { title: string; description: string }
  ) =>
    apiFetch<NotebookSummary>(`/notebooks/${notebookId}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteNotebook: (getToken: TokenGetter, notebookId: number) =>
    apiFetch<{ deletedId: number }>(`/notebooks/${notebookId}`, getToken, {
      method: 'DELETE',
    }),

  createPage: (getToken: TokenGetter, notebookId: number) =>
    apiFetch<PageDetail>(`/notebooks/${notebookId}/pages`, getToken, {
      method: 'POST',
    }),

  deletePage: (getToken: TokenGetter, pageId: number) =>
    apiFetch<{ deletedId: number }>(`/pages/${pageId}`, getToken, {
      method: 'DELETE',
    }),

  createResource: (
    getToken: TokenGetter,
    pageId: number,
    payload: {
      title: string;
      url: string;
      description: string;
      category: ResourceCategory;
      position: number;
      imageUrl: string | null;
      faviconUrl: string | null;
    }
  ) =>
    apiFetch<ResourceItem>(`/pages/${pageId}/resources`, getToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateResource: (
    getToken: TokenGetter,
    resourceId: number,
    payload: {
      title: string;
      url: string;
      description: string;
      category: ResourceCategory;
      position?: number;
      imageUrl?: string | null;
      faviconUrl?: string | null;
    }
  ) =>
    apiFetch<ResourceItem>(`/resources/${resourceId}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteResource: (getToken: TokenGetter, resourceId: number) =>
    apiFetch<{ deletedId: number }>(`/resources/${resourceId}`, getToken, {
      method: 'DELETE',
    }),

  toggleFavorite: (getToken: TokenGetter, resourceId: number) =>
    apiFetch<{ isFavorite: boolean }>(
      `/resources/${resourceId}/favorite`,
      getToken,
      { method: 'POST' }
    ),

  listFavorites: (getToken: TokenGetter) =>
    apiFetch<ResourceItem[]>('/favorites', getToken),

  searchResources: (
    getToken: TokenGetter,
    query: string,
    category?: string
  ) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category && category !== 'Toutes') params.set('category', category);
    const qs = params.toString();
    return apiFetch<ResourceItem[]>(
      `/search${qs ? `?${qs}` : ''}`,
      getToken
    );
  },

  fetchMetadata: (getToken: TokenGetter, url: string) =>
    apiFetch<UrlMetadataPreview>('/metadata', getToken, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};
