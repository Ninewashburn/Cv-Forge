# CVForge

**Adapter son CV à une offre sans jamais rien inventer.**

CVForge est un outil de candidature **local-first** : il analyse une offre d'emploi, mesure ce
que ton CV couvre déjà, t'aide à l'adapter — à la main ou avec l'IA de *ton* choix — et met
chaque changement en évidence dans un « Avant / Après » où rien ne part à l'export sans ta
validation. L'idée en une phrase : **tout ce qui est sur ton CV, tu peux le prouver en
entretien.**

## Trois questions avant tout

- **Mes données partent-elles quelque part ?** — **Jamais.** Pas de cloud, pas de compte, pas
  de télémétrie, pas de tracker. Tout tourne et reste sur ta machine.
- **Faut-il une connexion internet ?** — **Non**, sauf si *toi* tu choisis d'utiliser une IA
  (ton chat habituel par copier-coller, ou ta propre clé API).
- **Faut-il installer quelque chose ?** — Python (et Node pour construire l'interface), voir
  Démarrage. Pour essayer sans rien installer :
  [`prototypes/cvforge-lite/index.html`](prototypes/cvforge-lite/index.html), un simple fichier
  HTML à ouvrir dans le navigateur.

## Ce que fait la V1

Un parcours guidé en cinq étapes :

1. **Sources** — colle (ou importe en PDF/TXT, extraction 100 % locale) l'offre, ton CV, et en
   option ton profil LinkedIn — jamais exporté, il sert seulement à révéler ce que ton CV oublie.
2. **Analyse** — matching par mots-clés, **sans IA** : ce que ton CV couvre, ce que LinkedIn
   révèle, ce qui manque vraiment. Double score CV / potentiel.
3. **Adaptation** — trois niveaux, tous optionnels au-delà du premier :
   - **Manuelle** : aperçu du CV mis en page, score et relecture (clichés, chiffres sans source,
     niveaux en %) recalculés à chaque pause de frappe, sans IA.
   - **Copilote** (recommandé) : CVForge prépare un prompt verrouillé anti-hallucination, tu le
     colles dans *ton* ChatGPT ou Claude, tu rapportes la réponse. Zéro clé, zéro coût.
   - **Clé API** (avancé) : appel direct à Anthropic avec ta clé — consentement explicite qui
     affiche exactement ce qui part. La clé est stockée localement côté application, jamais
     exposée au navigateur, jamais incluse dans les backups.
4. **Avant / Après** — chaque passage ajouté doit être confirmé « vrai et prouvable » ; tant que
   tout n'est pas validé, l'export reste verrouillé. Chaque ajout peut être relié à une preuve,
   écrite sur place ou choisie dans la banque.
5. **Export & suivi** — bilan des ajouts prouvés et non prouvés, PDF mis en page prêt à envoyer + micro-suivi de candidature (envoyée ? réponse ?
   entretien ?) en trois clics.

Pendant l'adaptation, un panneau **Outils et assistance** : correspondance, aide de *ton* IA,
relecture, lecture du PDF comme par un logiciel de tri, preuves. Une fois le CV envoyé, chaque
candidature a son **dossier** : relance à mettre dans l'agenda, message, pitch chronométré, grille
de préparation d'entretien et questions à prévoir.

À côté du parcours : un **profil maître** et une **banque de preuves** (faits reliés à leurs
preuves — note, lien, document avec pièce jointe) — la matière première dont l'IA n'a pas le
droit de sortir.

**Principe non négociable :** l'IA reformule, réorganise et priorise du contenu existant — elle
n'invente jamais un fait, un chiffre ou une compétence. Chaque appel embarque ces règles dans le
prompt, et aucune proposition n'est appliquée sans passer par l'Avant / Après.

## Démarrage

### Pour utiliser CVForge (aucune installation)

Sur Windows : télécharge `CVForge.exe`, double-clique dessus. C'est tout - pas de compte, pas de
configuration, pas de logiciel à installer à côté. Une fenêtre s'ouvre avec l'application ; la
fermer arrête CVForge. Si la fenêtre native n'est pas disponible, CVForge s'ouvre dans ton
navigateur habituel, avec une petite boîte de dialogue pour l'arrêter.

Par défaut, l'exe range les données dans `~/.cvforge/`. Pour un **mode clé USB** (données à côté
de l'exe, dans `./data/`), pose un fichier vide nommé `cvforge.portable` à côté du binaire.

Pour essayer sans rien télécharger :
[`prototypes/cvforge-lite/index.html`](prototypes/cvforge-lite/index.html), un simple fichier
HTML à ouvrir dans le navigateur (version allégée, sans import PDF ni banque de preuves).

### Pour construire l'exe soi-même (Windows)

```bash
cd backend
python build_portable.py     # construit l'interface au besoin, puis gèle avec PyInstaller
# -> backend/dist/CVForge.exe
```

### Édition navigateur (site statique, aucun serveur)

En ligne : <https://renaudmeynadier.com/projects/cvforge-lite/>

La même application, backend Python compris, tourne entièrement dans l'onglet grâce à
[Pyodide](https://pyodide.org) (Python en WebAssembly). Les données restent dans le navigateur
(IndexedDB) ; la sauvegarde ZIP passe d'un appareil à l'autre, et vers la version locale. Après la
première visite, elle s'installe et fonctionne hors ligne.

```bash
cd frontend && npm install
cd ../backend
python build_web.py          # -> frontend/dist/cvforge-web/browser/ (environ 25 Mo)
npx http-server ../frontend/dist/cvforge-web/browser -o
```

Le dossier obtenu se dépose tel quel sur GitHub Pages, Vercel ou tout hébergement statique, en
HTTPS (obligatoire hors `localhost`). Différences avec l'exe : pas de clé API (elle serait stockée
dans le navigateur, le mode copilote suffit), un seul onglet à la fois.

Le trajet d'une requête : Angular (`HttpClient`) > `browser-engine.interceptor.ts` >
`engine.worker.ts` (Pyodide, dans un worker) > `web_bridge.py` > les mêmes routes FastAPI > SQLite,
recopiée dans IndexedDB avant de répondre.

### Pour développer

Pré-requis : **Python 3.12+** et **Node.js 20+** (sans Node, l'application démarre en mode API
seule sur `/docs`).

**En un double-clic** - `start.bat` (Windows) ou `./start.sh` (macOS/Linux) : la première
exécution crée l'environnement Python, construit l'interface si `frontend/node_modules` est
présent, puis ouvre <http://localhost:8000>.

**En mode développement** :

```bash
# Terminal 1 - API sur :8000
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows : .venv\Scripts\activate
pip install -e ".[dev]"
uvicorn app.main:app --port 8000

# Terminal 2 - interface sur :4200 (proxy vers :8000)
cd frontend
npm install && npm start
```

## Où sont mes données ?

Dans `~/.cvforge/` (une base SQLite + les pièces jointes de preuves), sous ton contrôle total :

- **Exporter** : bouton « Enregistrer une sauvegarde » sur l'accueil — base + fichiers, complet.
- **Restaurer** : le même ZIP, sur n'importe quelle machine.
- Ta clé API n'est **jamais** incluse dans ces archives, ni écrasée par une restauration.

## Architecture

Monorepo : [`backend/`](backend/) (FastAPI, SQLAlchemy, SQLite, migrations Alembic) et
[`frontend/`](frontend/) (Angular 21 — standalone, signals, zoneless). En usage réel, un seul
process : FastAPI sert le build Angular sur `localhost:8000`. Le schéma de données est
sync-ready dès la V1 (UUID, timestamps UTC, soft delete) pour préparer la suite sans migration
douloureuse.

## Qualité

```bash
# backend (venv activé)
pytest                    # 127 tests
ruff check app tests

# frontend
npm test                  # 76 tests Vitest : Avant/Après (diff), surlignage, filets d'erreur, parcours
npm run lint
npm run lint:tells        # garde anti-tells IA (frontend, prototypes, backend)
npx prettier --check src
```

Un **hook pre-commit** rejoue `lint:tells` et bloque le commit si un tell IA passe. Active-le
une fois par clone : `node frontend/scripts/setup-hooks.mjs` (pose `core.hooksPath` sur
`.githooks/`).

## Statut & feuille de route

**V1 fonctionnelle** : le parcours complet (offre → analyse → adaptation → Avant/Après → PDF →
suivi) marche de bout en bout, avec 127 tests backend et 76 tests frontend. Elle n'a pas encore été éprouvée par de
vrais testeurs — les retours sont bienvenus via les issues.

Feuille de route détaillée : [`docs/roadmap/ROADMAP.md`](docs/roadmap/ROADMAP.md) — V1.5 : exe
portable (clé USB), linter de CV ; V2 : suivi de candidatures enrichi ; V3 : IA 100 % locale
(Ollama).

## Licence

[MIT](LICENSE).
