# Argentique

## Français

Argentique est une page web qui t'apprend la photo argentique en 3D, sans rien installer. Tu tournes autour d'un reflex 35 mm dessiné en 3D, tu règles la bague de mise au point, le diaphragme et la vitesse, tu choisis une pellicule, et tu vois ce que ça change sur une photo de jardin. Un visage scanné te sert de modèle pour comprendre les schémas d'éclairage de studio.

Tout tourne dans ton navigateur. Aucune donnée n'est collectée, aucun cookie, aucun appel à un service tiers.

**Démo en ligne : https://aion88.github.io/argentique/ (bientôt)**

### Lancer en local

Il te faut Python 3 et un navigateur récent (Chrome, Firefox, Safari).

```
git clone https://github.com/aion88/argentique.git
cd argentique
python3 -m http.server 8000
```

Ouvre ensuite http://localhost:8000 dans ton navigateur. Il faut passer par ce petit serveur : ouvrir `index.html` d'un double-clic bloque le chargement des modèles 3D.

### Crédits

- Visage : « Infinite, 3D Head Scan » par **Lee Perry-Smith**, sous licence [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/), d'après un travail sur www.triplegangers.com. Des permissions au-delà de cette licence peuvent être disponibles auprès de http://www.ir-ltd.net/. Modifié : peau mate, carte de normales retirée, mannequin ajouté.
- Jardin, plantes, banc, balle, textures et ciel : [Poly Haven](https://polyhaven.com), CC0.
- Moteur 3D : [three.js](https://threejs.org) r147, licence MIT.
- Kodak, Portra, Ektar, Tri-X et CineStill sont des marques de leurs propriétaires, citées pour décrire des pellicules. Ce projet n'est pas affilié à ces marques (non affilié).
- Éditeur : Cynthia Ortu, projet personnel non commercial. Contact : par les issues du dépôt github.com/aion88/argentique.

Détail complet : [assets/CREDITS.md](assets/CREDITS.md).

### Licence

Le code est sous licence MIT (voir [LICENSE](LICENSE)). Les assets 3D gardent leurs propres licences, indiquées ci-dessus.

---

## English

Argentique is a web page that teaches you film photography in 3D, with nothing to install. You orbit a 35 mm SLR drawn in 3D, set focus, aperture and shutter speed, pick a film stock, and see what changes on a garden photo. A scanned face serves as your model to understand studio lighting setups.

Everything runs in your browser. No data is collected, no cookies, no third-party calls.

**Live demo: https://aion88.github.io/argentique/ (coming soon)**

### Run it locally

You need Python 3 and a recent browser (Chrome, Firefox, Safari).

```
git clone https://github.com/aion88/argentique.git
cd argentique
python3 -m http.server 8000
```

Then open http://localhost:8000 in your browser. The small server is required: opening `index.html` with a double-click blocks the loading of the 3D models.

### Credits

- Face: "Infinite, 3D Head Scan" by **Lee Perry-Smith**, licensed under a [Creative Commons Attribution 3.0 Unported License](https://creativecommons.org/licenses/by/3.0/). Based on a work at www.triplegangers.com. Permissions beyond the scope of this license may be available at http://www.ir-ltd.net/. Modified: matte skin, normal map removed, mannequin added.
- Garden, plants, bench, ball, textures and sky: [Poly Haven](https://polyhaven.com), CC0.
- 3D engine: [three.js](https://threejs.org) r147, MIT license.
- Kodak, Portra, Ektar, Tri-X and CineStill are trademarks of their owners, mentioned only to describe film stocks. This project is not affiliated with any of them.
- Publisher: Cynthia Ortu, personal non-commercial project. Contact: through the issues of the github.com/aion88/argentique repository.

Full details: [assets/CREDITS.md](assets/CREDITS.md).

### License

The code is released under the MIT license (see [LICENSE](LICENSE)). The 3D assets keep their own licenses, listed above.
