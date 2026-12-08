import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notebooks = pgTable(
  'notebooks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('notebooks_user_id_idx').on(table.userId)]
);

export const pages = pgTable(
  'pages',
  {
    id: serial('id').primaryKey(),
    notebookId: integer('notebook_id')
      .references(() => notebooks.id, { onDelete: 'cascade' })
      .notNull(),
    pageNumber: integer('page_number').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('pages_notebook_id_idx').on(table.notebookId),
    uniqueIndex('pages_notebook_page_number_uidx').on(
      table.notebookId,
      table.pageNumber
    ),
    check('pages_page_number_positive', sql`${table.pageNumber} >= 1`),
  ]
);

export const resources = pgTable(
  'resources',
  {
    id: serial('id').primaryKey(),
    pageId: integer('page_id')
      .references(() => pages.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    url: text('url').notNull(),
    description: text('description').default('').notNull(),
    imageUrl: text('image_url'),
    faviconUrl: text('favicon_url'),
    category: text('category').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('resources_page_id_idx').on(table.pageId),
    uniqueIndex('resources_page_position_uidx').on(table.pageId, table.position),
    check(
      'resources_position_range',
      sql`${table.position} >= 1 AND ${table.position} <= 6`
    ),
  ]
);

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    resourceId: integer('resource_id')
      .references(() => resources.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('favorites_user_id_idx').on(table.userId),
    uniqueIndex('favorites_user_resource_uidx').on(
      table.userId,
      table.resourceId
    ),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  notebooks: many(notebooks),
  favorites: many(favorites),
}));

export const notebooksRelations = relations(notebooks, ({ one, many }) => ({
  owner: one(users, {
    fields: [notebooks.userId],
    references: [users.id],
  }),
  pages: many(pages),
}));

export const pagesRelations = relations(pages, ({ one, many }) => ({
  notebook: one(notebooks, {
    fields: [pages.notebookId],
    references: [notebooks.id],
  }),
  resources: many(resources),
}));

export const resourcesRelations = relations(resources, ({ one, many }) => ({
  page: one(pages, {
    fields: [resources.pageId],
    references: [pages.id],
  }),
  favorites: many(favorites),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id],
  }),
  resource: one(resources, {
    fields: [favorites.resourceId],
    references: [resources.id],
  }),
}));
