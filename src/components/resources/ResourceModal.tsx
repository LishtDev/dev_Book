import { useEffect, useState, type FormEvent } from 'react';
import { Globe, Loader2, Sparkles, X } from 'lucide-react';
import {
  RESOURCE_CATEGORIES,
  resourceCreateSchema,
  resourceUrlSchema,
  type ResourceCategory,
  type ResourceItem,
} from '../../types/devbook.ts';

interface ResourceModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  position: number;
  initialResource?: ResourceItem | null;
  onClose: () => void;
  onFetchMetadata: (url: string) => Promise<{
    url: string;
    title: string;
    description: string;
    imageUrl: string | null;
    faviconUrl: string | null;
    fetchedSuccessfully: boolean;
    warning?: string;
  }>;
  onSubmit: (values: {
    title: string;
    url: string;
    description: string;
    category: ResourceCategory;
    position: number;
    imageUrl: string | null;
    faviconUrl: string | null;
  }) => Promise<void>;
}

export function ResourceModal({
  open,
  mode,
  position,
  initialResource,
  onClose,
  onFetchMetadata,
  onSubmit,
}: ResourceModalProps) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('Documentation');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(null);

  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [metaWarning, setMetaWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && initialResource) {
        setUrl(initialResource.url);
        setTitle(initialResource.title);
        setDescription(initialResource.description);
        setCategory(initialResource.category);
        setImageUrl(initialResource.imageUrl);
        setFaviconUrl(initialResource.faviconUrl);
      } else {
        setUrl('');
        setTitle('');
        setDescription('');
        setCategory('Documentation');
        setImageUrl(null);
        setFaviconUrl(null);
      }
      setMetaWarning(null);
      setError(null);
      setFetchingMeta(false);
      setSubmitting(false);
    }
  }, [open, mode, initialResource]);

  if (!open) return null;

  const handleFetchPreview = async () => {
    if (fetchingMeta) return;
    const normalized = url.trim().startsWith('http')
      ? url.trim()
      : `https://${url.trim()}`;

    const check = resourceUrlSchema.safeParse(normalized);
    if (!check.success) {
      setError(check.error.issues[0]?.message || 'URL invalide.');
      return;
    }

    setUrl(normalized);
    setFetchingMeta(true);
    setError(null);
    setMetaWarning(null);

    try {
      const meta = await onFetchMetadata(normalized);
      if (!title.trim() || mode === 'create') {
        setTitle(meta.title);
      }
      if (!description.trim() || mode === 'create') {
        setDescription(meta.description);
      }
      setImageUrl(meta.imageUrl);
      setFaviconUrl(meta.faviconUrl);
      if (meta.warning) {
        setMetaWarning(meta.warning);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de récupérer l’aperçu de cette URL.'
      );
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const normalizedUrl =
      url.trim() && !url.trim().startsWith('http')
        ? `https://${url.trim()}`
        : url.trim();

    const parsed = resourceCreateSchema.safeParse({
      title,
      url: normalizedUrl,
      description,
      category,
      position,
      imageUrl,
      faviconUrl,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Vérifie les champs saisis.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        title: parsed.data.title,
        url: parsed.data.url,
        description: parsed.data.description,
        category: parsed.data.category,
        position: parsed.data.position,
        imageUrl: parsed.data.imageUrl ?? null,
        faviconUrl: parsed.data.faviconUrl ?? null,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer cette ressource.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1C16]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-modal-title"
    >
      <div className="w-full sm:max-w-xl bg-[#FAF6EE] border border-[#E2D9C8] rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2D9C8] pb-4">
          <div>
            <p className="text-xs font-mono tabular-nums text-[#996C3E]">
              Emplacement {position} / 6
            </p>
            <h2
              id="resource-modal-title"
              className="font-display text-xl font-semibold text-[#1F1A17]"
            >
              {mode === 'create'
                ? 'Ajouter une ressource'
                : 'Modifier la ressource'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fermer"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5E544C] hover:bg-[#EFE8DA] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {metaWarning && (
            <div className="rounded-xl border border-[#B48454]/40 bg-[#EFE8DA] px-4 py-3 text-xs text-[#3B2820]">
              {metaWarning}
            </div>
          )}

          <div>
            <label
              htmlFor="resource-url"
              className="block text-sm font-medium text-[#1F1A17] mb-1.5"
            >
              URL de la ressource
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Globe className="w-4 h-4 text-[#5E544C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="resource-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                  placeholder="https://react.dev"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] text-sm font-mono text-[#1F1A17] placeholder:text-[#5E544C]/60 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
                />
              </div>
              <button
                type="button"
                onClick={handleFetchPreview}
                disabled={fetchingMeta || !url.trim()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#B48454]/50 bg-[#EFE8DA] hover:bg-[#E2D9C8] text-xs font-semibold text-[#3B2820] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                {fetchingMeta ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyse…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#996C3E]" />
                    <span>Récupérer l’aperçu</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {imageUrl && (
            <div className="rounded-xl border border-[#E2D9C8] bg-[#FDFBF7] overflow-hidden">
              <img
                src={imageUrl}
                alt="Aperçu Open Graph de la ressource"
                referrerPolicy="no-referrer"
                onError={() => setImageUrl(null)}
                className="w-full h-36 object-cover"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="resource-title"
                className="block text-sm font-medium text-[#1F1A17] mb-1.5"
              >
                Titre
              </label>
              <input
                id="resource-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={120}
                placeholder="Ex. Documentation React"
                className="w-full min-h-[44px] rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] px-3.5 py-2 text-sm text-[#1F1A17] placeholder:text-[#5E544C]/60 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
              />
            </div>

            <div>
              <label
                htmlFor="resource-category"
                className="block text-sm font-medium text-[#1F1A17] mb-1.5"
              >
                Catégorie
              </label>
              <select
                id="resource-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ResourceCategory)
                }
                className="w-full min-h-[44px] rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] px-3.5 py-2 text-sm text-[#1F1A17] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
              >
                {RESOURCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="resource-description"
              className="block text-sm font-medium text-[#1F1A17] mb-1.5"
            >
              Description courte
            </label>
            <textarea
              id="resource-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={320}
              placeholder="Note rapide sur l’utilité de ce lien pour tes projets…"
              className="w-full rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] px-3.5 py-2.5 text-sm text-[#1F1A17] placeholder:text-[#5E544C]/60 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
            />
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2D9C8] bg-[#FDFBF7] text-sm font-medium text-[#1F1A17] hover:bg-[#EFE8DA] transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-sm font-medium text-white disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Enregistrement…'
                : mode === 'create'
                  ? 'Ajouter à la feuille'
                  : 'Enregistrer les modifications'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
