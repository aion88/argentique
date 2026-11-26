/* Argentique, v2 : les textes des chapitres, séparés du lecteur.
   Une phrase par geste. Tutoiement. Les prompts restent en anglais : c'est la langue des générateurs. */
window.CONTENU = {
  titre: 'Argentique',
  chapitres: [
    {
      id: 'pieces', court: 'Pièces', titre: 'Les pièces de l\'appareil',
      intro: 'Chaque pièce a un rôle. Les connaître, c\'est savoir où poser les doigts.',
      depart: { ai: 6, si: 6, fi: 7, preset: 'soleil', angle: 'cote', ball: false },
      options: [], guide: null,
      gestes: [
        'Survole l\'appareil : chaque pièce dit son nom.',
        'On te nomme une pièce : touche-la sur l\'appareil.',
        'Cinq bonnes réponses et tu passes à la suite.'
      ],
      viseur: 'Fais tourner l\'appareil pour voir le dessus et le dos.',
      cestBon: 'C\'est bon si tu retrouves 5 pièces nommées au hasard.',
      bravo: 'Tu connais ton appareil.'
    },
    {
      id: 'charger', court: 'Charger', titre: 'Charger une pellicule',
      intro: 'Une pellicule se charge à l\'abri du soleil direct. Une fois le dos fermé, il ne se rouvre qu\'à la fin du rouleau.',
      depart: { ai: 6, si: 6, fi: 7, preset: 'soleil', angle: 'cote', ball: false },
      options: [], guide: null, charge: true,
      gestes: [
        'Fais chaque geste sur l\'appareil : la vue se place toute seule.',
        'Touche la pièce en bleu, ou fais glisser l\'amorce.',
        'Lis « C\'est bon si » avant de passer au geste suivant.'
      ],
      viseur: 'Le compteur part de S : les premières vues ont pris la lumière pendant le chargement, on les passe à vide.',
      cestBon: 'C\'est bon si le compteur est sur 1 et que la manivelle de rembobinage tourne quand tu armes.',
      bravo: 'Pellicule chargée, puis rembobinée. Tu sais faire un rouleau entier.',
      etapes: [
        { id: 'ouvrir', geste: 'Tire la manivelle de rembobinage vers le haut : le dos s\'ouvre.', bon: 'le dos pivote sur sa charnière, côté bobine.', touche: 'rewind', vue: 'charge' },
        { id: 'cartouche', geste: 'Pose la cartouche dans sa chambre, à gauche, l\'amorce tournée vers la droite.', bon: 'la cartouche est à plat au fond de sa chambre, sans forcer.', touche: 'cartridge', vue: 'charge' },
        { id: 'repousser', geste: 'Repousse la manivelle vers le bas : sa fourche entre dans la cartouche.', bon: 'la manivelle est revenue à fleur du capot. Si elle résiste, tourne-la un peu.', touche: 'rewind', vue: 'charge' },
        { id: 'amorce', geste: 'Fais glisser l\'amorce jusqu\'à la bobine réceptrice, à droite.', bon: 'la pellicule est à plat sur les rails, sans pli.', touche: 'film', vue: 'charge' },
        { id: 'fente', geste: 'Glisse le bout de l\'amorce dans une fente de la bobine.', bon: 'le bout de l\'amorce est pris dans la fente.', touche: 'spool', vue: 'pignon' },
        { id: 'armer', geste: 'Arme une fois, dos ouvert.', bon: 'les dents du pignon sont dans les perforations, en haut et en bas.', touche: 'advance', vue: 'pignon' },
        { id: 'fermer', geste: 'Ferme le dos jusqu\'au clic.', bon: 'le dos est clipsé : la lumière ne passe plus.', touche: 'back', vue: 'charge' },
        { id: 'vide', geste: 'Déclenche, puis arme. Deux fois, à vide.', bon: 'le compteur passe de S à 1.', touche: 'shutter', vue: 'compteur' },
        { id: 'verifier', geste: 'Pendant ces coups de levier, la manivelle de rembobinage a tourné : touche-la.', bon: 'elle tourne à chaque coup de levier : la pellicule avance vraiment.', touche: 'rewind', vue: 'dessusDos' },
        { id: 'erreur', geste: 'L\'erreur classique : rouvrir le dos en cours de rouleau. Tire la manivelle pour voir.', bon: 'tu as vu le négatif : tout ce qui était sorti de la cartouche est voilé.', touche: 'rewind', vue: 'charge' },
        { id: 'debrayer', geste: 'Autre rouleau, vue 36 : le levier bloque. Appuie sur le bouton de débrayage, sous l\'appareil.', bon: 'le bouton reste enfoncé : le pignon tourne libre.', touche: 'rewindRelease', vue: 'dessous' },
        { id: 'rembobiner', geste: 'Tourne la manivelle dans le sens de la flèche, jusqu\'à sentir l\'amorce lâcher.', bon: 'la tension tombe d\'un coup : l\'amorce a quitté la bobine, la pellicule est rentrée.', touche: 'rewind', vue: 'charge' },
        { id: 'sortir', geste: 'Maintenant seulement, tire la manivelle : le dos s\'ouvre, sors la cartouche.', bon: 'la cartouche sort sans amorce qui dépasse. Elle part au labo.', touche: 'rewind', vue: 'charge' }
      ]
    },
    {
      id: 'ouverture', court: 'Ouverture', titre: 'L\'ouverture',
      intro: 'L\'ouverture, c\'est la taille du trou dans l\'objectif.',
      depart: { ai: 6, si: 4, fi: 7, preset: 'ombre', angle: 'cote', ball: false },
      options: [], guide: 'aperture',
      gestes: [
        'Déclenche à f/16 : tout est net, de son visage aux arbres.',
        'Tourne la bague d\'ouverture jusqu\'à f/2.',
        'Tourne la molette sur 1000 : le grand trou laisse entrer beaucoup de lumière.',
        'Déclenche, puis compare les deux photos.'
      ],
      viseur: 'Le viseur montre l\'objectif grand ouvert. Le vrai flou se voit sur la photo, ou en gardant « Aperçu » appuyé.',
      cestBon: 'C\'est bon si le fond est flou derrière lui (au moins 8 px) et son visage net.',
      bravo: 'Bravo. Petit chiffre, grand trou, fond flou.'
    },
    {
      id: 'vitesse', court: 'Vitesse', titre: 'La vitesse',
      intro: 'La vitesse, c\'est le temps pendant lequel la lumière touche la pellicule.',
      depart: { ai: 6, si: 6, fi: 7, preset: 'soleil', angle: 'cote', ball: true },
      options: [], guide: 'speed',
      gestes: [
        'Une balle traverse le jardin. Déclenche à 1/60 : elle file.',
        'Tourne la molette des vitesses jusqu\'à 1000.',
        'Déclenche : l\'appareil attend que la balle passe devant lui.'
      ],
      viseur: 'Plus la vitesse est rapide, moins la balle avance pendant la photo.',
      cestBon: 'C\'est bon si la balle avance de moins de 4 px pendant la pose.',
      bravo: 'Figée. À 1/1000, la balle n\'avance que de 6 mm pendant la photo.'
    },
    {
      id: 'posemetre', court: 'Posemètre', titre: 'Le posemètre',
      intro: 'Le posemètre mesure la lumière et te répond avec l\'aiguille du viseur.',
      depart: { ai: 6, si: 9, fi: 7, preset: 'ombre', angle: 'cote', ball: false },
      options: [], guide: 'aperture',
      gestes: [
        'Il est à l\'ombre d\'un arbre : l\'aiguille tombe vers le moins.',
        'Ouvre l\'objectif, ou ralentis la vitesse, un cran à la fois.',
        'Quand l\'aiguille est au centre, déclenche.'
      ],
      viseur: 'La pellicule garde son ISO jusqu\'à la fin du rouleau : pour la lumière, tu n\'as que l\'ouverture et la vitesse.',
      cestBon: 'C\'est bon si ta photo est à moins d\'un demi-cran de la juste exposition.',
      bravo: 'Juste. L\'aiguille au centre, la photo bien exposée.'
    },
    {
      id: 'lumiere', court: 'Lumière', titre: 'Lumière directe, lumière douce',
      intro: 'Le soleil direct dessine des ombres dures. L\'ombre et les réflecteurs les adoucissent.',
      depart: { ai: 4, si: 7, fi: 7, preset: 'soleil', angle: 'cote', reflector: false, ball: false },
      options: ['preset2', 'reflector'], guide: null,
      gestes: [
        'Déclenche au soleil : regarde la joue côté ombre, presque noire.',
        'Passe à l\'ombre, règle l\'aiguille, déclenche : l\'ombre devient douce.',
        'Reviens au soleil et pose le réflecteur blanc côté ombre.',
        'Déclenche : le réflecteur renvoie le soleil dans l\'ombre.'
      ],
      viseur: 'L\'écart entre le côté éclairé et le côté sombre du visage se mesure en IL, comme l\'exposition.',
      cestBon: 'C\'est bon si l\'écart lumière-ombre sur son visage tombe sous 2,5 IL, en gardant le soleil.',
      bravo: 'Ombres débouchées, soleil gardé : c\'est le geste des portraitistes en extérieur.'
    },
    {
      id: 'angle-lumiere', court: 'Angle de lumière', titre: 'D\'où vient la lumière',
      intro: 'La même lumière raconte autre chose selon qu\'elle arrive de face, de côté ou de derrière.',
      depart: { ai: 3, si: 8, fi: 7, preset: 'soleil', angle: 'face', reflector: false, ball: false },
      options: ['angle'], guide: null,
      gestes: [
        'De face : le visage est plat, sans relief.',
        'De côté : la moitié du visage dans l\'ombre, le relief apparaît.',
        'En contre-jour : le soleil derrière lui, un liseré de lumière sur le contour.',
        'Déclenche un contre-jour en ouvrant pour le visage, pas pour le ciel.'
      ],
      viseur: 'En contre-jour, le posemètre est trompé par le ciel : ouvre d\'un ou deux crans de plus que l\'aiguille.',
      cestBon: 'C\'est bon si, en contre-jour, le liseré brille au moins 1 IL au-dessus du visage, et le visage n\'est pas bouché (plus de −2 IL).',
      bravo: 'Contre-jour réussi : un contour de lumière et un visage lisible.'
    },
    {
      id: 'studio', court: 'Studio', titre: 'Éclairer un portrait',
      intro: 'Au studio, c\'est toi qui poses les lumières. Chaque schéma a un nom, et une ombre qui le signe.',
      depart: { ai: 4, si: 7, fi: 7, preset: 'studio', focal: 85, dist: 1.25, camH: 'oeil', ball: false },
      options: ['focal'], guide: null, autoFocus: true, studio: true,
      gestes: [
        'Choisis un schéma : les lumières se posent sur le plan.',
        'Glisse une source sur le plan, monte-la ou baisse-la : regarde l\'ombre du nez.',
        'Exercice 1 : refais le schéma demandé, sans les boutons.',
        'Exercice 2 : une photo sort, reconnais son schéma.'
      ],
      viseur: 'L\'ombre du nez signe le schéma : sous le nez en papillon, une petite boucle en loop, un triangle sur la joue en Rembrandt, la moitié du visage en split.',
      cestBon: 'C\'est bon si tu refais le schéma demandé, puis reconnais 3 schémas sur photo.',
      bravo: 'Tu lis une lumière de studio, et tu sais la poser.'
    },
    {
      id: 'angle-camera', court: 'Angle de caméra', titre: 'D\'où tu regardes',
      intro: 'Monter ou descendre l\'appareil change la place du sujet dans le monde.',
      depart: { ai: 4, si: 8, fi: 7, preset: 'soleil', angle: 'cote', camH: 'oeil', dist: 3, ball: false },
      options: ['camH', 'dist'], guide: null, autoFocus: true,
      gestes: [
        'À hauteur d\'œil : le regard est neutre, d\'égal à égal.',
        'En plongée, l\'appareil au-dessus : le sujet rapetisse, le sol remplit le fond.',
        'En contre-plongée, l\'appareil au ras du sol : le sujet domine, le ciel apparaît.',
        'Approche-toi ou recule : la mise au point suit son visage.'
      ],
      viseur: 'La plongée écrase, la contre-plongée grandit. Le choix est un point de vue, au sens propre.',
      cestBon: 'C\'est bon si, en contre-plongée, le ciel et les arbres lointains prennent au moins 40 % du cadre.',
      bravo: 'Contre-plongée : il domine le jardin.'
    },
    {
      id: 'objectifs', court: 'Objectifs', titre: 'Les objectifs',
      intro: 'Changer de focale, c\'est changer la taille du fond, pas seulement le zoom.',
      depart: { ai: 1, si: 9, fi: 7, preset: 'ombre', angle: 'cote', focal: 24, dist: 1.5, camH: 'oeil', ball: false },
      options: ['focal'], guide: null, autoFocus: true,
      gestes: [
        'Au 24 mm, tu es à 1,5 m de lui : déclenche.',
        'Passe au 135 mm : tu recules à 8 m pour le garder à la même taille.',
        'Déclenche, puis compare : le mur grossit, le fond se resserre et se floute.'
      ],
      viseur: 'À taille de sujet égale, la longue focale compresse le fond. C\'est pour ça qu\'on fait les portraits au 85 ou au 135.',
      cestBon: 'C\'est bon si tu as une photo au 24 et une au 135, avec lui à la même taille (moins de 15 % d\'écart).',
      bravo: 'Même personne, deux mondes : le 24 raconte le lieu, le 135 isole le sujet.'
    },
    {
      id: 'pellicules', court: 'Pellicules', titre: 'Pellicules et émulsions',
      intro: 'La pellicule décide des couleurs, du contraste, du grain. Et de la lumière pour laquelle elle est faite.',
      depart: { ai: 3, si: 8, fi: 7, preset: 'soleil', angle: 'cote', film: 'portra', focal: 50, dist: 3, camH: 'oeil', ball: false },
      options: ['film', 'preset3'], guide: null,
      gestes: [
        'Déclenche au soleil : la même vue sort sur les quatre pellicules.',
        'Passe au soir : seul le lampadaire l\'éclaire.',
        'Une pellicule lumière du jour rend la lampe orange. Choisis celle faite pour les lampes.',
        'Règle l\'aiguille, déclenche.'
      ],
      viseur: 'Une pellicule couleur est équilibrée pour une lumière : le jour (5500 K) ou la lampe (3200 K).',
      cestBon: 'C\'est bon si, le soir, la lumière de la lampe sur son visage sort presque blanche (rouge sur bleu sous 1,15).',
      bravo: 'La bonne émulsion pour la bonne lumière. Et le halo rouge autour de la lampe, c\'est sa signature.'
    },
    {
      id: 'cinema', court: 'Cinéma', titre: 'Le cinéma : 24 images par seconde',
      intro: 'Au cinéma, la pellicule défile à 24 images par seconde, et l\'obturateur tourne.',
      depart: { ai: 5, si: 8, ci: 3, fi: 7, preset: 'ombre', angle: 'cote', focal: 50, dist: 3, camH: 'oeil', ball: true },
      options: [], guide: null, cine: true,
      gestes: [
        'Tourne à 1/500 : chaque image est nette, le mouvement saccade.',
        'Règle l\'obturateur sur 1/48 : la règle des 180°.',
        'Tourne : chaque image a un léger flou de mouvement, et le geste devient fluide.'
      ],
      viseur: '180° : l\'obturateur est ouvert la moitié du temps de chaque image. 24 images/s donne 1/48 s.',
      cestBon: 'C\'est bon si le flou de chaque image vaut la moitié du chemin parcouru entre deux images (180°).',
      bravo: 'La règle des 180° : le flou que l\'œil attend au cinéma.'
    },
    {
      id: 'inverse', court: 'Prompt inverse', titre: 'Du prompt à l\'appareil',
      intro: 'Un photographe lit un prompt comme une fiche technique. À toi de régler l\'appareil.',
      depart: { ai: 6, si: 7, fi: 7, preset: 'soleil', angle: 'cote', film: 'portra', focal: 50, dist: 3, camH: 'oeil', ball: false },
      options: ['focal', 'film', 'preset3', 'angle', 'camH'], guide: null, autoFocus: true,
      gestes: [
        'Lis le prompt : chaque mot est un réglage.',
        'Règle la focale, la lumière, l\'angle, la pellicule, l\'ouverture.',
        'Déclenche : chaque mot est vérifié sur ta photo.'
      ],
      viseur: 'Les générateurs d\'images comprennent le vocabulaire du photographe. Ici tu le traduis à l\'envers.',
      cestBon: 'C\'est bon si chaque terme du prompt correspond à ton réglage.',
      bravo: 'Tu parles photographe, dans les deux sens.'
    },
    {
      id: 'libre', court: 'Libre', titre: 'L\'appareil est à toi',
      intro: 'Toutes les bagues, toutes les lumières, toutes les pellicules.',
      depart: { preset: 'soleil', angle: 'cote', ball: false },
      options: ['lieu', 'focal', 'film', 'preset3', 'angle', 'camH', 'reflector', 'ball'], guide: null, autoFocus: true,
      gestes: ['Choisis le lieu : le jardin, ou le studio et ses lumières.', 'Choisis ta lumière, ta focale et ta pellicule.', 'Regarde l\'aiguille, règle, déclenche.'],
      viseur: 'Le rouleau compte 36 vues. Ici elles sont gratuites.',
      cestBon: '',
      bravo: ''
    }
  ],
  // l'exercice inverse : des prompts écrits comme on les écrit pour un générateur
  inverses: [
    { prompt: 'Portrait of a man in a garden, 85mm lens, shallow depth of field, f/2.8, backlit, rim light, Kodak Ektar 100, vivid colors',
      veut: { focal: 85, ouvert: true, angle: 'contre', preset: 'soleil', film: 'ektar' } },
    { prompt: 'Low angle shot of a man against the sky, 24mm wide angle lens, deep focus, f/16, hard side light, Kodak Tri-X 400 black and white',
      veut: { focal: 24, ferme: true, camH: 'contre', angle: 'cote', preset: 'soleil', film: 'trix' } },
    { prompt: 'Night garden, portrait of a man lit by a warm street lamp, 50mm lens, f/2, CineStill 800T, red halation around the lamp',
      veut: { focal: 50, ouvert: true, preset: 'soir', film: 'cine' } }
  ]
};
