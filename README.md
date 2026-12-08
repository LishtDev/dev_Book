# DevBook

**« Tous tes projets. Tous tes liens. Un seul endroit. »**

DevBook est un cahier numérique conçu pour les développeurs afin de centraliser, organiser et retrouver facilement leurs projets, documentations, applications et outils dans une interface inspirée de la papeterie traditionnelle.

---

## Technologies utilisées

- **Frontend** : React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide React
- **Backend** : Express (Node.js / `tsx`), validation Zod, parsing HTML `cheerio` (proxy métadonnées anti-SSRF)
- **Base de données** : PostgreSQL (Cloud SQL) avec Drizzle ORM (`pg`, `drizzle-orm`, `drizzle-kit`)
- **Authentification** : Firebase Authentication (Google Sign-In) + vérification serveur via `firebase-admin`

---

## Fonctionnalités disponibles

- **Authentification & Isolation** : Connexion sécurisée et vérification du jeton Bearer côté serveur ; chaque utilisateur n'accède qu'à ses propres cahiers, feuilles, ressources et favoris.
- **Gestion des cahiers** : Création, consultation, renommage, description, suppression (avec confirmation) et comptage des feuilles et ressources.
- **Feuilles & 6 emplacements** : Navigation précédent/suivant et accès direct par numéro de feuille ; ajout/suppression de feuilles ; contrainte stricte d'un maximum de **6 emplacements uniques** (positions 1 à 6) par feuille, vérifiée en base (`CHECK` + index unique) et côté serveur.
- **Ressources & Aperçus sécurisés** : Ajout, modification, suppression, ouverture dans un nouvel onglet, récupération automatique Open Graph / titre / description / favicon côté serveur avec protection anti-SSRF (blocage localhost, IP privées, redirections internes), et saisie manuelle toujours disponible.
- **Favoris & Recherche** : Épinglage de ressources en favoris et recherche instantanée par titre, catégorie, URL ou description.
- **Responsive Android & Desktop** : Interface cahier avec reliure cuir et papier ivoire sur ordinateur, ergonomie mobile-first avec cibles tactiles ≥ 44 px et barre de navigation basse sur smartphone.

---

## Structure du projet

```text
devbook/
├── public/
│   ├── icons/devbook-icon.svg
│   └── manifest.json
├── src/
│   ├── assets/images/
│   ├── components/
│   │   ├── auth/LoginScreen.tsx
│   │   ├── layout/TopNav.tsx
│   │   ├── notebook/
│   │   ├── pages/NotebookWorkspace.tsx
│   │   ├── resources/
│   │   └── ui/ConfirmDialog.tsx
│   ├── context/AuthContext.tsx
│   ├── db/
│   │   ├── drizzle.config.ts
│   │   ├── index.ts
│   │   ├── schema.ts
│   │   └── users.ts
│   ├── lib/
│   │   ├── firebase.ts
│   │   └── firebase-admin.ts
│   ├── middleware/auth.ts
│   ├── server/
│   │   ├── routes.ts
│   │   └── ssrf.ts
│   ├── services/api.ts
│   ├── types/devbook.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── server.ts
├── firebase-applet-config.json
├── package.json
└── README.md
```

---

## Variables d'environnement

Provisionnées automatiquement par la plateforme pour PostgreSQL et Firebase :
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` (accès runtime applicatif)
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (migrations Drizzle Kit)
- `firebase-applet-config.json` (configuration Firebase du projet)

---

## Commandes de lancement

```bash
# Installer les dépendances
npm install

# Démarrer en développement (Express + Vite sur port 3000)
npm run dev

# Vérifier le typage TypeScript
npm run lint

# Compiler pour la production
npm run build

# Lancer le serveur de production
npm start
```
