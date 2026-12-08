import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { favorites, notebooks, pages, resources } from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  metadataRequestSchema,
  notebookInputSchema,
  RESOURCE_CATEGORIES,
  resourceCreateSchema,
  resourceUpdateSchema,
  type ResourceCategory,
} from '../types/devbook.ts';
import { fetchSafeUrlMetadata } from './ssrf.ts';

export const apiRouter = Router();

apiRouter.use(requireAuth);

function parsePositiveId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

function asCategory(value: string): ResourceCategory {
  return (RESOURCE_CATEGORIES as readonly string[]).includes(value)
    ? (value as ResourceCategory)
    : 'Autre';
}

apiRouter.get('/me', (req: AuthRequest, res) => {
  res.json(req.dbUser);
});

apiRouter.get('/notebooks', async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const userNotebooks = await db
      .select()
      .from(notebooks)
      .where(eq(notebooks.userId, userId))
      .orderBy(desc(notebooks.updatedAt));

    if (userNotebooks.length === 0) {
      res.json([]);
      return;
    }

    const notebookIds = userNotebooks.map((n) => n.id);
    const pageRows = await db
      .select({
        id: pages.id,
        notebookId: pages.notebookId,
      })
      .from(pages)
      .where(inArray(pages.notebookId, notebookIds));

    const pageIds = pageRows.map((p) => p.id);
    const resourceCountsByPage = new Map<number, number>();

    if (pageIds.length > 0) {
      const resourceRows = await db
        .select({
          pageId: resources.pageId,
          count: sql<number>`count(*)::int`,
        })
        .from(resources)
        .where(inArray(resources.pageId, pageIds))
        .groupBy(resources.pageId);

      for (const row of resourceRows) {
        resourceCountsByPage.set(row.pageId, row.count);
      }
    }

    const pagesByNotebook = new Map<number, number[]>();
    for (const p of pageRows) {
      const list = pagesByNotebook.get(p.notebookId) || [];
      list.push(p.id);
      pagesByNotebook.set(p.notebookId, list);
    }

    const summary = userNotebooks.map((nb) => {
      const nbPages = pagesByNotebook.get(nb.id) || [];
      const resourceCount = nbPages.reduce(
        (acc, pageId) => acc + (resourceCountsByPage.get(pageId) || 0),
        0
      );
      return {
        id: nb.id,
        title: nb.title,
        description: nb.description,
        pageCount: nbPages.length,
        resourceCount,
        createdAt: nb.createdAt.toISOString(),
        updatedAt: nb.updatedAt.toISOString(),
      };
    });

    res.json(summary);
  } catch (error) {
    console.error('Error listing notebooks:', error);
    res.status(500).json({ error: 'Impossible de charger tes cahiers.' });
  }
});

apiRouter.post('/notebooks', async (req: AuthRequest, res) => {
  const parsed = notebookInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Données de cahier invalides.',
    });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const created = await db.transaction(async (tx) => {
      const [nb] = await tx
        .insert(notebooks)
        .values({
          userId,
          title: parsed.data.title,
          description: parsed.data.description,
        })
        .returning();

      await tx.insert(pages).values({
        notebookId: nb.id,
        pageNumber: 1,
      });

      return nb;
    });

    res.status(201).json({
      id: created.id,
      title: created.title,
      description: created.description,
      pageCount: 1,
      resourceCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Error creating notebook:', error);
    res.status(500).json({ error: 'Impossible de créer le cahier.' });
  }
});

apiRouter.get('/notebooks/:id', async (req: AuthRequest, res) => {
  const notebookId = parsePositiveId(req.params.id);
  if (!notebookId) {
    res.status(400).json({ error: 'Identifiant de cahier invalide.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const [nb] = await db
      .select()
      .from(notebooks)
      .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)));

    if (!nb) {
      res.status(404).json({ error: 'Cahier introuvable.' });
      return;
    }

    const nbPages = await db
      .select()
      .from(pages)
      .where(eq(pages.notebookId, nb.id))
      .orderBy(asc(pages.pageNumber));

    const pageIds = nbPages.map((p) => p.id);
    const nbResources =
      pageIds.length > 0
        ? await db
            .select()
            .from(resources)
            .where(inArray(resources.pageId, pageIds))
            .orderBy(asc(resources.position))
        : [];

    const resourceIds = nbResources.map((r) => r.id);
    const favoriteResourceIds = new Set<number>();

    if (resourceIds.length > 0) {
      const favRows = await db
        .select({ resourceId: favorites.resourceId })
        .from(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            inArray(favorites.resourceId, resourceIds)
          )
        );
      for (const fav of favRows) {
        favoriteResourceIds.add(fav.resourceId);
      }
    }

    const resourcesByPage = new Map<number, typeof nbResources>();
    for (const r of nbResources) {
      const list = resourcesByPage.get(r.pageId) || [];
      list.push(r);
      resourcesByPage.set(r.pageId, list);
    }

    res.json({
      id: nb.id,
      title: nb.title,
      description: nb.description,
      createdAt: nb.createdAt.toISOString(),
      updatedAt: nb.updatedAt.toISOString(),
      pages: nbPages.map((p) => ({
        id: p.id,
        notebookId: p.notebookId,
        pageNumber: p.pageNumber,
        createdAt: p.createdAt.toISOString(),
        resources: (resourcesByPage.get(p.id) || []).map((r) => ({
          id: r.id,
          pageId: r.pageId,
          title: r.title,
          url: r.url,
          description: r.description,
          imageUrl: r.imageUrl,
          faviconUrl: r.faviconUrl,
          category: asCategory(r.category),
          position: r.position,
          isFavorite: favoriteResourceIds.has(r.id),
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        })),
      })),
    });
  } catch (error) {
    console.error('Error fetching notebook:', error);
    res.status(500).json({ error: 'Impossible de charger ce cahier.' });
  }
});

apiRouter.patch('/notebooks/:id', async (req: AuthRequest, res) => {
  const notebookId = parsePositiveId(req.params.id);
  if (!notebookId) {
    res.status(400).json({ error: 'Identifiant de cahier invalide.' });
    return;
  }

  const parsed = notebookInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Données de cahier invalides.',
    });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const [updated] = await db
      .update(notebooks)
      .set({
        title: parsed.data.title,
        description: parsed.data.description,
        updatedAt: new Date(),
      })
      .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Cahier introuvable.' });
      return;
    }

    res.json({
      id: updated.id,
      title: updated.title,
      description: updated.description,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Error updating notebook:', error);
    res.status(500).json({ error: 'Impossible de modifier le cahier.' });
  }
});

apiRouter.delete('/notebooks/:id', async (req: AuthRequest, res) => {
  const notebookId = parsePositiveId(req.params.id);
  if (!notebookId) {
    res.status(400).json({ error: 'Identifiant de cahier invalide.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const deleted = await db
      .delete(notebooks)
      .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
      .returning({ id: notebooks.id });

    if (!deleted.length) {
      res.status(404).json({ error: 'Cahier introuvable.' });
      return;
    }

    res.json({ deletedId: deleted[0].id });
  } catch (error) {
    console.error('Error deleting notebook:', error);
    res.status(500).json({ error: 'Impossible de supprimer le cahier.' });
  }
});

apiRouter.post('/notebooks/:id/pages', async (req: AuthRequest, res) => {
  const notebookId = parsePositiveId(req.params.id);
  if (!notebookId) {
    res.status(400).json({ error: 'Identifiant de cahier invalide.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const createdPage = await db.transaction(async (tx) => {
      const [nb] = await tx
        .select({ id: notebooks.id })
        .from(notebooks)
        .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)));

      if (!nb) return null;

      const existingPages = await tx
        .select({ pageNumber: pages.pageNumber })
        .from(pages)
        .where(eq(pages.notebookId, nb.id))
        .orderBy(desc(pages.pageNumber));

      const nextNumber =
        existingPages.length > 0 ? existingPages[0].pageNumber + 1 : 1;

      const [newPage] = await tx
        .insert(pages)
        .values({
          notebookId: nb.id,
          pageNumber: nextNumber,
        })
        .returning();

      await tx
        .update(notebooks)
        .set({ updatedAt: new Date() })
        .where(eq(notebooks.id, nb.id));

      return newPage;
    });

    if (!createdPage) {
      res.status(404).json({ error: 'Cahier introuvable.' });
      return;
    }

    res.status(201).json({
      id: createdPage.id,
      notebookId: createdPage.notebookId,
      pageNumber: createdPage.pageNumber,
      createdAt: createdPage.createdAt.toISOString(),
      resources: [],
    });
  } catch (error) {
    console.error('Error creating page:', error);
    res.status(500).json({ error: 'Impossible d’ajouter une feuille.' });
  }
});

apiRouter.delete('/pages/:pageId', async (req: AuthRequest, res) => {
  const pageId = parsePositiveId(req.params.pageId);
  if (!pageId) {
    res.status(400).json({ error: 'Identifiant de feuille invalide.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const outcome = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          pageId: pages.id,
          notebookId: notebooks.id,
          userId: notebooks.userId,
        })
        .from(pages)
        .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
        .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)));

      if (!row) {
        return { status: 'not_found' as const };
      }

      const siblingPages = await tx
        .select({ id: pages.id })
        .from(pages)
        .where(eq(pages.notebookId, row.notebookId));

      if (siblingPages.length <= 1) {
        return { status: 'last_page' as const };
      }

      await tx.delete(pages).where(eq(pages.id, row.pageId));

      const remaining = await tx
        .select()
        .from(pages)
        .where(eq(pages.notebookId, row.notebookId))
        .orderBy(asc(pages.pageNumber));

      for (let idx = 0; idx < remaining.length; idx++) {
        const expected = idx + 1;
        if (remaining[idx].pageNumber !== expected) {
          await tx
            .update(pages)
            .set({ pageNumber: expected })
            .where(eq(pages.id, remaining[idx].id));
        }
      }

      await tx
        .update(notebooks)
        .set({ updatedAt: new Date() })
        .where(eq(notebooks.id, row.notebookId));

      return { status: 'deleted' as const, deletedId: row.pageId };
    });

    if (outcome.status === 'not_found') {
      res.status(404).json({ error: 'Feuille introuvable.' });
      return;
    }

    if (outcome.status === 'last_page') {
      res.status(400).json({
        error: 'Un cahier doit conserver au moins une feuille.',
      });
      return;
    }

    res.json({ deletedId: outcome.deletedId });
  } catch (error) {
    console.error('Error deleting page:', error);
    res.status(500).json({ error: 'Impossible de supprimer la feuille.' });
  }
});

apiRouter.post('/pages/:pageId/resources', async (req: AuthRequest, res) => {
  const pageId = parsePositiveId(req.params.pageId);
  if (!pageId) {
    res.status(400).json({ error: 'Identifiant de feuille invalide.' });
    return;
  }

  const parsed = resourceCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Données de ressource invalides.',
    });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const outcome = await db.transaction(async (tx) => {
      const [ownerRow] = await tx
        .select({
          pageId: pages.id,
          notebookId: notebooks.id,
        })
        .from(pages)
        .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
        .where(and(eq(pages.id, pageId), eq(notebooks.userId, userId)));

      if (!ownerRow) {
        return { status: 'not_found' as const };
      }

      const existingResources = await tx
        .select({
          id: resources.id,
          position: resources.position,
        })
        .from(resources)
        .where(eq(resources.pageId, pageId));

      if (existingResources.length >= 6) {
        return { status: 'sheet_full' as const };
      }

      if (existingResources.some((r) => r.position === parsed.data.position)) {
        return { status: 'position_taken' as const };
      }

      const [inserted] = await tx
        .insert(resources)
        .values({
          pageId,
          title: parsed.data.title,
          url: parsed.data.url,
          description: parsed.data.description,
          category: parsed.data.category,
          position: parsed.data.position,
          imageUrl: parsed.data.imageUrl || null,
          faviconUrl: parsed.data.faviconUrl || null,
        })
        .returning();

      await tx
        .update(notebooks)
        .set({ updatedAt: new Date() })
        .where(eq(notebooks.id, ownerRow.notebookId));

      return { status: 'created' as const, resource: inserted };
    });

    if (outcome.status === 'not_found') {
      res.status(404).json({ error: 'Feuille introuvable.' });
      return;
    }
    if (outcome.status === 'sheet_full') {
      res.status(409).json({
        error: 'Cette feuille contient déjà le maximum de 6 ressources.',
      });
      return;
    }
    if (outcome.status === 'position_taken') {
      res.status(409).json({
        error: `L’emplacement ${parsed.data.position} est déjà occupé sur cette feuille.`,
      });
      return;
    }

    const r = outcome.resource;
    res.status(201).json({
      id: r.id,
      pageId: r.pageId,
      title: r.title,
      url: r.url,
      description: r.description,
      imageUrl: r.imageUrl,
      faviconUrl: r.faviconUrl,
      category: asCategory(r.category),
      position: r.position,
      isFavorite: false,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Error creating resource:', error);
    res.status(500).json({ error: 'Impossible d’enregistrer la ressource.' });
  }
});

apiRouter.patch('/resources/:id', async (req: AuthRequest, res) => {
  const resourceId = parsePositiveId(req.params.id);
  if (!resourceId) {
    res.status(400).json({ error: 'Identifiant de ressource invalide.' });
    return;
  }

  const parsed = resourceUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Données de ressource invalides.',
    });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const outcome = await db.transaction(async (tx) => {
      const [owned] = await tx
        .select({
          resource: resources,
          notebookId: notebooks.id,
        })
        .from(resources)
        .innerJoin(pages, eq(resources.pageId, pages.id))
        .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
        .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)));

      if (!owned) {
        return { status: 'not_found' as const };
      }

      const targetPosition = parsed.data.position ?? owned.resource.position;

      if (targetPosition !== owned.resource.position) {
        const [conflict] = await tx
          .select({ id: resources.id })
          .from(resources)
          .where(
            and(
              eq(resources.pageId, owned.resource.pageId),
              eq(resources.position, targetPosition)
            )
          );
        if (conflict) {
          return { status: 'position_taken' as const, targetPosition };
        }
      }

      const [updated] = await tx
        .update(resources)
        .set({
          title: parsed.data.title,
          url: parsed.data.url,
          description: parsed.data.description,
          category: parsed.data.category,
          position: targetPosition,
          imageUrl:
            parsed.data.imageUrl !== undefined
              ? parsed.data.imageUrl
              : owned.resource.imageUrl,
          faviconUrl:
            parsed.data.faviconUrl !== undefined
              ? parsed.data.faviconUrl
              : owned.resource.faviconUrl,
          updatedAt: new Date(),
        })
        .where(eq(resources.id, resourceId))
        .returning();

      await tx
        .update(notebooks)
        .set({ updatedAt: new Date() })
        .where(eq(notebooks.id, owned.notebookId));

      const [fav] = await tx
        .select({ id: favorites.id })
        .from(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            eq(favorites.resourceId, resourceId)
          )
        );

      return { status: 'updated' as const, resource: updated, isFavorite: Boolean(fav) };
    });

    if (outcome.status === 'not_found') {
      res.status(404).json({ error: 'Ressource introuvable.' });
      return;
    }
    if (outcome.status === 'position_taken') {
      res.status(409).json({
        error: `L’emplacement ${outcome.targetPosition} est déjà occupé sur cette feuille.`,
      });
      return;
    }

    const r = outcome.resource;
    res.json({
      id: r.id,
      pageId: r.pageId,
      title: r.title,
      url: r.url,
      description: r.description,
      imageUrl: r.imageUrl,
      faviconUrl: r.faviconUrl,
      category: asCategory(r.category),
      position: r.position,
      isFavorite: outcome.isFavorite,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('Error updating resource:', error);
    res.status(500).json({ error: 'Impossible de modifier la ressource.' });
  }
});

apiRouter.delete('/resources/:id', async (req: AuthRequest, res) => {
  const resourceId = parsePositiveId(req.params.id);
  if (!resourceId) {
    res.status(400).json({ error: 'Identifiant de ressource invalide.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const deleted = await db.transaction(async (tx) => {
      const [owned] = await tx
        .select({
          id: resources.id,
          notebookId: notebooks.id,
        })
        .from(resources)
        .innerJoin(pages, eq(resources.pageId, pages.id))
        .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
        .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)));

      if (!owned) return null;

      await tx.delete(resources).where(eq(resources.id, owned.id));
      await tx
        .update(notebooks)
        .set({ updatedAt: new Date() })
        .where(eq(notebooks.id, owned.notebookId));

      return owned.id;
    });

    if (!deleted) {
      res.status(404).json({ error: 'Ressource introuvable.' });
      return;
    }

    res.json({ deletedId: deleted });
  } catch (error) {
    console.error('Error deleting resource:', error);
    res.status(500).json({ error: 'Impossible de supprimer la ressource.' });
  }
});

apiRouter.post('/resources/:id/favorite', async (req: AuthRequest, res) => {
  const resourceId = parsePositiveId(req.params.id);
  if (!resourceId) {
    res.status(400).json({ error: 'Identifiant de ressource invalide.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const result = await db.transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: resources.id })
        .from(resources)
        .innerJoin(pages, eq(resources.pageId, pages.id))
        .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
        .where(and(eq(resources.id, resourceId), eq(notebooks.userId, userId)));

      if (!owned) return null;

      const [existing] = await tx
        .select({ id: favorites.id })
        .from(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            eq(favorites.resourceId, resourceId)
          )
        );

      if (existing) {
        await tx.delete(favorites).where(eq(favorites.id, existing.id));
        return { isFavorite: false };
      }

      await tx.insert(favorites).values({
        userId,
        resourceId,
      });
      return { isFavorite: true };
    });

    if (!result) {
      res.status(404).json({ error: 'Ressource introuvable.' });
      return;
    }

    res.json(result);
  } catch (error) {
    console.error('Error toggling favorite:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour les favoris.' });
  }
});

apiRouter.get('/favorites', async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const rows = await db
      .select({
        resource: resources,
        pageNumber: pages.pageNumber,
        notebookId: notebooks.id,
        notebookTitle: notebooks.title,
      })
      .from(favorites)
      .innerJoin(resources, eq(favorites.resourceId, resources.id))
      .innerJoin(pages, eq(resources.pageId, pages.id))
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(eq(favorites.userId, userId), eq(notebooks.userId, userId)))
      .orderBy(desc(favorites.createdAt));

    res.json(
      rows.map((row) => ({
        id: row.resource.id,
        pageId: row.resource.pageId,
        title: row.resource.title,
        url: row.resource.url,
        description: row.resource.description,
        imageUrl: row.resource.imageUrl,
        faviconUrl: row.resource.faviconUrl,
        category: asCategory(row.resource.category),
        position: row.resource.position,
        isFavorite: true,
        notebookId: row.notebookId,
        notebookTitle: row.notebookTitle,
        pageNumber: row.pageNumber,
        createdAt: row.resource.createdAt.toISOString(),
        updatedAt: row.resource.updatedAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error('Error fetching favorites:', error);
    res.status(500).json({ error: 'Impossible de charger les favoris.' });
  }
});

apiRouter.get('/search', async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawCategory =
      typeof req.query.category === 'string' ? req.query.category.trim() : '';

    const conditions = [eq(notebooks.userId, userId)];

    if (rawQuery) {
      const pattern = `%${rawQuery}%`;
      const queryMatch = or(
        ilike(resources.title, pattern),
        ilike(resources.category, pattern),
        ilike(resources.url, pattern),
        ilike(resources.description, pattern)
      );
      if (queryMatch) {
        conditions.push(queryMatch);
      }
    }

    if (rawCategory && rawCategory !== 'Toutes') {
      conditions.push(eq(resources.category, rawCategory));
    }

    const rows = await db
      .select({
        resource: resources,
        pageNumber: pages.pageNumber,
        notebookId: notebooks.id,
        notebookTitle: notebooks.title,
      })
      .from(resources)
      .innerJoin(pages, eq(resources.pageId, pages.id))
      .innerJoin(notebooks, eq(pages.notebookId, notebooks.id))
      .where(and(...conditions))
      .orderBy(desc(resources.updatedAt))
      .limit(60);

    const resourceIds = rows.map((r) => r.resource.id);
    const favSet = new Set<number>();

    if (resourceIds.length > 0) {
      const favRows = await db
        .select({ resourceId: favorites.resourceId })
        .from(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            inArray(favorites.resourceId, resourceIds)
          )
        );
      for (const fav of favRows) {
        favSet.add(fav.resourceId);
      }
    }

    res.json(
      rows.map((row) => ({
        id: row.resource.id,
        pageId: row.resource.pageId,
        title: row.resource.title,
        url: row.resource.url,
        description: row.resource.description,
        imageUrl: row.resource.imageUrl,
        faviconUrl: row.resource.faviconUrl,
        category: asCategory(row.resource.category),
        position: row.resource.position,
        isFavorite: favSet.has(row.resource.id),
        notebookId: row.notebookId,
        notebookTitle: row.notebookTitle,
        pageNumber: row.pageNumber,
        createdAt: row.resource.createdAt.toISOString(),
        updatedAt: row.resource.updatedAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error('Error searching resources:', error);
    res.status(500).json({ error: 'Impossible d’effectuer la recherche.' });
  }
});

apiRouter.post('/metadata', async (req: AuthRequest, res) => {
  const parsed = metadataRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'URL invalide.',
    });
    return;
  }

  try {
    const metadata = await fetchSafeUrlMetadata(parsed.data.url);
    res.json(metadata);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'URL non autorisée.';
    res.status(400).json({ error: message });
  }
});
