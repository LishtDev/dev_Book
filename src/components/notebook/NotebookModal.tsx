import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { notebookInputSchema } from '../../types/devbook.ts';

interface NotebookModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTitle?: string;
  initialDescription?: string;
  onClose: () => void;
  onSubmit: (values: { title: string; description: string }) => Promise<void>;
}

export function NotebookModal({
  open,
  mode,
  initialTitle = '',
  initialDescription = '',
  onClose,
  onSubmit,
}: NotebookModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setDescription(initialDescription);
      setError(null);
      setSubmitting(false);
    }
  }, [open, initialTitle, initialDescription]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const parsed = notebookInputSchema.safeParse({ title, description });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Champs invalides.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le cahier.'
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
      aria-labelledby="notebook-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-[#FAF6EE] border border-[#E2D9C8] rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2D9C8] pb-4">
          <h2
            id="notebook-modal-title"
            className="font-display text-xl font-semibold text-[#1F1A17]"
          >
            {mode === 'create' ? 'Nouveau cahier' : 'Modifier le cahier'}
          </h2>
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

          <div>
            <label
              htmlFor="notebook-title"
              className="block text-sm font-medium text-[#1F1A17] mb-1.5"
            >
              Nom du cahier
            </label>
            <input
              id="notebook-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              required
              placeholder="Ex. Stack Frontend React, API & Cloud…"
              className="w-full min-h-[44px] rounded-xl border border-[#D4C7B2] bg-[#FDFBF7] px-3.5 py-2.5 text-sm text-[#1F1A17] placeholder:text-[#5E544C]/60 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]"
            />
          </div>

          <div>
            <label
              htmlFor="notebook-description"
              className="block text-sm font-medium text-[#1F1A17] mb-1.5"
            >
              Description (optionnelle)
            </label>
            <textarea
              id="notebook-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={280}
              rows={3}
              placeholder="À quoi sert ce cahier ? Ex. Documentations TypeScript, outils CSS et dépôts de référence."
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
                  ? 'Créer le cahier'
                  : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
