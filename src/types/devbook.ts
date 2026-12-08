import { z } from 'zod';

export const RESOURCE_CATEGORIES = [
  'Projet',
  'Site web',
  'Application',
  'Outil dev',
  'Documentation',
  'Autre',
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const notebookInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Le titre du cahier est requis.')
    .max(80, 'Le titre ne doit pas dépasser 80 caractères.'),
  description: z
    .string()
    .trim()
    .max(280, 'La description ne doit pas dépasser 280 caractères.')
    .optional()
    .default(''),
});

export const resourceUrlSchema = z
  .string()
  .trim()
  .url('Entre une URL valide (ex: https://react.dev).')
  .refine(
    (val) => val.startsWith('http://') || val.startsWith('https://'),
    'Seuls les protocoles http:// et https:// sont autorisés.'
  );

export const resourceCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Le titre de la ressource est requis.')
    .max(120, 'Le titre ne doit pas dépasser 120 caractères.'),
  url: resourceUrlSchema,
  description: z
    .string()
    .trim()
    .max(320, 'La description ne doit pas dépasser 320 caractères.')
    .optional()
    .default(''),
  category: z.enum(RESOURCE_CATEGORIES),
  position: z
    .number()
    .int()
    .min(1, 'La position doit être comprise entre 1 et 6.')
    .max(6, 'La position doit être comprise entre 1 et 6.'),
  imageUrl: z.string().trim().url().nullable().optional(),
  faviconUrl: z.string().trim().url().nullable().optional(),
});

export const resourceUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Le titre de la ressource est requis.')
    .max(120, 'Le titre ne doit pas dépasser 120 caractères.'),
  url: resourceUrlSchema,
  description: z
    .string()
    .trim()
    .max(320, 'La description ne doit pas dépasser 320 caractères.')
    .optional()
    .default(''),
  category: z.enum(RESOURCE_CATEGORIES),
  position: z
    .number()
    .int()
    .min(1, 'La position doit être comprise entre 1 et 6.')
    .max(6, 'La position doit être comprise entre 1 et 6.')
    .optional(),
  imageUrl: z.string().trim().url().nullable().optional(),
  faviconUrl: z.string().trim().url().nullable().optional(),
});

export const metadataRequestSchema = z.object({
  url: resourceUrlSchema,
});

export interface NotebookSummary {
  id: number;
  title: string;
  description: string;
  pageCount: number;
  resourceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceItem {
  id: number;
  pageId: number;
  title: string;
  url: string;
  description: string;
  imageUrl: string | null;
  faviconUrl: string | null;
  category: ResourceCategory;
  position: number;
  isFavorite: boolean;
  notebookId?: number;
  notebookTitle?: string;
  pageNumber?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageDetail {
  id: number;
  notebookId: number;
  pageNumber: number;
  createdAt: string;
  resources: ResourceItem[];
}

export interface NotebookDetail {
  id: number;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  pages: PageDetail[];
}

export interface UrlMetadataPreview {
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  faviconUrl: string | null;
  fetchedSuccessfully: boolean;
  warning?: string;
}
