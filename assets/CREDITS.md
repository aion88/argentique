# Crédits des assets

Les assets 3D du jardin et l'image d'environnement viennent de [Poly Haven](https://polyhaven.com), sous licence **CC0** (domaine public, aucune attribution obligatoire ; on la donne quand même). Seule exception : le visage du sujet, sous **CC BY 3.0** (attribution obligatoire, ci-dessous).
Téléchargés le 2026-11-25 par l'API publique (`https://api.polyhaven.com/files/<id>`), puis recompressés (JPEG, textures des modèles ramenées à 512 px).

| Asset | Type | Auteur(s) | Licence | Source |
|---|---|---|---|---|
| Symmetrical Garden 02 | HDRI (1k, soleil écrêté) + recadrage du 4k en fond (`backdrop.jpg`) | Dimitrios Savva (photo), Jarod Guest (traitement) | CC0 | https://polyhaven.com/a/symmetrical_garden_02 |
| Dirty Football | modèle (la balle lancée) | Rohit Seervi | CC0 | https://polyhaven.com/a/dirty_football |
| Painted Wooden Bench | modèle | Kirill Sannikov | CC0 | https://polyhaven.com/a/painted_wooden_bench |
| Potted Plant 02 | modèle | Rico Cilliers | CC0 | https://polyhaven.com/a/potted_plant_02 |
| Fern 02 | modèle | Rob Tuytel (scan), Rico Cilliers (modélisation) | CC0 | https://polyhaven.com/a/fern_02 |
| Bicolour Gravel | texture (sol) | Dimitrios Savva | CC0 | https://polyhaven.com/a/bicolour_gravel |
| Old Stone Wall | texture (mur) | Charlotte Baglioni | CC0 | https://polyhaven.com/a/old_stone_wall |

Bibliothèque : [three.js](https://threejs.org) r147 (`three@0.147.0`, licence MIT), servie en local depuis `assets/vendor/` (licence dans `vendor/THREE-LICENSE.md`) depuis le 2026-11-26, plus aucun appel au CDN (dont `examples/js/lights/RectAreaLightUniformsLib.js` pour le réflecteur, v2).

v2 (2026-11-25) : aucun nouvel asset. Le lampadaire du soir et le réflecteur sont dessinés en code (primitives three.js).

L'appareil photo est dessiné en code (primitives three.js) : aucun modèle, aucune marque.

## Le sujet : un visage scanné (v3, 2026-11-26)

Le buste en marbre est remplacé par un vrai visage, pour que les schémas d'éclairage se lisent comme sur une personne.

- **Infinite, 3D Head Scan** by **Lee Perry-Smith** is licensed under a [Creative Commons Attribution 3.0 Unported License](https://creativecommons.org/licenses/by/3.0/). Based on a work at www.triplegangers.com. Permissions beyond the scope of this license may be available at http://www.ir-ltd.net/
- Fichiers repris tels quels de la version r147 des exemples three.js : `LeePerrySmith.glb` et `Map-COL.jpg` (https://github.com/mrdoob/three.js/tree/r147/examples/models/gltf/LeePerrySmith), téléchargés le 2026-11-26. Licence d'origine recopiée dans `models/lee_perry_smith/LICENCE.md`.
- Modifications : la carte de normales n'est pas utilisée ; la peau est un matériau mat (rugosité 0,52) ; le cou et les épaules sont un mannequin de tissu dessiné en code, posé sur un pied.
- Retirés du dépôt : `marble_bust_01` et les textures `large_sandstone_blocks_01` (le socle a disparu avec le buste).
- Le studio (fond papier gris, sources) est dessiné en code : aucun nouvel asset.

## Fichiers dérivés

- `env_1k.hdr` : le HDRI 1k avec le disque solaire écrêté (le soleil est rendu par une lumière directionnelle à part, pour des ombres nettes).
- `backdrop.jpg` + `backdrop.json` : un recadrage du HDRI 4k (u de −0,05 à 0,13, élévation de −6° à +24°), encodé `v = (L / 16)^(1/4)`, décodé dans le shader du fond.
