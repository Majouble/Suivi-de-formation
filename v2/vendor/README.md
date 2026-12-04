# Bibliothèques tierces (`vendor/`)

Aucune bibliothèque n'est chargée depuis un serveur extérieur (CDN) : chaque bibliothèque est copiée ici, à version figée. Reprise de PRISME (même provenance, mêmes empreintes). **Ne jamais modifier ces fichiers.**

| Bibliothèque | Version | Licence | Fichier | Utilisée par |
|---|---|---|---|---|
| [JSZip](https://stuk.github.io/jszip/) | 3.10.1 | MIT ou GPL-3.0 | `jszip/jszip.min.js` | lecture des classeurs .xlsx (`commun/tableur.js`), chargée à la demande |

Empreinte SHA-384 de `jszip/jszip.min.js` : `+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG` (`openssl dgst -sha384 -binary <fichier> | base64`).

Reste chargée depuis l'extérieur : **`grist-plugin-api.js`** (API des widgets Grist), depuis `docs.getgrist.com`, comme dans la v1.
