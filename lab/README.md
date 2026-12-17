# Labo de backtest (écran `LAB` du terminal)

Le terminal demande un test, **GitHub Actions** l'exécute gratuitement avec le moteur Python de la recherche, et le
résultat revient dans le terminal. Aucun serveur à payer.

```
Écran LAB ──(1) demande──▶ Vercel (/api/terminal/lab) ──(2) lance──▶ GitHub Actions (lab.yml)
                                                                         │ lab/run.py + données (release lab-data)
Écran LAB ◀──(4) affiche── base (cache) ◀──(3) résultat── /api/lab/jobs/<id> (protégé par CRON_SECRET)
```

## Contenu

| Fichier | Rôle |
|---|---|
| `engine/research_v12.py`, `engine/data_v12.py` | Copie **inchangée** du moteur de `backtest-smc` (recherche v12) |
| `run.py` | Point d'entrée : lit une demande JSON, renvoie les résultats JSON |
| `requirements.txt` | Versions figées (celles de `backtest-smc/.venv`) ; le workflow utilise Python 3.12 (3.9 n'existe plus sur les machines GitHub), mêmes résultats vérifiés |
| `lab-workflow.yml` | Le workflow lancé par le terminal : à placer dans `.github/workflows/lab.yml` (étape 0 ci-dessous) |
| `../lib/terminal/lab/` | Catalogue des stratégies, file des tests, historique de recherche (`research.json`) |

Vérifié le 17/12/2026 : `run.py` redonne exactement les chiffres de `results/v12/variantes_is.csv`
(ex. « MR RSI2 | fx | rsi<5 long stop2 » : Sharpe −0,016, moitiés +0,375 / −0,324, 690 trades).
Seul écart connu : XLE a été retéléchargé le 15/12/2026, d'où 0,590 au lieu de 0,589 sur « MR IBS | sectors ».

## Mise en route (une seule fois)

0. **Workflow** : `mv lab/lab-workflow.yml .github/workflows/lab.yml` (fichier préparé ici, à placer toi-même).

1. **Données** : créer une release GitHub nommée `lab-data` dans ce dépôt et y joindre `lab-data-v12.tar.gz`
   (62 Mo de fichiers journaliers, préparé à la racine du dossier, ignoré par Git).
   Sur github.com : dépôt → *Releases* → *Draft a new release* → tag `lab-data` → déposer le fichier → *Publish*.
   Ou en ligne de commande : `gh release create lab-data lab-data-v12.tar.gz --title "Données du labo" --notes "Journalier v12"`.
2. **Jeton GitHub** : créer un jeton *fine-grained* (github.com → Settings → Developer settings → Personal access tokens →
   Fine-grained), limité à **ce seul dépôt**, permission **Actions : Read and write** (rien d'autre), expiration au choix.
3. **Vercel** : ajouter la variable `LAB_GITHUB_TOKEN` (le jeton ci-dessus), puis redéployer.
   Facultatif : `LAB_GITHUB_REPO` (par défaut `rezagth/trade-toolbox`) et `LAB_GITHUB_REF` (par défaut `main`).
4. Les secrets GitHub `APP_URL` et `CRON_SECRET` existent déjà (workflow `terminal-cron`) : rien à ajouter.

## Garde-fous (méthode de la recherche)

- **Chaque réglage testé s'ajoute au total des essais** (678 au départ : v12 551 + v13 92 + v14 35). Le Sharpe
  « dégonflé » est calculé avec ce total : plus on essaie, plus le seuil du hasard monte.
- **Période de conception jusqu'au 31/12/2017**, moitiés avant et après 2008, comme la recherche.
- **2018-2026 s'ouvre une seule fois par réglage figé** (verrou en base) ; ces années ont déjà été regardées par les
  recherches v12 à v15, donc leur résultat est exploratoire.
- **Promotion = test sans argent seulement** : une règle promue apparaît à part dans `BOT`, n'est jamais ajoutée aux
  signaux, aux positions ni à l'exécution. L'ajouter au robot reste une décision manuelle, dans le code.

## Essai en local

```bash
cd lab && tar -xzf ../lab-data-v12.tar.gz      # crée lab/data/v12
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
echo '{"strategy":"rsi2","universe":"robot","grid":[{"th":5,"sides":"long","k":2}]}' > /tmp/job.json
.venv/bin/python run.py /tmp/job.json /tmp/result.json
```
