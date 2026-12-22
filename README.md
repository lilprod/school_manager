# Gestion d'École — School Management System

Système de gestion scolaire multi-écoles : authentification par rôle, gestion
des élèves, enseignants, classes, matières, présences, notes et bulletins,
emploi du temps, examens, communication, finance (frais de scolarité) et
rapports, avec une couche SaaS (écoles, plans, abonnements manuels).

Backend TypeScript/NestJS + PostgreSQL/Prisma, frontend React/TypeScript.
Voir [État d'avancement](#état-davancement) pour ce qui est livré ou non
(bibliothèque et transport ne sont pas encore développés) et la
[Roadmap](#roadmap--prochaines-phases).

## Stack technique

| Composant | Technologie |
|---|---|
| Backend | NestJS (TypeScript, ESM), Prisma ORM, PostgreSQL |
| Authentification | JWT (access + refresh tokens rotatifs), RBAC |
| Rate-limiting | `@nestjs/throttler` (inscription self-service) |
| Fichiers / PDF | `multer` (upload photo), `pdfkit` (carte d'élève, bulletin PDF) |
| Frontend | React 19 + Vite, TypeScript, Tailwind CSS v4 |
| État / données | Zustand (auth), TanStack Query (données serveur) |
| Formulaires | React Hook Form + Zod |
| i18n | i18next (Français par défaut, Anglais) |
| Documentation API | Swagger (`/docs` sur le backend) |

## Structure du dépôt

```
backend/    API NestJS + schéma Prisma + migrations + seed
frontend/   Application web React
docker-compose.yml
```

## Démarrage rapide (sans Docker — recommandé pour le développement)

Prérequis : Node.js 22+, pnpm, PostgreSQL 16 accessible en local.

### 1. Base de données

Créez une base et un rôle PostgreSQL correspondant à `backend/.env` (ou
copiez `.env.example` et adaptez-le) :

```bash
createuser school --createdb --pwprompt   # mot de passe: school
createdb school_manager -O school
```

### 2. Backend

```bash
cd backend
cp .env.example .env   # adapter si besoin
pnpm install
pnpm exec prisma migrate deploy   # applique les migrations
pnpm db:seed                      # données de démonstration
pnpm start:dev                    # http://localhost:3000, docs: /docs
```

### 3. Frontend

```bash
cd frontend
pnpm install
pnpm dev   # http://localhost:5173 (proxy /api -> backend :3000)
```

### Notifications push (optionnel)

```bash
cd backend
pnpm exec web-push generate-vapid-keys
# copier les deux clés dans backend/.env : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
# (et VAPID_SUBJECT="mailto:contact@votre-ecole.fr")
```

Les notifications exigent HTTPS (ou `localhost`) et, sur iPhone, que
l'application ait été ajoutée à l'écran d'accueil.

## Démarrage avec Docker Compose

```bash
docker compose up --build
# Backend:  http://localhost:3000 (docs: /docs)
# Frontend: http://localhost:8080
```

Le conteneur backend applique automatiquement les migrations au démarrage
(`prisma migrate deploy`). Pour charger les données de démonstration :

```bash
docker compose exec backend pnpm db:seed
```

> Note : cette configuration Docker a été validée syntaxiquement
> (`docker compose config`) mais n'a pas pu être testée en exécution dans
> l'environnement de développement de cette session (démon Docker non
> disponible). Le flux applicatif complet a en revanche été testé de bout
> en bout en navigateur réel via le mode "sans Docker" ci-dessus.

## Architecture multi-tenant

Le système héberge plusieurs écoles sur une base de données et un schéma
partagés ("shared database, shared schema") : la colonne `schoolId`,
présente sur la quasi-totalité des tables, sert de discriminant et toutes
les requêtes applicatives sont scopées par cette valeur. Le rôle
`SUPER_ADMIN` opère au niveau plateforme et n'est rattaché à aucune école
(`schoolId` nul) ; il gère les écoles, les plans et les abonnements. Un
parent peut avoir des enfants inscrits dans plusieurs écoles différentes :
son compte n'est donc, lui non plus, pas rattaché à une école unique, et
l'accès à ses enfants n'est jamais filtré par `schoolId`.

## Comptes de démonstration

Après `pnpm db:seed`, tous les comptes partagent le mot de passe
`Password123!` :

| Rôle | Email |
|---|---|
| Super-administrateur (plateforme) | super.admin@platform.app |
| Administrateur | admin@ecole.fr |
| Enseignant | prof.math@ecole.fr, prof.francais@ecole.fr |
| Élève | eleve1@ecole.fr … eleve8@ecole.fr |
| Parent | parent1@ecole.fr, parent2@ecole.fr |

Le seed crée également trois écoles illustrant les statuts possibles :
une école active avec abonnement payé (Lycée Victor Hugo), une école
active en période d'essai sans paiement encore enregistré (Collège
Molière), et une école en attente d'approbation (École Les Flamboyants).
Le compte `parent1@ecole.fr` a des enfants dans deux écoles différentes,
pour illustrer le support des parents multi-écoles.

## Fonctionnalités livrées (Phase 1 — MVP)

- **Authentification** : JWT access + refresh tokens rotatifs, RBAC
  (SUPER_ADMIN / ADMIN / TEACHER / STUDENT / PARENT), changement de mot
  de passe
- **Administration** : profil école, années académiques, classes, matières
- **Élèves** : inscription, profils, historique de classe, transfert,
  liaison avec les parents/tuteurs
- **Enseignants** : profils, affectation classe + matière + année
- **Présences** : saisie individuelle ou par classe entière, historique,
  résumé par élève (accessible à l'élève et à ses parents)
- **Notes** : évaluations (examen/quiz/devoir/projet), saisie en masse,
  moyennes par matière et bulletin (normalisés sur 20)
- **Trimestres et coefficients** : trimestres par année académique (sans
  chevauchement), coefficient par matière et par évaluation ; la moyenne
  d'une matière pondère ses évaluations, la moyenne générale pondère les
  matières. Bulletin (écran et PDF) filtrable par trimestre ou sur
  l'année complète
- **Coefficients par classe** : un coefficient propre à une classe
  remplace celui de la matière pour les bulletins de cette classe
- **Bulletin enrichi** : notes de devoirs corrigés intégrées au bulletin
  (option par devoir, avec coefficient et trimestre), rang dans la classe
  (ex æquo gérés) et moyenne de classe, mention automatique
  (félicitations, encouragements, tableau d'honneur, avertissement) dont
  les seuils sont réglables par école (16 / 14 / 12 / moins de 8 par défaut),
  appréciations générale (administrateur) et par matière (enseignant de
  la matière) affichées à l'écran et dans le PDF
- **Calendrier d'examens** : sessions d'examen (rattachables à un
  trimestre) et créneaux par classe/matière/salle/surveillant avec
  détection des conflits (classe, salle, surveillant) ; consultation par
  l'élève et ses parents
- **Interface** : tableaux de bord par rôle, FR/EN, mode sombre.
  Utilisable sur téléphone : menu latéral en tiroir (bouton ☰), tableaux
  qui défilent dans leur carte sans faire déborder la page
- **Application installable (PWA)** : manifeste et icônes (installation sur
  l'écran d'accueil, bouton « Installer l'application » quand le navigateur
  le propose) et service worker qui garde la coque de l'application.
  **Consultation hors ligne** des données déjà ouvertes : bulletin (élève ou
  parent), emploi du temps et annonces ; une bannière signale l'absence de
  réseau et ces données sont vidées à la déconnexion. Chaque build change
  l'identifiant du service worker : les appareils se mettent à jour seuls et
  les anciens fichiers sont supprimés du cache. Le service worker n'est
  actif qu'en version construite (`pnpm build`), pas avec `pnpm dev`
- **Notifications push (Web Push)** : cloche dans l'en-tête pour les activer
  sur l'appareil ; une notification est envoyée à la réception d'un message
  (sans son contenu, pour ne rien afficher sur l'écran verrouillé) et à la
  publication d'une annonce (aux seules personnes qui peuvent la lire).
  L'appareil est désabonné à la déconnexion. Nécessite des clés VAPID (voir
  ci-dessous) ; sans elles, la cloche n'apparaît pas

### Plateforme SaaS (Phase 1.5)

- **Provisioning des écoles** : création manuelle par un super-admin
  (école immédiatement active) et inscription self-service publique
  (`/signup`, école en attente d'approbation)
- **Plans / licences** : CRUD des plans (quotas, tarifs, périodicité),
  exposition publique des plans actifs pour le formulaire d'inscription
- **Abonnements** : suivi du statut (essai/actif/suspendu/annulé) par
  école, approbation/suspension/réactivation par le super-admin
- **Paiements manuels** : enregistrement d'un paiement (espèces ou mobile
  money, pas d'intégration API en v1), historique par école, mise à jour
  automatique de l'échéance d'abonnement
- **Parents multi-écoles** : un même parent peut consulter les données de
  ses enfants scolarisés dans des écoles différentes

### Modules opérationnels

- **Administratif** : gestion des salles, emploi du temps par classe
  (créneaux jour/heure/matière/enseignant/salle) avec détection des
  chevauchements (même enseignant ou même salle)
- **Élèves (compléments)** : photo de profil (upload), carte d'élève
  générée en PDF, passage au statut diplômé/transféré
- **Enseignants / Staff** : présence du personnel enseignant, historique
  des contrats (temps plein/partiel/CDD, sans calcul de paie),
  évaluations
- **Académique** : programmes (syllabus) par matière/classe/année,
  plans de cours par enseignant, devoirs (note maximale, modifiables)
  avec soumission par l'élève (indicateur de retard) et correction par
  l'enseignant, note plafonnée à la note maximale
- **Communication** : messagerie directe entre utilisateurs (règles
  d'accès spécifiques au parent multi-écoles) avec annuaire de
  contacts, annonces ciblées par rôle et/ou classe (une annonce visant une
  classe n'est visible que par les élèves et parents de cette classe ; un
  parent voit celles de toutes les écoles de ses enfants), demandes de rendez-vous
  parent-enseignant à choisir parmi les enseignants de la classe de
  l'enfant (confirmation/annulation/clôture)
- **Finance (frais de scolarité)** : barèmes de frais, facturation
  individuelle ou par classe entière, paiements partiels ou complets
  (espèces/mobile money) avec statut de facture dérivé automatiquement
  (en attente/partiellement payée/payée/en retard/annulée) — **distinct**
  de la facturation SaaS plateforme (abonnement école → plateforme)
- **Rapports** : exports CSV (présences, finances, présences du
  personnel), export PDF du bulletin, résumé agrégé pour le tableau de
  bord administrateur (effectifs, taux de présence, factures impayées,
  dépenses du mois)

## Tests

```bash
cd backend
pnpm test        # tests unitaires (vitest) : bulletin, rang, mentions, conflits d'examens, intercepteur
pnpm test:e2e    # squelette e2e uniquement (2 tests de base), pas de parcours métier
pnpm build && pnpm lint

cd ../frontend
pnpm check:i18n  # fr.json et en.json ont les mêmes clés
pnpm lint
pnpm build       # vérification TypeScript + build
```

**Intégration continue** (`.github/workflows/ci.yml`) : à chaque pull request et
à chaque push sur `main`, GitHub Actions valide le schéma Prisma, lance lint,
build et tests unitaires du backend, puis la parité des traductions, le lint et
le build du frontend. Elle n'exécute pas les tests e2e, qui exigent une base de
données, ni les parcours navigateur (PWA, hors ligne) vérifiés à la main. Le
workflow n'a jamais tourné sur GitHub : ses commandes ont été essayées en local,
pas le workflow lui-même.

Le flux applicatif a été vérifié manuellement en navigateur réel
(Playwright) et par appels API, mais il n'existe pas encore de tests
d'intégration automatisés ni d'intégration continue (CI).

## État d'avancement

| Domaine | État |
|---|---|
| Administratif, élèves, enseignants/staff | Livré |
| Académique (notes, coefficients, bulletin, examens, devoirs, programmes) | Livré |
| Communication (messages, annonces, rendez-vous) | Livré : in-app et notifications push (pas d'e-mail ni de SMS) |
| Finance (frais de scolarité, dépenses) et rapports CSV/PDF | Livré |
| Plateforme SaaS (écoles, plans, abonnements, paiements manuels) | Livré, quotas et expiration des essais non appliqués |
| Application mobile (PWA) | Livrée : interface mobile, installation, hors ligne (bulletin, emploi du temps, annonces), notifications push ; jamais essayée sur un vrai téléphone |
| Bibliothèque | Non développée |
| Transport | Non développé |
| Docker Compose | Écrit, jamais exécuté |

## Roadmap — prochaines phases

Le prompt d'origine couvrait un ERP scolaire complet (12 modules, apps
web + mobile). Les Phases 1 et 1.5 livrent les fondations et la
gouvernance SaaS multi-écoles ; les modules opérationnels ci-dessus
complètent la gestion quotidienne d'une école. Prochaines étapes
suggérées :

- **Phase 2** : bibliothèque (catalogue, prêts/retours, retards,
  réservations, historique par élève)
- **PWA — reste à faire** : essai sur de vrais appareils (iPhone, Android),
  consultation hors ligne des autres écrans (présences, factures, examens),
  saisie hors ligne avec envoi différé, icônes et captures dédiées aux
  boutiques d'applications si une publication est envisagée
- **Phase 3** : transport (véhicules, chauffeurs, lignes et arrêts,
  affectation des élèves, frais rattachés à la facturation ; suivi GPS en
  dernier), analytics avancés (tableaux de bord BI), intégration paiement
  en ligne (Stripe)

Hors scope, noté pour plus tard (voir `docs/delegation/00-OVERVIEW.md` et
`docs/delegation/09-OVERVIEW-OPS.md`) :

- Application effective des quotas de plan (`maxStudents`/`maxTeachers`/
  `maxClasses`)
- Expiration automatique des essais (`trialEndsAt`)
- Routage par sous-domaine dédié à chaque école
- Durcissement de l'isolation multi-tenant via une Prisma Client
  Extension (au-delà du scoping applicatif actuel par `schoolId`)
- Paie réelle (calcul de charges sociales, bulletins de salaire) — les
  contrats enregistrent uniquement les termes (salaire, type, dates)
- Export Excel natif (`.xlsx`) — les rapports tabulaires sont en CSV
- Pièces jointes de fichiers réels (devoirs, messages) — texte/URL
  uniquement en v1, pas d'intégration S3/Cloudinary
- Notifications par e-mail et SMS (le push navigateur est en place)

## Sécurité

- Notifications push : l'adresse d'abonnement fournie par un utilisateur n'est
  acceptée que si elle appartient à un service de push connu (Google, Mozilla,
  Apple, Microsoft), sans quoi le serveur pourrait être amené à contacter une
  adresse interne ; l'abonnement est supprimé à la déconnexion
- Mots de passe hachés (bcrypt), jamais retournés par l'API : un
  intercepteur global retire `passwordHash`/`tokenHash` de toute réponse,
  même imbriquée dans une relation
- Refresh tokens hachés en base (SHA-256) et révocables
- Validation stricte des entrées (class-validator, `whitelist` +
  `forbidNonWhitelisted`)
- Isolation des données par école (toutes les requêtes sont scopées par
  `schoolId`)
- Journal d'audit basique (`AuditLog`) sur les connexions
- Rate-limiting sur l'inscription self-service publique (`/platform/schools/signup`)
  pour limiter les abus (`@nestjs/throttler`)
- Upload de photo de profil validé côté serveur (type MIME JPEG/PNG
  uniquement, taille maximale 2 Mo) avant écriture sur disque
- Messagerie directe avec contrôle d'accès cross-école : un ADMIN/TEACHER
  ne peut écrire qu'aux utilisateurs de sa propre école ; un PARENT peut
  écrire aux enseignants de n'importe laquelle des écoles de ses enfants,
  jamais à un utilisateur sans lien réel avec lui
