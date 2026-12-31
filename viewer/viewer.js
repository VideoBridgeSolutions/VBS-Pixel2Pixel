// Pixel2Pixel Viewer — read-only companion for iPad / iPhone (and any browser).
// Opens a .p2pmap project, keeps recent projects offline (IndexedDB) and shows, screen by screen,
// the data cabling and power plans drawn by the same engine as the desktop app, with the port / circuit tables.
import * as M from './js/model.js';
import { drawSurface, Renderer } from './js/render.js';
import { portRows, circuitRows, safeName } from './js/export.js';
import * as SHR from './js/share.js';
import { MediaClock, syncMedia } from './js/mediasync.js';
import { makeTransport } from './js/transport.js';
import { bootHtml, BOOT_CSS } from './js/bootanim.js';
import { renderCalc, renderPix, toolsLabels } from './tools.js';
import * as DBS from './dbsync.js';

const VERSION = '0.9.42';
const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
};

// ------------------------------------------------------------------ i18n
const DICT = {
  fr: {
    open: 'Ouvrir un projet', demo: 'Voir le projet de démo', demoErr: 'Projet de démo indisponible', heroTitle: 'Pixel<span>2</span>Pixel Viewer', heroText: 'Les plans de câblage data et d\'alimentation de chaque écran, sur iPad ou iPhone, même sans réseau. Ouvre le fichier .p2pmap préparé dans Pixel2Pixel, ou la présentation .html reçue (iPhone / iPad : touche « Ouvrir un projet », puis choisis le fichier dans Fichiers).',
    drop: 'Dépose un fichier .p2pmap, .p2pview ou une présentation .html ici, ou touche « Ouvrir un projet ».', recent: 'Projets récents (disponibles hors ligne)', none: 'Aucun projet récent.',
    screens: 'écrans', ports: 'ports', circuits: 'circuits', procs: 'processeurs', kw: 'kW max', tiles: 'dalles', projScreen: 'Écran de projection', projectors: 'projecteurs', projectorsL: 'Projecteurs', gain: 'Gain', projMode: 'Projection', rearProj: 'Rétroprojection', frontProj: 'Face', search: 'Rechercher un écran…', noGroup: 'Sans groupe',
    data: 'Data', power: 'Alim', pattern: 'Mire', info: 'Écran', size: 'Résolution', grid: 'Dalles', model: 'Modèle', pitch: 'Pitch', phys: 'Taille', weight: 'Poids', wmax: 'Conso max',
    port: 'Port', backup: 'Secours', proc: 'Proc.', load: 'Charge', path: 'Départ → fin', circuit: 'Circuit', phase: 'Phase', multi: 'Multi', amps: 'A', watts: 'W',
    noPorts: 'Pas de câblage data pour cet écran.', noCircuits: 'Pas de circuit : la consommation des dalles n\'est pas renseignée.', fit: 'Ajuster', full: 'Plein écran', pwdTitle: 'Projet protégé', pwdText: 'Ce projet est protégé par un mot de passe. Demande-le à la personne qui te l\'a envoyé.', pwdLabel: 'Mot de passe', pwdOk: 'Ouvrir', cancel: 'Annuler', pwdBad: 'Mot de passe incorrect', badFile: 'Fichier endommagé ou modifié : il ne peut pas être ouvert', protected: 'Protégé', live: 'En direct', liveAt: 'à jour', offline: 'Hors ligne', updated: 'Mis à jour par le bureau d\'études', shareGone: 'Ce partage a été arrêté : la dernière version reçue reste disponible.', shareErr: 'Lien de partage indisponible', noServer: 'Serveur de partage non configuré', loadingShare: 'Récupération du projet partagé…', rev: 'rév.', stage: 'Scène 3D', stageOpen: 'Voir la scène 3D', stageText: 'Mise en situation de tous les écrans, avec les points de vue enregistrés dans le projet.', views: 'Points de vue', vPersp: 'Perspective', vFront: 'Public', vFoh: 'Régie', vTop: 'Dessus', vSide: 'Côté', playSeq: 'Séquence moteurs', stopSeq: 'Stop', loading3d: 'Chargement de la 3D…', err3d: 'La 3D n\'est pas disponible sur cet appareil', screensBtn: 'Écrans', loadErr: 'Fichier illisible', mdTitle: 'Contenus', mdNone: 'Mire', mdPlay: 'Lecture', mdPause: 'Pause', mdErr: 'Média illisible sur cet appareil (HAP / DXV / NotchLC : utilisez un MP4 H.264, un WebM ou une image)', mdCreator: 'Vos médias (le mapping est verrouillé)', mdCreatorHint: 'Choisissez un contenu pour y tester vos propres médias.', mdExpected: 'attendu {w} × {h}', mdEmpty: 'à fournir', mdRatio: 'Proportions différentes du média attendu : l\'image sera déformée.', mdChoose: 'Choisir…', mdReplace: 'Remplacer…', mdRestore: 'Rétablir le média d\'origine', mdNew: 'Nouveau contenu (même gabarit)', mdMine: 'Mon contenu {n}', mdChart: 'Mire', opening: 'Ouverture du projet…', mdMin: 'Réduire', mdMax: 'Afficher', mdChartCl: 'Content Layout « {n} »', clvBtn: 'Plan', clvH: 'Ouvrir le Content Layout de ce média, avec les coordonnées de chaque écran', clvNote: 'coordonnées en pixels du média, origine en haut à gauche', clvScreen: 'Écran', clvSize: 'Zone (L × H)', clvRot: 'Rotation', clvFlip: 'Miroir', clvScale: 'Échelle', clvYes: 'oui', clvNone: 'Aucun écran ne prend ce média.', mdChartH: 'Afficher la mire de calage de ce média : la zone de chaque écran, son nom, sa taille et le haut de l\'écran (▲)', mdProxy: 'proxy {p} %', mdApp: 'Mode créateur — Pixel2Pixel', opened: 'Projet ouvert', removed: 'Retiré de la liste',
    presentation: 'Présentation', presBy: 'Présentation Pixel2Pixel', presDate: 'préparée le', outputs: 'Outputs', output: 'Output', outRes: 'Résolution', slices: 'Slices', screen: 'Écran', at: 'Position', inSize: 'Entrée', download: 'Télécharger (PNG)', dlDone: 'Image enregistrée', dlFail: 'Téléchargement impossible', dlBig: 'Image réduite à {w}×{h} (limite de l\'appareil)', noOutputs: 'Les outputs arrivent avec Pixel2Pixel 1.49.3 : demande une nouvelle publication au bureau d\'études.',
    opened_at: 'ouvert le', readOnly: 'Lecture seule — les modifications se font dans Pixel2Pixel sur ordinateur.', redund: 'Redondance', mains: 'Arrivée', saved: 'Gardé sur cet appareil'
  },
  en: {
    open: 'Open a project', demo: 'See the demo project', demoErr: 'Demo project unavailable', heroTitle: 'Pixel<span>2</span>Pixel Viewer', heroText: 'The data cabling and power plans of every screen, on iPad or iPhone, even offline. Open the .p2pmap file prepared in Pixel2Pixel, or the .html presentation you received (iPhone / iPad: tap “Open a project”, then pick the file in Files).',
    drop: 'Drop a .p2pmap, .p2pview or .html presentation file here, or tap “Open a project”.', recent: 'Recent projects (available offline)', none: 'No recent project.',
    screens: 'screens', ports: 'ports', circuits: 'circuits', procs: 'processors', kw: 'kW max', tiles: 'cabinets', projScreen: 'Projection screen', projectors: 'projectors', projectorsL: 'Projectors', gain: 'Gain', projMode: 'Projection', rearProj: 'Rear projection', frontProj: 'Front', search: 'Search a screen…', noGroup: 'No group',
    data: 'Data', power: 'Power', pattern: 'Pattern', info: 'Screen', size: 'Resolution', grid: 'Cabinets', model: 'Model', pitch: 'Pitch', phys: 'Size', weight: 'Weight', wmax: 'Max power',
    port: 'Port', backup: 'Backup', proc: 'Proc.', load: 'Load', path: 'Start → end', circuit: 'Circuit', phase: 'Phase', multi: 'Multi', amps: 'A', watts: 'W',
    noPorts: 'No data cabling for this screen.', noCircuits: 'No circuit: the cabinet power is not set.', fit: 'Fit', full: 'Full screen', pwdTitle: 'Protected project', pwdText: 'This project is protected by a password. Ask the person who sent it.', pwdLabel: 'Password', pwdOk: 'Open', cancel: 'Cancel', pwdBad: 'Wrong password', badFile: 'Damaged or modified file: it cannot be opened', protected: 'Protected', live: 'Live', liveAt: 'up to date', offline: 'Offline', updated: 'Updated by the design office', shareGone: 'This share was stopped: the last version received stays available.', shareErr: 'Share link unavailable', noServer: 'Share server not configured', loadingShare: 'Fetching the shared project…', rev: 'rev.', stage: '3D stage', stageOpen: 'See the 3D stage', stageText: 'All screens in place, with the viewpoints saved in the project.', views: 'Viewpoints', vPersp: 'Perspective', vFront: 'Audience', vFoh: 'FOH', vTop: 'Top', vSide: 'Side', playSeq: 'Motor sequence', stopSeq: 'Stop', loading3d: 'Loading 3D…', err3d: '3D is not available on this device', screensBtn: 'Screens', loadErr: 'Unreadable file', mdTitle: 'Contents', mdNone: 'Test pattern', mdPlay: 'Play', mdPause: 'Pause', mdErr: 'Media cannot be played on this device (HAP / DXV / NotchLC: use an H.264 MP4, a WebM or an image)', mdCreator: 'Your media (the mapping is locked)', mdCreatorHint: 'Pick a content to test your own media in it.', mdExpected: 'expected {w} × {h}', mdEmpty: 'to provide', mdRatio: 'Proportions differ from the expected media: the picture will be distorted.', mdChoose: 'Choose…', mdReplace: 'Replace…', mdRestore: 'Restore the original media', mdNew: 'New content (same template)', mdMine: 'My content {n}', mdChart: 'Chart', opening: 'Opening the project…', mdMin: 'Minimise', mdMax: 'Show', mdChartCl: 'Content Layout "{n}"', clvBtn: 'Layout', clvH: "Open this media's Content Layout, with each screen's coordinates", clvNote: 'coordinates in media pixels, origin top left', clvScreen: 'Screen', clvSize: 'Zone (W × H)', clvRot: 'Rotation', clvFlip: 'Mirror', clvScale: 'Scale', clvYes: 'yes', clvNone: 'No screen takes this media.', mdChartH: "Show this media's alignment chart: each screen's zone, its name, its size and the top of the screen (▲)", mdProxy: 'proxy {p} %', mdApp: 'Creator mode — Pixel2Pixel', opened: 'Project opened', removed: 'Removed from the list',
    presentation: 'Presentation', presBy: 'Pixel2Pixel presentation', presDate: 'prepared on', outputs: 'Outputs', output: 'Output', outRes: 'Resolution', slices: 'Slices', screen: 'Screen', at: 'Position', inSize: 'Input', download: 'Download (PNG)', dlDone: 'Image saved', dlFail: 'Download failed', dlBig: 'Image reduced to {w}×{h} (device limit)', noOutputs: 'Outputs come with Pixel2Pixel 1.49.3: ask the design office to publish again.',
    opened_at: 'opened', readOnly: 'Read only — edits are made in Pixel2Pixel on a computer.', redund: 'Redundancy', mains: 'Mains', saved: 'Kept on this device'
  }
};
let lang = (() => { try { return localStorage.getItem('p2pv.lang') || (navigator.language || 'fr').slice(0, 2); } catch (_) { return 'fr'; } })();
if (!DICT[lang]) lang = 'en';
Object.assign(DICT.fr, { specs: 'Caractéristiques', linkGo: 'Voir ce câble sur le dessin', sideW: 'Glisser pour élargir le panneau', rowHint: 'Touche une ligne pour voir le câble sur le dessin', pubN: 'Publication n° {n}', animL: 'Câbles animés', animN: '{n} câbles orientés', animOld: 'lien publié avant Pixel2Pixel 1.50.355 : republie-le', animNone: 'aucun câble orienté (ou « Flux » coupé dans l\'app)', animReduce: 'coupé : « Réduire les animations » est activé sur cet appareil', all: 'Tout', more: 'Plus', lists: 'Listes', search: 'Rechercher', searchPh: 'Appareil, câble, port…', srDevs: 'Appareils', srCables: 'Câbles', srOther: 'Autres synoptiques', srNone: 'Aucun résultat', synList: 'Synoptiques', cablesN: '{n} câbles', prevSyn: 'Synoptique précédent', nextSyn: 'Synoptique suivant', revL: 'Révision', devTip: 'Touche un appareil pour voir sa fiche', synTitle: 'Synoptique', synText: 'Schéma de câblage des appareils, zoomable', racksTitle: 'Racks', racksText: '{n} rack(s) · faces avant et arrière', htmlFile: 'ce fichier est une page web, pas un projet. Ouvre le .p2pmap, le .p2pview ou la présentation .html exportée par Pixel2Pixel.', oldFile: 'format inconnu : ouvre un .p2pmap, un .p2pview ou une présentation .html de Pixel2Pixel.' });
Object.assign(DICT.en, { specs: 'Specifications', linkGo: 'See this cable on the drawing', sideW: 'Drag to widen the panel', rowHint: 'Tap a row to see the cable on the drawing', pubN: 'Publication #{n}', animL: 'Animated cables', animN: '{n} directed cables', animOld: 'link published before Pixel2Pixel 1.50.355: publish it again', animNone: 'no directed cable (or « Flow » off in the app)', animReduce: 'off: « Reduce motion » is on on this device', all: 'All', more: 'More', lists: 'Lists', search: 'Search', searchPh: 'Device, cable, port…', srDevs: 'Devices', srCables: 'Cables', srOther: 'Other synoptics', srNone: 'No result', synList: 'Synoptics', cablesN: '{n} cables', prevSyn: 'Previous synoptic', nextSyn: 'Next synoptic', revL: 'Revision', devTip: 'Tap a device to see its sheet', synTitle: 'Synoptic', synText: 'Device cabling diagram, zoomable', racksTitle: 'Racks', racksText: '{n} rack(s) · front and rear', htmlFile: 'this file is a web page, not a project. Open the .p2pmap, .p2pview or the presentation .html exported by Pixel2Pixel.', oldFile: 'unknown format: open a Pixel2Pixel .p2pmap, .p2pview or presentation .html.' });
Object.assign(DICT.fr, { mdNewL: 'Nouveau contenu sur « {n} » ({w} × {h})', mdNewLH: 'Un fichier à la taille de ce layout, placé sur les écrans comme le Content Layout', mdMineL: 'Mon contenu · {n}', mdNoZone: 'Ce layout ne tombe sur aucun écran.', mdNoTpl: 'Aucun gabarit dans cette présentation.' });
Object.assign(DICT.en, { mdNewL: 'New content on “{n}” ({w} × {h})', mdNewLH: 'One file at this layout\'s size, placed on the screens as the Content Layout', mdMineL: 'My content · {n}', mdNoZone: 'This layout does not land on any screen.', mdNoTpl: 'No template in this presentation.' });
Object.assign(DICT.fr, { mdNewAll: 'Nouveau contenu ({k} layouts, joués ensemble)', mdNewLH: 'Un fichier par layout, à sa taille, placés sur les écrans comme le Content Layout ; les vidéos sont jouées en synchro', crBack: '{n} contenu(s) repris de la dernière ouverture', crFull: 'Fichier non gardé : le stockage du navigateur est plein (il reste utilisable pendant cette session)', mdDel: 'Supprimer ce contenu', mdDelQ: 'Supprimer « {n} » et ses fichiers gardés sur cet ordinateur ?' });
Object.assign(DICT.en, { mdNewAll: 'New content ({k} layouts, played together)', mdNewLH: 'One file per layout, at its size, placed on the screens as the Content Layout; the videos play in sync', crBack: '{n} content(s) back from the last opening', crFull: 'File not kept: the browser storage is full (it stays usable during this session)', mdDel: 'Delete this content', mdDelQ: 'Delete “{n}” and its files kept on this computer?' });
Object.assign(DICT.fr, { mdEdit: 'Modifier les médias', mdEditDone: 'Terminé' });
Object.assign(DICT.en, { mdEdit: 'Edit the media', mdEditDone: 'Done' });
Object.assign(DICT.fr, { cuesL: 'Cues', cueGo: 'Aller à ce cue (les moteurs partent de leur position actuelle)' });
Object.assign(DICT.en, { cuesL: 'Cues', cueGo: 'Go to this cue (the motors start from where they are)' });
Object.assign(DICT.fr, { gdBtn: 'Guide graphiste', gdTitle: 'Guide pour les graphistes', gdLead: 'Cette présentation montre la scène en 3D avec les écrans tels qu\'ils seront installés. Le mapping est verrouillé : vous fabriquez les contenus, Pixel2Pixel les place. Composition : {w} × {h} px.',
  gdS1: 'Comment ça marche', gdS1a: 'Chaque contenu est une image ou une vidéo à une taille précise ; la régie la découpe ensuite sur les écrans.', gdS1b: 'Regardez la scène sous plusieurs angles (boutons de vues en haut) pour voir où chaque zone tombe réellement.', gdS1c: 'Travaillez toujours à la taille exacte indiquée (la composition fait {w} × {h} px) : pas de mise à l\'échelle, pas de marges ajoutées.',
  gdS2: 'Télécharger les gabarits', gdDl: 'Télécharger', gdDlAll: 'Tout télécharger', gdMissing: 'Fichier introuvable dans cette présentation.', gdNoFiles: 'Aucun gabarit dans ce fichier : demandez à la régie la compo PSD / After Effects si besoin.',
  gdK_psd: 'compo Photoshop', gdK_aep: 'projet After Effects', gdK_clpsd: 'Content Layout (Photoshop)',
  gdN_psd: 'Compo PSD : un calque par écran (ou par groupe d\'écrans), détouré et placé au pixel près au-dessus d\'un fond. Dessinez par-dessus ou masquez avec ces calques, sans les déplacer.',
  gdN_aep: 'After Effects (2026 et ultérieur) : une composition à la taille, à la cadence et à la durée prévues, avec les calques du PSD. Mettez le .aep et le .psd dans le même dossier avant d\'ouvrir le projet.',
  gdN_cl: 'Content Layout : un PSD par contenu, à sa taille ; chaque zone est un calque, un calque « guides » (masqué) montre les pertes et le sens. C\'est la taille de fichier à livrer pour ce contenu.',
  gdS3: 'Contenus attendus', gdC: 'Contenu', gdF: 'Fichier', gdPx: 'Taille (px)', gdS3n: 'Une ligne = un fichier à fabriquer, à cette taille exacte.',
  gdS4: 'Tester dans la présentation', gdT0: 'Cette présentation est en lecture : regardez les contenus prévus. Pour tester vos propres fichiers, demandez la version « créateurs ».',
  gdT1: 'Ouvrez le panneau Contenus (en bas) et choisissez un contenu.', gdT2: '« Choisir un fichier » : mettez votre vidéo (MP4 H.264, WebM) ou image (PNG, JPG). Elle reste sur votre ordinateur, rien n\'est envoyé.', gdT3: '« Mire » affiche la mire d\'alignement à la place : vérifiez que les bords et les noms d\'écrans tombent au bon endroit.', gdT4: '« Layout » montre où chaque écran se trouve dans votre fichier. Un avertissement apparaît si le format ne correspond pas.', gdT5: 'Codecs pro (HAP, DXV3, NotchLC) : ouvrez ce fichier HTML dans Pixel2Pixel (gratuit, sans licence) pour les tester.',
  gdS5: 'Livrer', gdD1: 'Exportez à la taille exacte du contenu, sans bandes ni redimensionnement.', gdD2: 'Codec et cadence : ceux demandés par la régie (sinon ProRes ou H.264 haut débit, à la cadence du projet After Effects).', gdD3: 'Gardez le nom du contenu dans le nom du fichier : la régie le reconnaît tout de suite.' });
Object.assign(DICT.en, { gdBtn: 'Designer guide', gdTitle: 'Guide for graphic designers', gdLead: 'This presentation shows the stage in 3D with the screens as they will be installed. The mapping is locked: you make the contents, Pixel2Pixel places them. Composition: {w} × {h} px.',
  gdS1: 'How it works', gdS1a: 'Each content is a picture or a video at a precise size; the operator then cuts it onto the screens.', gdS1b: 'Look at the stage from several angles (view buttons at the top) to see where each area really lands.', gdS1c: 'Always work at the exact size given (the composition is {w} × {h} px): no scaling, no added margins.',
  gdS2: 'Download the templates', gdDl: 'Download', gdDlAll: 'Download all', gdMissing: 'File not found in this presentation.', gdNoFiles: 'No template in this file: ask the operator for the PSD / After Effects composition if needed.',
  gdK_psd: 'Photoshop composition', gdK_aep: 'After Effects project', gdK_clpsd: 'Content Layout (Photoshop)',
  gdN_psd: 'Composition PSD: one layer per screen (or per screen group), cut out and placed to the pixel above a background. Draw over them or use them as masks, without moving them.',
  gdN_aep: 'After Effects (2026 and later): a composition at the planned size, frame rate and duration, with the PSD layers. Put the .aep and the .psd in the same folder before opening the project.',
  gdN_cl: 'Content Layout: one PSD per content, at its size; each area is a layer, a hidden « guides » layer shows losses and direction. That is the file size to deliver for that content.',
  gdS3: 'Expected contents', gdC: 'Content', gdF: 'File', gdPx: 'Size (px)', gdS3n: 'One row = one file to make, at this exact size.',
  gdS4: 'Test in the presentation', gdT0: 'This presentation is read-only: look at the planned contents. To test your own files, ask for the « creators » version.',
  gdT1: 'Open the Contents panel (bottom) and pick a content.', gdT2: '« Choose a file »: put your video (MP4 H.264, WebM) or picture (PNG, JPG). It stays on your computer, nothing is sent.', gdT3: '« Chart » shows the alignment chart instead: check that the edges and screen names land in the right place.', gdT4: '« Layout » shows where each screen sits in your file. A warning appears if the aspect ratio does not match.', gdT5: 'Pro codecs (HAP, DXV3, NotchLC): open this HTML file in Pixel2Pixel (free, no licence) to test them.',
  gdS5: 'Deliver', gdD1: 'Export at the exact content size, without bars or resizing.', gdD2: 'Codec and frame rate: those asked by the operator (otherwise ProRes or high-bitrate H.264, at the After Effects project frame rate).', gdD3: 'Keep the content name in the file name: the operator recognises it at once.' });
Object.assign(DICT.fr, { gdLead: 'Cette présentation montre la scène en 3D avec les écrans tels qu\'ils seront installés. Le mapping est verrouillé : vous fabriquez les contenus sur les layouts (Content Layout), Pixel2Pixel les place sur les écrans.',
  gdS1c: 'Chaque layout a sa propre taille : travaillez toujours à cette taille exacte, sans mise à l\'échelle ni marges ajoutées.', gdS3: 'Les layouts', gdL: 'Layout', gdZ: 'Zones', gdS3n: 'Un layout = un fichier à fabriquer, à cette taille exacte ; chaque zone part sur un écran (ou une partie d\'écran).',
  gdNoFiles: 'Aucun gabarit dans ce fichier : demandez à la régie la version avec les guides PSD / After Effects.',
  gdN_psd: 'Photoshop : le PSD du layout, à sa taille ; chaque zone est un calque nommé comme l\'écran, un calque « guides » (masqué) montre les pertes et le sens de chaque écran. Dessinez par-dessus, sans déplacer les zones.',
  gdN_aep: 'After Effects (2026 et ultérieur) : une composition à la taille du layout, à la cadence et à la durée prévues, avec les calques du PSD. Mettez le .aep et le .psd dans le même dossier avant d\'ouvrir le projet.',
  gdT1: 'Panneau Contenus (en bas à gauche) : « + Nouveau contenu » crée votre contenu, avec un fichier par layout, joués ensemble ; ou choisissez un contenu prévu. Vos contenus et vos fichiers restent dans ce navigateur : ils reviennent à la prochaine ouverture de la présentation.',
  gdS6: 'Moteurs', gdS6t: 'La barre « Cues » en bas appelle chaque position des moteurs, dans l\'ordre que vous voulez (les moteurs partent de leur position actuelle) ; « Séquence moteurs » enchaîne tous les cues.' });
Object.assign(DICT.en, { gdLead: 'This presentation shows the stage in 3D with the screens as they will be installed. The mapping is locked: you make the contents on the layouts (Content Layout), Pixel2Pixel places them on the screens.',
  gdS1c: 'Each layout has its own size: always work at that exact size, without scaling or added margins.', gdS3: 'The layouts', gdL: 'Layout', gdZ: 'Areas', gdS3n: 'One layout = one file to make, at this exact size; each area goes to a screen (or part of a screen).',
  gdNoFiles: 'No template in this file: ask the operator for the version with the PSD / After Effects guides.',
  gdN_psd: 'Photoshop: the layout PSD, at its size; each area is a layer named after its screen, a hidden « guides » layer shows the losses and the direction of each screen. Draw over it without moving the areas.',
  gdN_aep: 'After Effects (2026 and later): a composition at the layout size, at the planned frame rate and duration, with the PSD layers. Put the .aep and the .psd in the same folder before opening the project.',
  gdT1: 'Contents panel (bottom left): « + New content » creates your content, with one file per layout, played together; or pick a planned content. Your contents and files stay in this browser: they come back the next time you open the presentation.',
  gdS6: 'Motors', gdS6t: 'The « Cues » bar at the bottom calls each motor position, in any order (the motors start from where they are); « Motor sequence » plays all cues.' });
const t = (k, v = null) => { const x = (DICT[lang] && DICT[lang][k]) || DICT.en[k] || k; return v ? x.replace(/\{(\w+)\}/g, (m, n) => (n in v ? String(v[n]) : m)) : x; };
const fmt = (n, d = 0) => (Number(n) || 0).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
const tileRef = (tl) => (tl ? `C${tl.c + 1}·R${tl.r + 1}` : '—');
function toast(msg, kind = '') {
  const el = h('div', { class: 'toast ' + kind }, msg);
  document.body.append(el); setTimeout(() => el.remove(), 3200);
}

// ------------------------------------------------------------------ offline store (IndexedDB, falls back to memory)
const DB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('p2p-viewer', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const x = db.transaction('projects', mode); const st = x.objectStore('projects'); const out = fn(st); x.oncomplete = () => res(out && out.result !== undefined ? out.result : out); x.onerror = () => rej(x.error); }); };
  const mem = new Map();
  return {
    async list() { try { return (await tx('readonly', (st) => st.getAll())) || []; } catch (_) { return [...mem.values()]; } },
    async put(rec) { mem.set(rec.id, rec); try { await tx('readwrite', (st) => st.put(rec)); } catch (_) { /* memory only */ } },
    async get(id) { try { return await tx('readonly', (st) => st.get(id)); } catch (_) { return mem.get(id); } },
    async del(id) { mem.delete(id); try { await tx('readwrite', (st) => st.delete(id)); } catch (_) { /* memory only */ } }
  };
})();

// ------------------------------------------------------------------ state
const S = { p: null, rec: null, screen: null, output: null, tab: 'data', q: '', view3d: false, extra: null, rackI: 0, tool: null };   // tool: 'calc' | 'pix' (v0.9.21)
// standalone presentation (one file, no install): the project is embedded in the page; _present = what the client may see
const EMBED = document.getElementById('p2p-embed');
const PRESENT = !!(EMBED && EMBED.textContent.trim().startsWith('{'));
const can = (k) => !(S.p && S.p._present) || S.p._present[k] !== false;
const planTabs = (s = S.screen) => [['data', t('data')], ['power', t('power')], ['pattern', t('pattern')]].filter(([k]) => can(k) && !(s && s.kind === 'proj' && k !== 'pattern'));   // projection screen: no cabinets, cabling or circuits
// 2D renderer of the app: test patterns with label / logos / texts, outputs (slices, footer). Logos decode asynchronously.
let assetTimer = 0;
const R2 = new Renderer(() => { clearTimeout(assetTimer); assetTimer = setTimeout(() => { if (S.p && !S.view3d) render(); }, 120); });
function useProject(p) { R2.invalidate(); R2.brandLock = p._brandLock !== false; R2.syncLogos(p.logos || []); }

function loadProject(text, name) {
  const head = text.trimStart().slice(0, 1);
  if (head === '<') throw new Error(t('htmlFile'));
  if (head !== '{') throw new Error(t('oldFile'));
  const raw = JSON.parse(text);
  const p = M.normalizeProject(raw);
  p._views = raw._views && typeof raw._views === 'object' ? raw._views : null;   // synoptic / racks drawn by the app (VBS licence)
  p._brandLock = raw._brandLock !== false; p._noStage = !!raw._noStage; p._present = raw._present || null;
  return p;
}
/** Loading animation in the identity of the app icon (v1.50.172): the LED wall lighting up, then mapped. */
function bootBox(text) {
  if (!document.getElementById('p2p-bootcss')) { const st = document.createElement('style'); st.id = 'p2p-bootcss'; st.textContent = BOOT_CSS; document.head.append(st); }
  const d = h('div', { class: 'loading3d boot' }); d.innerHTML = `<div>${bootHtml()}<p></p></div>`; d.querySelector('p').textContent = text;
  return d;
}
/** Ask a password in the page (iOS: no prompt()). Resolves null when cancelled. */
function askPassword(name, bad) {
  return new Promise((res) => {
    const inp = h('input', { type: 'password', class: 'search', autocomplete: 'off', placeholder: t('pwdLabel') });
    const done = (v) => { ov.remove(); res(v); };
    const ov = h('div', { class: 'modal-ov' }, h('form', { class: 'modal', onsubmit: (e) => { e.preventDefault(); done(inp.value); } },
      h('h3', {}, t('pwdTitle')), h('div', { class: 'note' }, name || ''), h('p', { class: 'note' }, t('pwdText')),
      bad ? h('div', { class: 'warnline' }, t('pwdBad')) : null, inp,
      h('div', { class: 'mbtns' }, h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, t('cancel')), h('button', { type: 'submit', class: 'btn primary' }, t('pwdOk')))));
    document.body.append(ov); setTimeout(() => inp.focus(), 50);
  });
}
/** Text of a .p2pmap or a protected .p2pview -> { project, meta }. rec may carry a stored password / link key. */
async function decodeAny(text, name, rec = {}) {
  if (SHR.isPresentationHtml(text)) {   // presentation .html (sent to the client): decrypted here, on the device
    const info = SHR.presentationInfo(text);
    let password = rec.password || '', bad = false, u;
    for (;;) {
      if (info.password && !password) { password = await askPassword(info.title || name, bad); if (password == null) return null; }
      try { u = await SHR.unwrapPresentationHtml(text, password); break; } catch (e) {
        if (e.code === 'password' && info.password) { password = ''; bad = true; continue; }
        throw new Error(t('badFile'));
      }
    }
    const r = await decodeAny(u.pkg, u.title || name, {});
    if (!r) return null;
    r.project._present = r.project._present || {};
    if (u.media && u.media.length) r.project._mediaUrls = u.media.map((m) => ({ id: m.id, name: m.name, note: m.note, kind: m.kind, mime: m.mime, url: URL.createObjectURL(new Blob([m.bytes], { type: m.mime })) }));
    return { ...r, meta: { ...(r.meta || {}), prot: info.password ? 'password' : 'present' }, password: info.password ? password : '' };
  }
  if (!SHR.isViewerPackage(text)) return { project: loadProject(text, name), meta: null };
  const info = SHR.packageInfo(text);
  let password = rec.password || '', bad = false;
  for (;;) {
    if (info.prot === 'password' && !password) { password = await askPassword(info.name || name, bad); if (password == null) return null; }
    try {
      const r = await SHR.decodeViewerPackage(text, { password, key: rec.share ? rec.share.key : '' });
      const p = M.normalizeProject(r.project); p.viewerOnly = true; p._views = r.project._views && typeof r.project._views === 'object' ? r.project._views : null; p._brandLock = r.project._brandLock !== false; p._noStage = !!r.project._noStage; p._synOnly = !!r.project._synOnly; p._present = r.project._present || null; p._media = Array.isArray(r.project._media) ? r.project._media : null; p._contents = Array.isArray(r.project._contents) ? r.project._contents : null;
      return { project: p, meta: r.meta, password };
    } catch (e) {
      if (e.code === 'password' && info.prot === 'password') { password = ''; bad = true; continue; }
      throw new Error(t('badFile'));
    }
  }
}
async function openText(text, name, keep = true, extra = {}) {
  let r;
  // a large file / presentation takes a moment to decrypt: the loading animation (under the password window), v1.50.173
  let boot = null; const bt = setTimeout(() => { boot = h('div', { class: 'bootov' }, bootBox(t('opening'))); document.body.append(boot); }, 150);
  const unboot = () => { clearTimeout(bt); if (boot) boot.remove(); };
  try { r = await decodeAny(text, name, extra); } catch (e) { unboot(); toast(t('loadErr') + ' — ' + (e.message || e), 'err'); return; }
  if (!r) { unboot(); return; }
  await new Promise((res) => setTimeout(res, 0));
  try { await openDecoded(r, text, name, keep, extra); } finally { unboot(); }
}
async function openDecoded(r, text, name, keep, extra) {
  const p = r.project;
  const id = extra.share ? 'share:' + extra.share.id : (name || p.name || 'projet').toLowerCase();
  const rec = { id, name: name || p.name, project: (p._present && p._present.title) || p.name, at: Date.now(), text, screens: p.surfaces.length, prot: r.meta ? r.meta.prot : null,
    ...(r.password ? { password: r.password } : {}), ...(extra.share ? { share: extra.share } : {}) };
  if (keep) await DB.put(rec);
  S.p = p; S.rec = rec; S.screen = null; S.output = null; S.q = ''; S.view3d = false; S.extra = p._synOnly && p._views && p._views.syn ? 'syn' : null;   // v1.50.342: synoptic-only link: straight to the drawing S.rackI = 0; S.synI = 0; ST.synced = null; S.pv = {}; useProject(p);
  history.pushState({ v: 'project' }, '');
  // a 3D presentation / one with contents opens straight on the 3D stage (v1.50.169); « back » shows the screens
  if (!p._noStage && can('stage') && p._present && (p._present.scene || (Array.isArray(p._contents) && p._contents.length))) { S.view3d = true; history.pushState({ v: 'stage' }, ''); }
  render();
  if (rec.share) checkShare(true);
}
// ------------------------------------------------------------------ live share: the project follows the design office
const LIVE = { timer: 0, busy: false, ok: null, at: 0, gone: false };
async function shareFetch(share, rev) {
  const srv = share.server || SHR.DEFAULT_SHARE_SERVER;
  if (!srv) throw new Error(t('noServer'));
  if (!SHR.allowedServer(srv)) throw new Error(t('noServer'));
  const r = await fetch(`${srv}${srv.includes('?') ? '&' : '?'}a=get&id=${encodeURIComponent(share.id)}&rev=${rev || 0}&_=${Date.now()}`, { cache: 'no-store' });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error('HTTP ' + r.status);
  return j;
}
async function openShareLink(sh) {
  const box = h('div', { class: 'bootov' }, bootBox(t('loadingShare'))); document.body.append(box);
  try {
    const old = await DB.get('share:' + sh.id);
    const j = await shareFetch(sh, 0).catch((e) => { if (old) return { ok: false, offline: true }; throw e; });
    if (j && j.ok && j.data) await openText(j.data, null, true, { share: { ...sh, rev: j.rev, at: j.at } });
    else if (old) await openText(old.text, old.name, true, { share: old.share, password: old.password });
    else throw new Error(j && j.error === 'not_found' ? t('shareGone') : (j && j.error) || '?');
  } catch (e) { toast(t('shareErr') + ' — ' + (e.message || e), 'err'); }
  finally { box.remove(); }
}
/** Ask the share server for a newer revision; apply it in place (same screen, same 3D view, same zoom). */
async function checkShare(force) {
  const rec = S.rec; if (!rec || !rec.share || LIVE.busy) return;
  if (!force && (document.visibilityState !== 'visible' || navigator.onLine === false)) return;
  LIVE.busy = true;
  try {
    const j = await shareFetch(rec.share, rec.share.rev || 0);
    if (!j.ok) { LIVE.ok = false; LIVE.gone = j.error === 'not_found'; if (LIVE.gone && force) toast(t('shareGone')); return; }
    LIVE.ok = true; LIVE.at = Date.now(); LIVE.gone = false;
    if (!j.same && j.data && S.rec === rec) {
      const r = await decodeAny(j.data, rec.name, rec);
      if (!r || S.rec !== rec) return;
      rec.text = j.data; rec.share = { ...rec.share, rev: j.rev, at: j.at }; rec.at = Date.now(); rec.screens = r.project.surfaces.length; rec.project = r.project.name;
      await DB.put(rec);
      const sid = S.screen && S.screen.id, oid = S.output && S.output.id;
      S.p = r.project; ST.synced = null; useProject(S.p);
      if (sid) S.screen = S.p.surfaces.find((x) => x.id === sid) || null;
      if (oid) S.output = (S.p.outputs || []).find((x) => x.id === oid) || null;
      toast(t('updated').replace('{n}', j.rev));
      render();
    }
  } catch (_) { LIVE.ok = false; }
  finally { LIVE.busy = false; liveBadge(); }
}
function liveBadge() {
  const el = $('#live'); if (!el) return;
  const rec = S.rec;
  if (!S.p || !rec || PRESENT || (!rec.share && !rec.prot)) { el.hidden = true; return; }
  el.hidden = false;
  if (!rec.share) { el.className = 'live prot'; el.textContent = '🔒 ' + t('protected'); return; }
  const on = LIVE.ok && !LIVE.gone;
  el.className = 'live ' + (on ? 'on' : 'off');
  // 0.9.35: the publication counter is no « version »: the synoptic's own version (v1, v2…) is shown beside its name
  el.textContent = on ? '● ' + t('live') : '○ ' + t('offline');
  el.title = rec.share.rev ? t('pubN', { n: rec.share.rev }) : '';
}
setInterval(() => checkShare(false), 45000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkShare(false); });
window.addEventListener('online', () => checkShare(false));
async function openFile(f) {
  if (!f) return;
  const text = await f.text();
  await openText(text, f.name.replace(/\.(p2pmap|p2pview|vbsmap|json|html?)$/i, ''));
}

// ------------------------------------------------------------------ plan rendering (same engine as the desktop app)
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MAX_PX = 12e6, MAX_SIDE = 4096;                    // on-screen plans (iOS canvas limits ≈16.7 Mpx per canvas)
const DL_PX = IOS ? 16e6 : 120e6, DL_SIDE = 16384;       // downloads: full resolution when the device allows it
function styleFor(tab) {
  if (tab === 'data') return { cabling: true, powerPath: false, cablingLabels: true, cablingUsage: true, cablingDim: 0.55, cablingWidth: 1.6 };
  if (tab === 'power') return { cabling: false, powerPath: true, cablingLabels: true, cablingDim: 0.55, cablingWidth: 1.6 };
  return { cabling: false, powerPath: false };
}
const scaleFor = (w, h, maxSide, maxPx) => Math.min(1, maxSide / Math.max(w, h), Math.sqrt(maxPx / (w * h)));
/** A screen as in the app: test pattern (or data / power plan) + label, logos and texts. */
function renderSurface(p, s, tab, maxSide = MAX_SIDE, maxPx = MAX_PX) {
  const k = scaleFor(s.w, s.h, maxSide, maxPx);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(s.w * k)); c.height = Math.max(1, Math.round(s.h * k));
  const ctx = c.getContext('2d');
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const base = M.effStyle(p, s);
  const st = { ...base, ...styleFor(tab), anim: { ...(base.anim || {}), enabled: false } };
  try { drawSurface(ctx, s, st, null, p); R2.decorate(ctx, s, st, { x: 0, y: 0, w: s.w, h: s.h }, 0, p); } catch (e) { console.warn('render', s.name, e); }
  c.dataset.k = k;
  return c;
}
/** A Resolume output (slices of the screens, footer, extra logo), as exported by the app. */
function renderOutput(p, o, maxSide = MAX_SIDE, maxPx = MAX_PX) {
  const k = scaleFor(o.w, o.h, maxSide, maxPx);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(o.w * k)); c.height = Math.max(1, Math.round(o.h * k));
  const ctx = c.getContext('2d');
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const pp = { ...p, style: { ...p.style, anim: { ...(p.style.anim || {}), enabled: false } } };
  try { R2.drawOutput(ctx, pp, o, { time: 0 }); } catch (e) { console.warn('render output', o.name, e); }
  c.dataset.k = k;
  return c;
}
/** Save a canvas as PNG: share sheet on iPhone / iPad (Save image / Files), download elsewhere. */
async function saveCanvas(c, name, full) {
  try {
    const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));
    const file = new File([blob], name, { type: 'image/png' });
    if (IOS && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast(t('dlDone'));
  } catch (e) { toast(t('dlFail') + ' — ' + (e.message || e), 'err'); return; }
  if (full && (c.width < full.w || c.height < full.h)) toast(t('dlBig').replace('{w}', c.width).replace('{h}', c.height));
}
function downloadSurface(p, s, tab) {
  const c = renderSurface(p, s, tab, DL_SIDE, DL_PX);
  const kind = tab === 'data' ? 'DATA' : tab === 'power' ? 'ALIM' : 'MIRE';
  saveCanvas(c, safeName(`${p.name} - ${s.name} - ${kind} - ${s.w}x${s.h}`) + '.png', { w: s.w, h: s.h });
}
function downloadOutput(p, o) {
  const c = renderOutput(p, o, DL_SIDE, DL_PX);
  saveCanvas(c, safeName(`${p.name} - ${o.name} - ${o.w}x${o.h}`) + '.png', { w: o.w, h: o.h });
}

// ------------------------------------------------------------------ views
function render() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('#lang button').forEach((b) => b.classList.toggle('on', b.dataset.l === lang));
  const main = $('#main');
  main.className = '';
  main.innerHTML = '';
  $('#btnBack').hidden = !S.tool && (!S.p || (PRESENT && !S.screen && !S.output && !S.view3d && !S.extra));
  tabBar();
  $('#title').textContent = S.p ? (S.screen ? S.screen.name : S.output ? S.output.name : S.view3d ? t('stage') : S.extra === 'syn' ? t('synTitle') : S.extra === 'racks' ? t('racksTitle') : S.p.name) : '';
  liveBadge();
  if (ST.stage && !S.view3d) { ST.stage.deactivate(); stopSeq(); }
  if (S.tool) { $('#title').textContent = toolsLabels(lang)[S.tool]; return S.tool === 'calc' ? renderCalc(main, toolCtx()) : renderPix(main, toolCtx()); }
  if (!S.p) return renderHome(main);
  if (S.view3d) return renderStage(main);
  if (S.screen) return renderPlan(main);
  if (S.output) return renderOutputView(main);
  if (S.extra) return renderViews(main);
  return renderProject(main);
}

// ------------------------------------------------------------------ v0.9.21: tools (calculator, quick pixel map) + tab bar
function toolCtx() {
  return { h, lang, go: (tool) => openTool(tool, true), saveCanvas,
    download: (name, text) => { const b = new Blob([text], { type: 'application/json' }); const f = new File([b], name, { type: 'application/json' });
      if (IOS && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).catch(() => {}); return; }
      const u = URL.createObjectURL(b); const a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); } };
}
function openTool(tool, replace = false) {
  if (S.tool === tool) return;
  if (S.tool || replace) history.replaceState({ v: 'tool' }, ''); else history.pushState({ v: 'tool' }, '');
  S.tool = tool; render(); window.scrollTo(0, 0);
}
function tabBar() {
  let nav = document.getElementById('tabs');
  if (PRESENT) { if (nav) nav.remove(); return; }
  const L = toolsLabels(lang);
  if (!nav) { nav = h('nav', { id: 'tabs', 'aria-label': 'Navigation' }); document.body.append(nav); document.body.classList.add('has-tabs'); }
  const ic = { home: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h2M14 11h2M8 15h2M14 15h2"/>', pix: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>' };
  const cur = S.tool || 'home';
  nav.innerHTML = '';
  for (const [k, lb] of [['home', S.p ? (S.p.name.length > 14 ? S.p.name.slice(0, 13) + '…' : S.p.name) : (lang === 'fr' ? 'Projets' : 'Projects')], ['calc', L.calc], ['pix', lang === 'fr' ? 'Pixelmap' : 'Pixel map']]) {
    const b = h('button', { type: 'button', class: cur === k ? 'on' : '', 'aria-current': cur === k ? 'page' : null, onclick: () => { if (k === 'home') { if (S.tool) history.back(); } else openTool(k); } });
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ic[k]}</svg>`; b.append(h('span', {}, lb));
    nav.append(b);
  }
}

async function renderHome(main) {
  const drop = h('div', { class: 'drop' }, t('drop'));
  const hero = h('div', { class: 'hero' }, h('img', { src: 'icon-192.png', alt: '' }));
  const h1 = h('h1'); h1.innerHTML = t('heroTitle');
  hero.append(h1, h('p', {}, t('heroText')),
    h('div', { class: 'hero-btns' },
      h('label', { class: 'btn primary' }, h('input', { type: 'file', hidden: true, onchange: (e) => { openFile(e.target.files[0]); e.target.value = ''; } }), t('open'))), drop);
  const list = (await DB.list()).sort((a, b) => b.at - a.at);
  const rec = h('div', { class: 'recent' }, h('h2', {}, t('recent')),
    list.length ? h('div', { class: 'rlist' }, list.map((r) => h('div', { class: 'ritem', onclick: () => openText(r.text, r.name, true, { share: r.share, password: r.password }) },
      h('div', { class: 'grow' }, h('b', {}, r.project || r.name), h('div', { class: 'meta' }, `${r.share ? '● ' + t('live') + ' · ' : r.prot ? '🔒 ' : ''}${r.screens} ${t('screens')} · ${t('opened_at')} ${new Date(r.at).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`)),
      h('button', { class: 'del', 'aria-label': 'remove', onclick: async (e) => { e.stopPropagation(); await DB.del(r.id); toast(t('removed')); render(); } }, '✕')))) : h('div', { class: 'note' }, t('none')));
  const TL = toolsLabels(lang);
  const tools = h('div', { class: 'recent tools-home' }, h('h2', {}, TL.toolsH), h('div', { class: 'ttiles' },
    h('button', { class: 'ttile', type: 'button', onclick: () => openTool('calc') }, h('b', {}, TL.calc), h('span', {}, TL.calcH)),
    h('button', { class: 'ttile', type: 'button', onclick: () => openTool('pix') }, h('b', {}, TL.pix), h('span', {}, TL.pixH))));
  main.append(hero, tools, rec);
  ['dragenter', 'dragover'].forEach((ev) => main.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => main.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  main.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) openFile(f); });
}

function renderProject(main) {
  const p = S.p;
  const sum = M.cablingSummary(p);
  const led = p.surfaces.some((x) => x.kind !== 'proj');   // LED figures only when there are LED screens
  if (p._present) {   // presentation: from the standalone file or from a presentation link
    const pr = p._present;
    document.title = (pr.title || p.name) + ' — Pixel2Pixel';
    main.append(h('div', { class: 'preshead' }, h('div', { class: 'grow' }, h('h1', {}, pr.title || p.name), pr.client ? h('div', { class: 'meta' }, pr.client) : null),
      h('div', { class: 'meta r' }, `${t('presBy')}${pr.date ? ' · ' + t('presDate') + ' ' + new Date(pr.date).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB') : ''}`)));
  }
  main.append(h('div', { class: 'kpis' },
    kpi(p.surfaces.length, t('screens')), led ? kpi(sum.tiles, t('tiles')) : null, (p.projectors || []).length ? kpi(p.projectors.length, t('projectors')) : null, led && can('data') ? kpi(sum.ports, t('ports')) : null, led && can('data') ? kpi(sum.procs || 0, t('procs')) : null, led && can('power') ? kpi(sum.circuits, t('circuits')) : null, led && can('power') ? kpi(fmt((sum.wattsMax || 0) / 1000, 1), t('kw')) : null));
  if (!p._noStage && can('stage')) main.append(h('button', { class: 'stagecard', onclick: () => { S.view3d = true; history.pushState({ v: 'stage' }, ''); render(); } },
    h('div', { class: 'ic3d' }), h('div', { class: 'grow' }, h('b', {}, t('stageOpen')), h('div', { class: 'meta' }, t('stageText'))), h('span', { class: 'chev' }, '›')));
  const V = p._views || {};
  if (V.syn && V.syn.svg) main.append(h('button', { class: 'stagecard syn', onclick: () => { S.extra = 'syn'; S.synI = 0; history.pushState({ v: 'syn' }, ''); render(); } },
    h('div', { class: 'icsyn' }), h('div', { class: 'grow' }, h('b', {}, t('synTitle')), h('div', { class: 'meta' }, t('synText'))), h('span', { class: 'chev' }, '›')));
  if (Array.isArray(V.racks) && V.racks.length) main.append(h('button', { class: 'stagecard racks', onclick: () => { S.extra = 'racks'; S.rackI = 0; history.pushState({ v: 'racks' }, ''); render(); } },
    h('div', { class: 'icrack' }), h('div', { class: 'grow' }, h('b', {}, t('racksTitle')), h('div', { class: 'meta' }, t('racksText').replace('{n}', V.racks.length))), h('span', { class: 'chev' }, '›')));
  main.querySelectorAll('.icsyn').forEach((el) => { el.innerHTML = '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="7" height="6" rx="1"/><rect x="15" y="4" width="7" height="6" rx="1"/><rect x="8.5" y="15" width="7" height="6" rx="1"/><path d="M9 7h6M5.5 10v3h13v-3M12 13v2"/></svg>'; });
  main.querySelectorAll('.icrack').forEach((el) => { el.innerHTML = '<svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="1.5"/><path d="M8 6h8M8 10h8M8 14h8M8 18h8"/></svg>'; });
  const ic3d = main.querySelector('.ic3d'); if (ic3d) ic3d.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>';
  const search = h('input', { class: 'search', type: 'search', placeholder: t('search'), value: S.q });
  const wrap = h('div');
  const fill = () => {
    wrap.innerHTML = '';
    const q = S.q.trim().toLowerCase();
    const list = p.surfaces.filter((s) => !q || s.name.toLowerCase().includes(q) || (s.group || '').toLowerCase().includes(q));
    const groups = [...new Set(list.map((s) => s.group || ''))];
    for (const g of groups) {
      const mem = list.filter((s) => (s.group || '') === g);
      if (groups.length > 1 || g) wrap.append(h('div', { class: 'group' }, g || t('noGroup'), ` · ${mem.length}`));
      wrap.append(h('div', { class: 'cards' }, mem.map((s) => card(p, s))));
    }
  };
  search.addEventListener('input', () => { S.q = search.value; fill(); });
  const outs = can('outputs') ? (p.outputs || []).filter((o) => M.slicesOfOutput(p, o.id).length) : [];
  if (!planTabs().length && !can('tables')) wrap.hidden = true, search.hidden = true;   // no screen content allowed
  const outSec = outs.length ? [h('div', { class: 'group outhead' }, `${t('outputs')} · ${outs.length}`), h('div', { class: 'cards' }, outs.map((o) => outCard(p, o)))] : [];
  main.append(search, wrap, ...outSec, h('p', { class: 'note', style: { marginTop: '18px' } }, (PRESENT ? t('presBy') : t('readOnly')) + ` · Viewer v${VERSION}`));
  fill();
}
function outCard(p, o) {
  const c = renderOutput(p, o, 320);
  const n = M.slicesOfOutput(p, o.id).length;
  return h('button', { class: 'card out', onclick: () => { S.output = o; history.pushState({ v: 'output' }, ''); render(); } }, c,
    h('div', { class: 'grow' }, h('b', {}, o.name), h('div', { class: 'meta' }, `${o.w}×${o.h} px`), h('div', {}, h('span', { class: 'chip' }, `${n} ${t('slices').toLowerCase()}`))));
}
const kpi = (v, l) => h('div', { class: 'kpi' }, h('div', { class: 'v' }, typeof v === 'number' ? fmt(v) : v), h('div', { class: 'l' }, l));
function card(p, s) {
  const st = M.surfaceStats(p, s), ti = M.tileInfo(s);
  const c = can('pattern') ? renderSurface(p, s, 'pattern', 260) : h('div', { class: 'nocv' });
  return h('button', { class: 'card', onclick: () => { S.screen = s; history.pushState({ v: 'plan' }, ''); render(); } }, c,
    h('div', { class: 'grow' }, h('b', {}, s.name), h('div', { class: 'meta' }, s.kind === 'proj' ? `${s.w}×${s.h} px · ${t('projScreen')}` : `${s.w}×${s.h} px · ${ti.cols}×${ti.rows}`),
      s.kind === 'proj' ? h('div', {}, h('span', { class: 'chip' }, `${(p.projectors || []).filter((x) => x.surf === s.id).length} ${t('projectors')}`))
        : h('div', {}, can('data') ? h('span', { class: 'chip' }, `${st.ports} ${t('ports')}`) : null, can('power') ? h('span', { class: 'chip' }, `${st.circuits} ${t('circuits')}`) : null)));
}

function renderPlan(main) {
  const p = S.p, s = S.screen;
  const av = planTabs();
  if (!av.length) { main.append(h('div', { class: 'plan one' }, sidePanel(p, s))); return; }
  if (!av.some(([k]) => k === S.tab)) S.tab = av[0][0];
  const tabs = av.length > 1 ? h('div', { class: 'seg ptabs' }, av.map(([k, l]) =>
    h('button', { class: S.tab === k ? 'on' : '', onclick: () => { S.tab = k; render(); } }, l))) : null;
  zoomView(main, renderSurface(p, s, S.tab), { tabs, side: sidePanel(p, s), key: s.id + '|' + S.tab, download: can('download') ? () => downloadSurface(p, s, S.tab) : null });
}
/** SVG (synoptic / rack drawn by the app) -> canvas for the zoom view (≤ 12 Mpx, iOS limits). Cached per drawing. */
const SVG_CV = new Map();
function svgCanvas(svg, key) {
  if (SVG_CV.has(key)) return SVG_CV.get(key);
  const pr = new Promise((ok, ko) => {
    const vb = (svg.match(/viewBox="([-\d.e]+) ([-\d.e]+) ([\d.e]+) ([\d.e]+)"/) || []).slice(3, 5).map(Number);
    const w0 = vb[0] || 1600, h0 = vb[1] || 1000, k = Math.min(4, scaleFor(w0, h0, MAX_SIDE, MAX_PX) * Math.max(1, 4096 / Math.max(w0, h0)));
    const W = Math.max(1, Math.round(w0 * Math.min(k, scaleFor(w0, h0, MAX_SIDE, MAX_PX)))), H = Math.max(1, Math.round(h0 * W / w0));
    const url = URL.createObjectURL(new Blob([svg.replace(/<svg ([^>]*?)width="[\d.]+" height="[\d.]+"/, `<svg $1width="${W}" height="${H}"`)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#0F1217'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H); URL.revokeObjectURL(url); ok(c); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('svg')); };
    img.src = url;
  });
  SVG_CV.set(key, pr);
  pr.catch(() => SVG_CV.delete(key));
  return pr;
}
/** 0.9.30: sharp zoom — the part of the drawing on screen rendered again from the SVG at the screen's resolution
 *  (the whole-drawing canvas is capped at 4096 px a side for iOS; zoomed in, it was blurred / pixelated). */
function svgDetail(svg, srcW) {
  const vb = (svg.match(/viewBox="([-\d.e]+) ([-\d.e]+) ([\d.e]+) ([\d.e]+)"/) || []).slice(1, 5).map(Number);
  if (vb.length < 4 || !vb[2]) return null;
  const k = srcW / vb[2];                                            // canvas px per SVG unit
  let job = 0;
  return (x, y, w, h, pw, ph) => new Promise((ok) => {
    const my = ++job;
    const vx = vb[0] + x / k, vy = vb[1] + y / k, vw = w / k, vh = h / k;
    const head = svg.match(/^<svg[^>]*>/); if (!head) { ok(null); return; }
    const h2 = head[0].replace(/viewBox="[^"]*"/, `viewBox="${vx} ${vy} ${vw} ${vh}"`).replace(/ width="[\d.]+"/, ` width="${pw}"`).replace(/ height="[\d.]+"/, ` height="${ph}"`).replace(/ preserveAspectRatio="[^"]*"/, '') .replace(/^<svg /, '<svg preserveAspectRatio="none" ');
    const url = URL.createObjectURL(new Blob([h2 + svg.slice(head[0].length)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); if (my !== job) { ok(null); return; } const c = document.createElement('canvas'); c.width = pw; c.height = ph; const g = c.getContext('2d'); g.fillStyle = '#0F1217'; g.fillRect(0, 0, pw, ph); g.drawImage(img, 0, 0, pw, ph); ok({ c, x, y, w, h }); };
    img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
    img.src = url;
  });
}
/** Synoptic or racks drawn by the desktop app (VBS licence): same zoom view as the plans, PNG download. */
async function renderViews(main) {
  const V = (S.p && S.p._views) || {}, racks = Array.isArray(V.racks) ? V.racks : [];
  const syns = Array.isArray(V.syns) && V.syns.length ? V.syns : V.syn ? [V.syn] : [];   // several synoptics (one per room) since app 1.50.177
  const isSyn = S.extra === 'syn', r = isSyn ? null : racks[Math.min(S.rackI, racks.length - 1)];
  const sy = isSyn ? syns[Math.min(S.synI || 0, syns.length - 1)] : null;
  const svg = isSyn ? sy && sy.svg : r && r.svg;
  if (!svg) { S.extra = null; render(); return; }
  const key = (S.rec && S.rec.id || S.p.name) + '|' + (isSyn ? 'syn' + (S.synI || 0) : 'rack' + S.rackI) + '|' + svg.length;
  const wait = h('div', { class: 'note', style: { padding: '24px' } }, '…'); main.append(wait);
  let cv; try { cv = await svgCanvas(svg, key); } catch (_) { wait.textContent = t('loadErr'); return; }
  if (!main.isConnected || !S.extra) return;
  wait.remove();
  const tabs = !isSyn && racks.length > 1 ? h('div', { class: 'seg ptabs' }, racks.map((x, i) => h('button', { class: i === S.rackI ? 'on' : '', onclick: () => { S.rackI = i; render(); } }, x.name || `Rack ${i + 1}`)))
    : false && isSyn && syns.length > 1 ? h('div', { class: 'seg ptabs' }, syns.map((x, i) => h('button', { class: i === (S.synI || 0) ? 'on' : '', onclick: () => { S.synI = i; render(); } }, x.name || `${t('synTitle')} ${i + 1}`, x.rev ? h('span', { class: 'rev-tag' }, x.rev) : null))) : null;
  const name = (S.p.name || 'projet') + ' - ' + (isSyn ? t('synTitle') + (sy && sy.name ? ' - ' + sy.name : '') : (r.name || 'rack'));
  // device sheets (app 1.50.198+): tap a device on the synoptic
  const D = isSyn && sy && sy.devs && Array.isArray(sy.vb) ? sy.devs : null;
  const FV = isSyn && sy && sy.flowV && Array.isArray(sy.vb) && Array.isArray(sy.flowV.list) ? sy.flowV : null;   // app 1.50.366: video flows
  const k = D || FV ? cv.width / sy.vb[2] : 1;
  const toPx = (d) => ({ x: (d.x - sy.vb[0]) * k, y: (d.y - sy.vb[1]) * k, w: d.w * k, h: d.h * k });
  let cur = null;
  const onTap = D || FV ? (ix, iy) => {
    const fh = FV && (FV.tags || []).find((g) => { const r = toPx(g), m = 6 * k; return ix >= r.x - m && ix <= r.x + r.w + m && iy >= r.y - m && iy <= r.y + r.h + m; });
    if (fh) { cur = null; flowSheet(main, FV, fh.ids, goCable); return; }
    if (!D) return;
    const hit = D.list.find((d) => { const r = toPx(d); return ix >= r.x && ix <= r.x + r.w && iy >= r.y && iy <= r.y + r.h; });
    cur = hit || null; devSheet(main, cur, D.labels, () => { cur = null; }, goCable);
  } : null;
  // app 1.50.355: cable animation (output → input), as in the app — the paths come with the published synoptic
  const reduceM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ALL = isSyn && sy && Array.isArray(sy.flows) && Array.isArray(sy.vb) ? sy.flows.map((f) => { try { return { p: new Path2D(f.d), d: f.d, c: f.c, u: f.u, nd: !!f.nd }; } catch (_) { return null; } }).filter(Boolean) : [];
  const FL = !reduceM ? ALL.filter((f) => !f.nd) : null;
  const lit = (ctx) => {
    if (!hiPath) return false; const a = Math.max(0, 1 - (performance.now() - hiPath.t) / 3000); if (!a) { hiPath = null; return false; }
    const kk = cv.width / sy.vb[2]; ctx.save(); ctx.scale(kk, kk); ctx.translate(-sy.vb[0], -sy.vb[1]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = `rgba(79,139,255,${0.45 * a})`; ctx.lineWidth = 12; ctx.stroke(hiPath.f.p);
    ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 2.6; ctx.stroke(hiPath.f.p); ctx.restore(); return true;
  };
  const anim0 = FL && FL.length ? (ctx, s) => {
    const kk = cv.width / sy.vb[2], off = -((performance.now() % 900) / 900) * 20;
    ctx.save(); ctx.scale(kk, kk); ctx.translate(-sy.vb[0], -sy.vb[1]);
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.3; ctx.lineCap = 'butt'; ctx.setLineDash([3, 7]); ctx.lineDashOffset = off;
    if (FV && FV.tags && FV.tags.length) {                             // 0.9.38: no animation over the flow badges
      const cp = new Path2D(); cp.rect(sy.vb[0] - 1e4, sy.vb[1] - 1e4, sy.vb[2] + 2e4, sy.vb[3] + 2e4);
      for (const g of FV.tags) cp.rect(g.x - 2, g.y - 2, g.w + 4, g.h + 4);
      ctx.clip(cp, 'evenodd');
    }
    for (const f of FL) ctx.stroke(f.p);
    ctx.restore();
  } : null;
  const anim = ALL.length ? (ctx, s, off) => { if (anim0 && !off) anim0(ctx, s); return lit(ctx); } : null;
  // 0.9.34: « aller à » — a device, or both ends of a cable, framed on the drawing
  const byId = new Map(D ? D.list.filter((d) => d.id).map((d) => [d.id, d]) : []);
  const rectOf = (ds) => { const rs = ds.filter(Boolean).map(toPx); if (!rs.length) return null; const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y)), x1 = Math.max(...rs.map((r) => r.x + r.w)), y1 = Math.max(...rs.map((r) => r.y + r.h)); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
  const cableDevs = (L, i) => { const e = L && L.cables && L.cables.ends && L.cables.ends[i]; if (e) return e.map((id) => byId.get(id)); const row = (L && L.cables && L.cables.rows[i]) || []; return D ? D.list.filter((d) => row.some((c) => c && (c === d.tag || String(c).startsWith(d.tag + ' ')))) : []; };
  let api = null;
  const pathBox = (d) => { const n = String(d).match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi); if (!n || n.length < 2) return null; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let q = 0; q + 1 < n.length; q += 2) { const x = +n[q], y = +n[q + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x: (x0 - sy.vb[0]) * k, y: (y0 - sy.vb[1]) * k, w: (x1 - x0) * k, h: (y1 - y0) * k }; };
  let hiPath = null;
  const goRow = (kind, i, uid = null) => {
    if (!api || kind !== 'cables') return;
    const u = uid || (sy.lists && sy.lists.cables && sy.lists.cables.uids && sy.lists.cables.uids[i]), f = u && ALL.find((x) => x.u === u);
    if (uid && i < 0) i = sy.lists && sy.lists.cables && sy.lists.cables.uids ? sy.lists.cables.uids.indexOf(uid) : -1;
    if (f) {                                                           // 0.9.36: the cable itself, lit up, with both devices around it
      hiPath = { f, t: performance.now() };
      const rs = [pathBox(f.d), D ? rectOf(cableDevs(sy.lists, i)) : null].filter(Boolean);
      if (rs.length) { let x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y)), x1 = Math.max(...rs.map((r) => r.x + r.w)), y1 = Math.max(...rs.map((r) => r.y + r.h)); const m = 160 * k; if (x1 - x0 < m) { x0 -= (m - x1 + x0) / 2; x1 = x0 + m; } if (y1 - y0 < m) { y0 -= (m - y1 + y0) / 2; y1 = y0 + m; } api.focus({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, true); return; }
    }
    if (D && i >= 0) api.focus(rectOf(cableDevs(sy.lists, i)));
  };
  const goCable = (u) => goRow('cables', -1, u);
  // synoptic picker: ‹ name · indice · n / N ▾ › and the search button
  let nav = null;
  if (isSyn) {
    const n = syns.length, i0 = Math.min(S.synI || 0, n - 1), go = (i) => { S.synI = (i + n) % n; S.synPick = null; render(); };
    const ib = (lab, svgc, fn, cls = '') => { const b = h('button', { class: 'nb ' + cls, 'aria-label': lab, title: lab, onclick: fn }); b.innerHTML = svgc; return b; };
    const CH_L = '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>', CH_R = '<svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>', LOUPE = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
    const pick = h('button', { class: 'nb-pick', onclick: () => synPicker(main, syns, i0, go) },
      h('span', { class: 'nm' }, (sy && sy.name) || t('synTitle')), sy && sy.rev ? h('span', { class: 'rev-tag' }, sy.rev) : null, n > 1 ? h('span', { class: 'ct' }, `${i0 + 1} / ${n}`) : null);
    if (n > 1) { const ar = h('i', { class: 'dd' }); ar.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>'; pick.append(ar); }
    nav = { bar: h('div', { class: 'synnav' }, n > 1 ? ib(t('prevSyn'), CH_L, () => go(i0 - 1), 'ghost') : null, pick, n > 1 ? ib(t('nextSyn'), CH_R, () => go(i0 + 1), 'ghost') : null,
      ib(t('search'), LOUPE, () => synSearch(main, syns, i0, (j, kind, idx) => { if (j !== i0) { S.synI = j; S.pendingGo = { kind, idx }; render(); } else if (kind === 'dev') { api && api.focus(rectOf([D && D.list[idx]])); cur = D && D.list[idx]; if (cur) devSheet(main, cur, D.labels, () => { cur = null; }, goCable); } else goRow('cables', idx); }))) };
  }
  if (tabs) setTimeout(() => { const on = tabs.querySelector('button.on'); if (on && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2; }, 0);
  const nDir = ALL.filter((f) => !f.nd).length, animInfo = isSyn ? (!Array.isArray(sy && sy.flows) ? { why: 'animOld' } : !nDir ? { why: 'animNone' } : reduceM ? { why: 'animReduce' } : { n: nDir }) : null;
  api = zoomView(main, cv, { anim, animLoop: !!anim0, tabs, nav, animInfo, side: isSyn && sy && sy.lists ? synListsPanel(sy.lists, name, D ? goRow : null) : null, key, download: can('download') ? () => saveCanvas(cv, name, true) : null, onTap, mark: D ? () => (cur ? toPx(cur) : null) : null, detail: svgDetail(svg, cv.width) });
  if (S.pendingGo && api) { const g = S.pendingGo; S.pendingGo = null; setTimeout(() => { if (g.kind === 'dev' && D && D.list[g.idx]) { api.focus(rectOf([D.list[g.idx]])); cur = D.list[g.idx]; devSheet(main, cur, D.labels, () => { cur = null; }, goCable); } else if (g.kind === 'cables') goRow('cables', g.idx); }, 60); }
  if (D) { const tip = h('div', { class: 'dev-tip' }, t('devTip')); main.querySelector('.stagebox').append(tip); setTimeout(() => tip.classList.add('gone'), 4000); }   // 0.9.33: the hint fades away
  { const sd = main.querySelector('.side'); if (sd) sd.append(h('p', { class: 'note vver' }, `Viewer v${VERSION}`)); }
  // app 1.50.354: revision of the synoptic (indice, date, purpose)
  if (isSyn && sy && sy.rev) { const bx = main.querySelector('.stagebox'); if (bx) bx.append(h('div', { class: 'rev-badge' }, h('b', {}, t('revL') + ' ' + sy.rev), sy.revAt ? h('span', {}, ' · ' + sy.revAt) : null)); }
}
/** 0.9.34: list of the link's synoptics (name, indice, cables) — a sheet from the bottom. */
function synPicker(main, syns, cur, go) {
  const box = main.querySelector('.stagebox'); if (!box || syns.length < 2) return;
  const close = () => ov.remove();
  const ov = h('div', { class: 'pk-ov', onclick: (e) => { if (e.target === ov) close(); } },
    h('div', { class: 'pk' }, h('div', { class: 'pk-grab' }), h('div', { class: 'pk-hd' }, h('b', {}, t('synList')), h('small', {}, String(syns.length))),
      h('div', { class: 'pk-list' }, syns.map((x, i) => h('button', { class: 'pk-row' + (i === cur ? ' on' : ''), onclick: () => { close(); if (i !== cur) go(i); } },
        h('span', { class: 'pk-n' }, String(i + 1)), h('span', { class: 'pk-nm' }, x.name || `${t('synTitle')} ${i + 1}`),
        x.rev ? h('span', { class: 'rev-tag' }, x.rev) : null,
        h('span', { class: 'pk-c' }, x.lists && x.lists.cables ? t('cablesN', { n: x.lists.cables.rows.length }) : ''))))));
  box.append(ov);
}
/** 0.9.34: search a device, a cable (C-014) or a port in every synoptic of the link; a result frames it on the drawing. */
function synSearch(main, syns, cur, onPick) {
  const box = main.querySelector('.stagebox'); if (!box) return;
  const old = box.querySelector('.sr'); if (old) { old.remove(); return; }
  const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const inp = h('input', { type: 'search', placeholder: t('searchPh'), 'aria-label': t('search'), autocomplete: 'off', spellcheck: 'false' });
  const res = h('div', { class: 'sr-res' });
  const close = () => el.remove();
  const item = (code, title, sub, fn) => h('button', { class: 'sr-it', onclick: () => { close(); fn(); } }, h('span', { class: 'sr-ic' }, code), h('span', { class: 'sr-tx' }, h('b', {}, title), sub ? h('small', {}, sub) : null));
  const run = () => {
    const q = norm(inp.value.trim()); res.innerHTML = ''; if (q.length < 2) return;
    const here = [], cab = [], other = [];
    syns.forEach((x, j) => {
      const dl = (x.devs && x.devs.list) || [];
      dl.forEach((d, i) => { if (norm([d.tag, d.model, d.brand, d.cat, ...(d.links || []).map((l) => l.port)].join(' ')).includes(q)) (j === cur ? here : other).push(item((d.tag || '').slice(0, 4), `${d.tag} · ${d.model}`, j === cur ? [d.brand, d.cat].filter(Boolean).join(' · ') : (x.name || '') + (x.rev ? ' · ' + x.rev : ''), () => onPick(j, 'dev', i))); });
      const C = x.lists && x.lists.cables;
      if (C) C.rows.forEach((r, i) => { if (norm(r.join(' ')).includes(q)) (j === cur ? cab : other).push(item(String(r[0] || 'C').slice(0, 4), r.slice(0, 2).join(' · '), r.slice(2).filter(Boolean).join(' · '), () => onPick(j, 'cables', i))); });
    });
    const grp = (lab, list) => (list.length ? [h('div', { class: 'sr-g' }, lab), ...list.slice(0, 30)] : []);
    const all = [...grp(t('srDevs'), here), ...grp(t('srCables'), cab), ...grp(t('srOther'), other)];
    res.append(...(all.length ? all : [h('div', { class: 'sr-none' }, t('srNone'))]));
  };
  inp.addEventListener('input', run);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  const el = h('div', { class: 'sr' }, h('div', { class: 'sr-bar' }, h('label', { class: 'sr-f' }, inp), h('button', { class: 'sr-x', onclick: close }, t('cancel'))), res);
  box.append(el); setTimeout(() => inp.focus(), 30);
}
/** Sheet of the tapped device (bottom sheet on a phone, floating card on a tablet / computer). */
function devSheet(main, d, lb, onClose, onLink = null) {
  const box = main.querySelector('.stagebox'); if (!box) return;
  const old = box.querySelector('.dev-sheet'); if (old) old.remove();
  if (!d) return;
  const row = (k, v) => (v ? h('div', { class: 'ds-row' }, h('span', {}, k), h('b', {}, v)) : null);
  const specs = Array.isArray(d.specs) ? d.specs.filter((x) => x && x[1]) : [];
  const el = h('div', { class: 'dev-sheet' },
    h('div', { class: 'ds-head' }, h('div', {}, h('small', {}, [d.brand, d.cat].filter(Boolean).join(' · ')), h('h3', {}, `${d.tag} · ${d.model}`)),
      h('button', { class: 'ic', 'aria-label': '×', onclick: () => { el.remove(); onClose(); } }, '×')),
    d.pic ? h('div', { class: 'ds-pic' }, h('img', { src: d.pic, alt: d.model || '', loading: 'lazy' })) : null,   // 0.9.37: photo of the device
    row(lb.sn, d.sn), row(lb.rack, d.rack),
    specs.length ? h('div', { class: 'ds-sub' }, lb.specs || t('specs')) : null,
    ...specs.map(([k, v]) => (/^https?:\/\//.test(v) ? h('div', { class: 'ds-row' }, h('span', {}, k), h('a', { href: v, target: '_blank', rel: 'noopener' }, new URL(v).hostname)) : row(k, v))),
    d.notes ? h('div', { class: 'ds-notes' }, h('span', {}, lb.notes), h('p', {}, d.notes)) : null,
    h('div', { class: 'ds-sub' }, `${lb.links} · ${d.links.length}`),
    d.links.length ? h('div', { class: 'ds-links' }, d.links.map((x) => {
      const go = onLink && x.u ? () => { el.querySelectorAll('.ds-l.on').forEach((q) => q.classList.remove('on')); ln.classList.add('on'); onLink(x.u); } : null;
      const ln = h(go ? 'button' : 'div', { class: 'ds-l' + (go ? ' go' : ''), onclick: go, title: go ? t('linkGo') : null }, h('i', { style: `background:${x.color}` }), h('span', { class: 'ds-p' }, x.port), h('span', { class: 'ds-d' }, x.dir), h('span', { class: 'ds-o' }, x.other),
        h('small', {}, [x.ref, x.kind, x.len != null ? x.len + ' m' : ''].filter(Boolean).join(' · ')));
      return ln;
    })) : h('div', { class: 'ds-none' }, lb.none));
  box.append(el);
}
/** app 1.50.366: sheet of a video flow (or of every flow of a bundle) — picture, resolution, cables carrying it. */
function flowSheet(main, F, ids, onLink = null) {
  const box = main.querySelector('.stagebox'); if (!box) return;
  const old = box.querySelector('.dev-sheet'); if (old) old.remove();
  const L = (ids || []).map((id) => F.list.find((f) => f.id === id)).filter(Boolean); if (!L.length) return;
  const lb = F.labels || {}, kind = (f) => (lb.kind && lb.kind[f.kind]) || '';
  const parts = [];
  for (const f of L) {
    if (L.length > 1) parts.push(h('div', { class: 'ds-sub fl-h' }, h('i', { style: `background:${f.color}` }), `${f.name} · ${f.res}`));
    if (f.img) parts.push(h('div', { class: 'ds-pic' }, h('img', { src: f.img, alt: f.name, loading: 'lazy' })));
    parts.push(h('div', { class: 'ds-sub' }, `${lb.cables || 'Cables'} · ${f.cables.length}`));
    parts.push(h('div', { class: 'ds-links' }, f.cables.map((x) => {
      const go = onLink && x.u ? () => { el.querySelectorAll('.ds-l.on').forEach((q) => q.classList.remove('on')); ln.classList.add('on'); onLink(x.u); } : null;
      const ln = h(go ? 'button' : 'div', { class: 'ds-l' + (go ? ' go' : ''), onclick: go, title: go ? t('linkGo') : null }, h('i', { style: `background:${f.color}` }), h('span', { class: 'ds-p' }, x.from), h('span', { class: 'ds-d' }, '→ ' + x.to),
        x.own ? null : h('small', {}, lb.via || ''));
      return ln;
    })));
  }
  const one = L.length === 1 ? L[0] : null;
  const el = h('div', { class: 'dev-sheet fl-sheet' },
    h('div', { class: 'ds-head' }, h('div', {}, h('small', {}, one ? kind(one) : String(lb.bundle || '{n}').replace('{n}', L.length)), h('h3', {}, one ? `${one.name} · ${one.res}` : L.map((f) => f.name).join(' · '))),
      h('button', { class: 'ic', 'aria-label': '×', onclick: () => el.remove() }, '×')),
    ...parts);
  box.append(el);
}
/** Side panel of the synoptic (app 1.50.197+): cable list with totals per type, equipment list — CSV download when allowed. */
function synListsPanel(L, name, onRow = null) {
  const tabsDef = [['cables', L.labels.cables, L.cables], ['bom', L.labels.bom, L.bom]].filter(([, , d]) => d && d.rows.length);
  if (!tabsDef.length) return null;
  if (!tabsDef.some(([k]) => k === S.synList)) S.synList = tabsDef[0][0];
  const box = h('div', { class: 'side sl-side' });
  const table = (d, dot) => h('div', { class: 'sl-wrap' }, h('table', { class: 'sl-t' }, h('thead', {}, h('tr', {}, dot ? h('th') : null, d.head.map((x) => h('th', {}, x)))),
    h('tbody', {}, d.rows.map((r, i) => h('tr', { class: onRow && dot && d === L.cables ? 'go' : '', onclick: onRow && dot && d === L.cables ? () => { onRow('cables', i); if (window.innerWidth <= 860 && !matchMedia('(max-height: 500px) and (orientation: landscape)').matches) { const pl = box.closest('.plan'); if (pl) { pl.classList.remove('sh-full', 'sh-half'); pl.classList.add('sh-peek'); S.sheetSt = 'peek'; } } } : null }, dot ? h('td', {}, h('i', { class: 'sl-dot', style: `background:${(d.colors || [])[i] || '#888'}` })) : null, r.map((x) => h('td', {}, x)))))));
  const csv = (d) => '\ufeff' + [d.head, ...d.rows].map((r) => r.map((v) => (/[;"\r\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join(';')).join('\r\n') + '\r\n';
  const fill = () => {
    box.innerHTML = '';
    box.append(tabsDef.length > 1 ? h('div', { class: 'seg sl-tabs' }, tabsDef.map(([k, lb, d]) => h('button', { class: S.synList === k ? 'on' : '', onclick: () => { S.synList = k; fill(); } }, `${lb} · ${d.rows.length}`))) : h('h3', {}, tabsDef[0][1]));
    const d = S.synList === 'bom' ? L.bom : L.cables;
    if (onRow && S.synList !== 'bom') box.append(h('p', { class: 'note sl-hint' }, t('rowHint')));
    box.append(table(d, S.synList !== 'bom'));
    if (S.synList !== 'bom' && L.totals && L.totals.rows.length) box.append(h('h3', {}, L.labels.totals), table(L.totals, true));
    if (can('download')) box.append(h('button', { class: 'btn primary block dl', onclick: () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv(d)], { type: 'text/csv;charset=utf-8' })); a.download = `${name} - ${S.synList === 'bom' ? L.labels.bom : L.labels.cables}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } }, 'CSV (Excel)'));
  };
  fill();
  return box;
}
function renderOutputView(main) {
  const p = S.p, o = S.output;
  zoomView(main, renderOutput(p, o), { side: outputPanel(p, o), key: 'out|' + o.id, download: can('download') ? () => downloadOutput(p, o) : null });
}
/** Zoomable plan: pan / pinch / double tap / wheel, full screen, fit, download. src = full image, off screen (≤ 12 Mpx). */
function zoomView(main, src, { tabs = null, side, key, download, onTap = null, mark = null, detail = null, anim = null, nav = null, animInfo = null, animLoop = false }) {
  main.className = 'plan-mode';
  const box = h('div', { class: 'stagebox' });
  // what is shown: a canvas the size of the view, redrawn at each move (iOS cannot composite a huge scaled canvas)
  const cv = h('canvas', { class: 'view' });
  const ctx = cv.getContext('2d');
  const view = { s: 1, x: 0, y: 0 };
  let raf = 0;
  const W = () => box.clientWidth, H = () => box.clientHeight;
  const draw = () => {
    raf = 0;
    const dpr = Math.min(3, window.devicePixelRatio || 1), bw = W(), bh = H();
    if (cv.width !== Math.round(bw * dpr) || cv.height !== Math.round(bh * dpr)) { cv.width = Math.round(bw * dpr); cv.height = Math.round(bh * dpr); cv.style.width = bw + 'px'; cv.style.height = bh + 'px'; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0B0D10'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.x, dpr * view.y);
    ctx.imageSmoothingEnabled = view.s * dpr < 1.5; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0);
    if (hd && view.s * dpr > 1.05) { ctx.imageSmoothingEnabled = true; ctx.drawImage(hd.c, hd.x, hd.y, hd.w, hd.h); }   // 0.9.30: sharp part on screen (kept while moving, redone when it stops)
    if (anim && anim(ctx, view.s, animOff()) && !raf) raf = requestAnimationFrame(draw);   // true: a lit cable is fading                                       // app 1.50.355: moving dashes on the cables
    if (hiR) { const a = Math.max(0, 1 - (performance.now() - hiR.t) / 2600); if (a > 0) { ctx.lineWidth = 3 / view.s; ctx.strokeStyle = `rgba(79,139,255,${a})`; ctx.strokeRect(hiR.x - 8, hiR.y - 8, hiR.w + 16, hiR.h + 16); if (!raf) raf = requestAnimationFrame(draw); } else hiR = null; }   // 0.9.34: « aller à »
    const mk = mark && mark();
    if (mk) { ctx.lineWidth = 3 / view.s; ctx.strokeStyle = '#3AA0FF'; ctx.setLineDash([8 / view.s, 5 / view.s]); ctx.strokeRect(mk.x - 6, mk.y - 6, mk.w + 12, mk.h + 12); ctx.setLineDash([]); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1;
    ctx.strokeRect(view.x - 0.5, view.y - 0.5, src.width * view.s + 1, src.height * view.s + 1);
  };
  const clamp = () => {
    // the plan never leaves the screen: at least half of the view (or the whole plan when smaller) stays covered
    const bw = W(), bh = H(), w = src.width * view.s, hh = src.height * view.s;
    const mx = Math.min(w, bw) * 0.5, my = Math.min(hh, bh) * 0.5;
    view.x = Math.min(bw - mx, Math.max(mx - w, view.x));
    view.y = Math.min(bh - my, Math.max(my - hh, view.y));
  };
  // 0.9.30: when the drawing is magnified (more screen pixels than canvas pixels), the visible part is rendered again sharp
  let hd = null, hdT = 0;
  const wantHd = () => {
    clearTimeout(hdT); if (!detail) return;
    hdT = setTimeout(async () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1); if (view.s * dpr <= 1.05) { hd = null; return; }
      const x0 = Math.max(0, -view.x / view.s), y0 = Math.max(0, -view.y / view.s), x1 = Math.min(src.width, (W() - view.x) / view.s), y1 = Math.min(src.height, (H() - view.y) / view.s);
      if (x1 <= x0 || y1 <= y0) return;
      let pw = Math.round((x1 - x0) * view.s * dpr), ph = Math.round((y1 - y0) * view.s * dpr); const cap = Math.min(1, Math.sqrt(8e6 / (pw * ph))); pw = Math.max(1, Math.round(pw * cap)); ph = Math.max(1, Math.round(ph * cap));
      const s0 = view.s, r = await detail(x0, y0, x1 - x0, y1 - y0, pw, ph);
      if (r && Math.abs(view.s - s0) < 1e-9) { hd = { ...r, s: s0 }; if (!raf) raf = requestAnimationFrame(draw); }
    }, 180);
  };
  let hiR = null;
  const apply = () => { clamp(); if (!raf) raf = requestAnimationFrame(draw); wantHd(); };
  if (anim && animLoop) { let at = 0; const loop = (ts) => { if (!box.isConnected) return; if (!raf && ts - at > 33) { at = ts; draw(); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  const topOf = () => (document.body.classList.contains('fs') || !(tabs || nav) ? 16 : 64);
  const botOf = () => { const pl = box.parentElement; return pl && side && getComputedStyle(side).position === 'absolute' ? (pl.classList.contains('sh-peek') ? 84 : Math.min(side.offsetHeight + 12, H() * 0.6)) : 16; };   // only when the lists are a sheet (phone, portrait)   // 0.9.34: the sheet covers the bottom
  const fitScale = () => { const top = topOf(); return Math.min((W() - 32) / src.width, (H() - top - botOf()) / src.height); };
  const fit = () => {
    const top = topOf();
    view.s = fitScale(); view.x = (W() - src.width * view.s) / 2; view.y = top + (H() - top - botOf() - src.height * view.s) / 2;
    apply();
  };
  const zoomAt = (f, cx, cy) => {
    const ns = Math.min(fitScale() * 30, Math.max(fitScale() * 0.5, view.s * f));
    const r = ns / view.s; view.x = cx - (cx - view.x) * r; view.y = cy - (cy - view.y) * r; view.s = ns; apply();
  };
  // touch / mouse: one finger pans, two fingers pinch, double tap zooms in / back to fit, wheel zooms
  const pos = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const pts = new Map(); let last = null, lastTap = 0, down = null, tapT = 0;
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, .seg, .dev-sheet')) return;
    clearTimeout(tapT); down = pts.size ? null : { t: Date.now(), p: pos(e) };
    try { box.setPointerCapture(e.pointerId); } catch (_) { /* old Safari */ }
    const pt = pos(e); pts.set(e.pointerId, pt); last = null;
    if (pts.size === 1) {
      const now = Date.now();
      if (now - lastTap < 300) { if (view.s > fitScale() * 1.3) fit(); else zoomAt(3, pt[0], pt[1]); lastTap = 0; } else lastTap = now;
    }
  });
  box.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, pos(e));
    const a = [...pts.values()];
    const cur = a.length >= 2 ? { x: (a[0][0] + a[1][0]) / 2, y: (a[0][1] + a[1][1]) / 2, d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) } : { x: a[0][0], y: a[0][1], d: 0 };
    if (last && last.n === a.length) {
      view.x += cur.x - last.x; view.y += cur.y - last.y;
      if (a.length >= 2 && last.d > 0) zoomAt(cur.d / last.d, cur.x, cur.y); else apply();
    }
    last = { ...cur, n: a.length };
  });
  const up = (e) => {
    const was = pts.has(e.pointerId); pts.delete(e.pointerId); last = null;
    // a single short tap (not a pan, not a double tap): what is under the finger, in image pixels
    if (was && onTap && down && !pts.size && e.type === 'pointerup') {
      const pt = pos(e), d = down; down = null;
      if (Date.now() - d.t < 350 && Math.hypot(pt[0] - d.p[0], pt[1] - d.p[1]) < 8) tapT = setTimeout(() => { onTap((pt[0] - view.x) / view.s, (pt[1] - view.y) / view.s); apply(); }, 280);
    }
  };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('wheel', (e) => { e.preventDefault(); const pt = pos(e); zoomAt(Math.exp(-e.deltaY * 0.0015), pt[0], pt[1]); }, { passive: false });
  ['gesturestart', 'gesturechange'].forEach((ev) => box.addEventListener(ev, (e) => e.preventDefault()));   // Safari: no page zoom
  const toggleFs = () => {
    const on = !document.body.classList.contains('fs');
    document.body.classList.toggle('fs', on);
    try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (_) { /* iPhone: CSS full screen only */ }
    fsBtn.innerHTML = on ? ICON_SHRINK : ICON_EXPAND;
    requestAnimationFrame(() => requestAnimationFrame(fit));
  };
  const fsBtn = h('button', { class: 'ic', title: t('full'), onclick: toggleFs }); fsBtn.innerHTML = document.body.classList.contains('fs') ? ICON_SHRINK : ICON_EXPAND;
  const dlBtn = download ? h('button', { class: 'ic', title: t('download'), 'aria-label': t('download'), onclick: download }) : null; if (dlBtn) dlBtn.innerHTML = ICON_DOWNLOAD;
  // 0.9.34: one translucent pill (− Tout + ⋯); download and full screen in the ⋯ menu
  const menu = h('div', { class: 'zp-menu', hidden: true },
    download ? h('button', { onclick: () => { menu.hidden = true; download(); } }, icoEl(ICON_DOWNLOAD), t('download')) : null,
    h('button', { onclick: () => { menu.hidden = true; toggleFs(); } }, icoEl(ICON_EXPAND), t('full')),
    animInfo ? h('button', { class: 'zp-anim', disabled: animInfo.why ? true : null, onclick: () => { const off = !animOff(); try { localStorage.setItem('p2pv.animOff', off ? '1' : '0'); } catch (_) { /* private mode */ } menu.hidden = true; apply(); } },
      h('i', {}, animOff() || animInfo.why ? '○' : '●'), h('span', {}, t('animL'), h('small', {}, animInfo.why ? t(animInfo.why) : t('animN', { n: animInfo.n })))) : null);
  const pill = h('div', { class: 'zpill' },
    h('button', { 'aria-label': '−', onclick: () => zoomAt(1 / 1.6, W() / 2, H() / 2) }, '−'),
    h('button', { class: 'zp-fit', title: t('fit'), onclick: fit }, t('all')),
    h('button', { 'aria-label': '+', onclick: () => zoomAt(1.6, W() / 2, H() / 2) }, '+'),
    h('span', { class: 'zp-sep' }),
    h('button', { 'aria-label': t('more'), onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; } }, '⋯'), menu);
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; }, { capture: true });
  box.append(...[cv, nav ? nav.bar : null, tabs].filter(Boolean), pill);
  // phone: the side panel is a sheet pulled up from the bottom (peek → half → full); landscape: a panel that folds away
  let sideTgl = null;
  if (side) {
    const grab = h('button', { class: 'sheet-grab', 'aria-label': t('lists') }, h('span'));
    side.prepend(grab);
    const plan0 = () => box.parentElement;
    const setSh = (st) => { const pl = plan0(); if (!pl) return; const atFit = Math.abs(view.s - fitScale()) < fitScale() * 0.05; pl.classList.remove('sh-peek', 'sh-half', 'sh-full'); pl.classList.add('sh-' + st); S.sheetSt = st; if (atFit) setTimeout(fit, 280); };   // the drawing stays in the visible part when it was fitted
    grab.addEventListener('click', () => { const st = S.sheetSt || 'peek'; setSh(st === 'peek' ? 'half' : st === 'half' ? 'full' : 'peek'); });
    let y0 = null;
    grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; });
    grab.addEventListener('pointerup', (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; if (Math.abs(dy) < 24) return; e.preventDefault(); const st = S.sheetSt || 'peek'; setSh(dy < 0 ? (st === 'peek' ? 'half' : 'full') : (st === 'full' ? 'half' : 'peek')); grab.dataset.skip = '1'; setTimeout(() => delete grab.dataset.skip, 50); });
    grab.addEventListener('click', (e) => { if (grab.dataset.skip) e.stopImmediatePropagation(); }, true);
    side.addEventListener('click', (e) => { if ((S.sheetSt || 'peek') === 'peek' && e.target.closest('.seg button')) setSh('half'); });
    sideTgl = h('button', { class: 'side-tgl', 'aria-label': t('lists'), onclick: () => { const pl = plan0(); pl.classList.toggle('side-off'); let w0 = 0; try { w0 = +localStorage.getItem('p2pv.sideW') || 0; } catch (_) { /* private mode */ } pl.style.gridTemplateColumns = pl.classList.contains('side-off') ? 'minmax(0, 1fr) 0' : w0 ? `minmax(0, 1fr) ${w0}px` : ''; sideTgl.textContent = pl.classList.contains('side-off') ? '‹' : '›'; requestAnimationFrame(() => requestAnimationFrame(fit)); } }, '›');
    box.append(sideTgl);
    // 0.9.36: the side panel is as wide as wanted — drag its edge (computer, tablet, landscape)
    const rs = h('div', { class: 'side-rs', title: t('sideW') });
    const setW = (w) => { const pl = plan0(); if (!pl) return; w = Math.max(280, Math.min(Math.round(window.innerWidth * 0.7), w)); pl.style.gridTemplateColumns = `minmax(0, 1fr) ${w}px`; return w; };
    rs.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); try { rs.setPointerCapture(e.pointerId); } catch (_) { /* old Safari */ }
      const x0 = e.clientX, w0 = side.getBoundingClientRect().width; let w = w0;
      const mv = (ev) => { w = setW(w0 + x0 - ev.clientX); };
      const end = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', end); try { localStorage.setItem('p2pv.sideW', String(w)); } catch (_) { /* private mode */ } fit(); };
      rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', end);
    });
    box.append(rs);
    requestAnimationFrame(() => { let w0 = 0; try { w0 = +localStorage.getItem('p2pv.sideW') || 0; } catch (_) { /* private mode */ } if (w0 && getComputedStyle(rs).display !== 'none') { setW(w0); fit(); } });
  }
  main.append(h('div', { class: 'plan' + (side ? ' sheet sh-' + (S.sheetSt || 'peek') : ' noside') }, box, side));
  const pvKey = key;
  S.pv = S.pv || {};
  const savedPv = S.pv[pvKey];
  const keep = () => { S.pv[pvKey] = { ...view }; };
  box.addEventListener('pointerup', keep); box.addEventListener('wheel', keep); box.addEventListener('click', keep);
  requestAnimationFrame(() => { if (savedPv && savedPv.w === W() && savedPv.h === H()) { Object.assign(view, savedPv); apply(); } else fit(); view.w = W(); view.h = H(); });
  window.onresize = () => requestAnimationFrame(() => { fit(); view.w = W(); view.h = H(); });
  // 0.9.34: « aller à » — frame a rectangle of the image (canvas pixels), highlighted a moment
  const focus = (r, noBox = false) => {
    if (!r) return;
    const top = topOf(), bot = botOf(), aw = W() - 48, ah = H() - top - bot - 32;
    const ns = Math.min(fitScale() * 30, Math.max(fitScale(), Math.min(Math.max(aw, 80) / Math.max(r.w, 1), Math.max(ah, 80) / Math.max(r.h, 1)) * 0.8));
    view.s = ns; view.x = W() / 2 - (r.x + r.w / 2) * ns; view.y = top + 16 + ah / 2 - (r.y + r.h / 2) * ns;
    hiR = noBox ? null : { ...r, t: performance.now() }; apply(); keep();
  };
  return { focus };
}
const animOff = () => { try { return localStorage.getItem('p2pv.animOff') === '1'; } catch (_) { return false; } };
const icoEl = (x) => { const i = h('i'); i.innerHTML = x; return i; };
const ICON_EXPAND = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ICON_DOWNLOAD = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M4 19h16"/></svg>';
const ICON_SHRINK = '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

// ------------------------------------------------------------------ 3D stage (same engine as the desktop app, read only)
const ST = { stage: null, canvas: null, loading: null, synced: null, seq: null, R: null };
const hooks = {
  getProject: () => S.p, renderer: null, getSelection: () => new Set(), select: () => {}, edit: () => {}, commit: () => {},
  getNdiFrame: () => null, ndiKeep: () => {}, onCamera: () => {}, contextMenu: () => {},
  getProjSel: () => null, getPersonSel: () => null, selectProjector: () => {}, selectPerson: () => {}, onProjection: () => {},
  onModelLoaded: () => {}, onModelError: () => {},
  // contents played on the screens (v1.50.157): 'med:<id>' as the composition input, like the app's test media
  getVideo: (id, key) => ((key || '').startsWith('med:') ? ((MDA.els.get(key.slice(4)) || {}).el || null) : null),
  liveGen: (key) => ((key || '').startsWith('med:') ? ((MDA.els.get(key.slice(4)) || {}).gen || 0) : 0),
  renderMode: () => (mdPlaying() ? 'busy' : 'full')
};

// ------------------------------------------------------------------ contents played on the screens (v1.50.159)
// A content = several media played together, each screen showing a zone of one of them (feed mapping made in the app;
// locked here). Sources: the layout in p._contents; the files decrypted by the HTML loader (__P2P_MEDIA) or by the Viewer
// (p._mediaUrls), or inline (link: base64). 1.50.157 presentations (one composition-sized file each) still play.
// Creator mode (_present.creator): the recipient replaces each media by a file of their own, or makes a new content on the
// same template — the files stay on the device, the mapping cannot be changed.
const MDA = { list: [], cur: -1, els: new Map(), p: null, err: null, local: new Map(), box: null, clock: new MediaClock(), playing: true };
/** Every media of the content on one clock (v1.50.161): same frame everywhere, looping together. */
function mdSync() { const items = [...MDA.els.values()].filter((e) => e.el && e.kind === 'video').map((e) => ({ ctl: e.player || e.el, fps: e.fps })); if (!items.length) return; MDA.clock.play(MDA.playing); syncMedia(MDA.clock, items); }
setInterval(mdSync, 100);
const mdVideos = () => [...MDA.els.values()].filter((e) => e.el && e.kind === 'video');
const ctl = (e) => e.player || e.el;
const mdPlaying = () => MDA.playing && mdVideos().length > 0;
const mdCreator = () => !!(S.p && S.p._present && S.p._present.creator);
function mediaList(p) {
  if (MDA.p === p) return MDA.list;
  for (const c of MDA.list) for (const L of c.layers) if (L.own && L.url) URL.revokeObjectURL(L.url);
  mediaStop(); MDA.p = p; MDA.cur = -1; MDA.local = new Map();
  const urls = new Map(((p._mediaUrls || (Array.isArray(globalThis.__P2P_MEDIA) && PRESENT ? globalThis.__P2P_MEDIA : null)) || []).map((m) => [m.id, m]));
  const blobOf = (d, mime) => { try { return URL.createObjectURL(new Blob([SHR.unb64u(d)], { type: mime })); } catch (_) { return null; } };
  if (Array.isArray(p._contents) && p._contents.length) {
    MDA.list = p._contents.map((c) => ({ id: c.id, name: c.name, note: c.note, map: c.map || {},
      layers: c.layers.map((L) => { const u = urls.get(L.id); return { id: L.id, name: L.name, w: L.w, h: L.h, kind: L.kind, tpl: L.tpl || null, tplName: L.tplName || '', url: u ? u.url : L.data ? blobOf(L.data, L.mime) : null, own: !u && !!L.data }; }) }));
  } else {   // 1.50.157: one file per content, placed like the app's test media (composition / one screen)
    const old = urls.size ? [...urls.values()] : (p._media || []).map((m) => ({ ...m, url: blobOf(m.data, m.mime), own: true }));
    MDA.list = old.filter((m) => m.url && m.kind !== 'file' && !String(m.id).startsWith('gfx:')).map((m) =>   // v0.9.39: designers' files are downloads, not contents
      ({ id: m.id, name: m.name, note: m.note, map: null, legacy: true, layers: [{ id: m.id, name: m.name, w: 0, h: 0, kind: m.kind, url: m.url, own: !!m.own }] }));
  }
  if (mdCreator()) crRestore(p).catch(() => {});   // v0.9.41: the recipient's contents from the last opening
  return MDA.list;
}
function mediaStop() {
  for (const e of MDA.els.values()) if (e.el && e.kind === 'video') { try { if (e.player) e.player.destroy(); else { e.el.pause(); e.el.removeAttribute('src'); e.el.load(); e.el.remove(); } } catch (_) { /* gone */ } }
  MDA.els = new Map();
  if (MDA.p && MDA.p.stage) MDA.p.stage.video = {};
}
function vhost() { let d = document.getElementById('p2p-vhost'); if (!d) { d = document.createElement('div'); d.id = 'p2p-vhost'; d.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1'; document.body.append(d); } return d; }
const kindOf = (f) => (/^video\//.test(f.type) || /\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name) ? 'video' : 'image');
function loadEl(url, kind) {
  const el = kind === 'video' ? Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: url }) : Object.assign(new Image(), { src: url });
  if (kind === 'video') { el.setAttribute('playsinline', ''); el.disableRemotePlayback = true; vhost().append(el); }   // in the page: not throttled
  return new Promise((res, rej) => { if (kind === 'video') { el.onloadeddata = () => res(el); el.onerror = () => rej(new Error('video')); } else { el.onload = () => res(el); el.onerror = () => rej(new Error('image')); } });
}
/** Legacy content (no mapping): composition-sized → every screen on its place; screen-sized → that screen; else stretched on the composition. */
function legacyMap(p, L) {
  const map = {}, c = p.composition, ct = { map };
  M.autoMapLayer(p, ct, L);
  if (!Object.keys(map).length) for (const s of p.surfaces) if (s.visible !== false && !s.noComp) { const z = M.compZoneOf(s), kx = L.w / c.w, ky = L.h / c.h; map[s.id] = { layer: L.id, x: z.x * kx, y: z.y * ky, w: z.w * kx, h: z.h * ky, rot: z.rot, flip: z.flip }; }
  return map;
}
async function mediaSelect(i) {
  const p = S.p, ct = MDA.list[i];
  mediaStop(); MDA.cur = ct ? i : -1; MDA.err = null;
  const tok = MDA.tok = (MDA.tok || 0) + 1;            // a newer call wins (several selects in a row)
  if (ct) {
    const errs = [];
    await Promise.all(ct.layers.map(async (L) => {
      const loc = MDA.local.get(L.id), url = loc ? loc.url : L.url;
      if (!url && !(loc && loc.mjpeg)) return;
      try {
        if (loc && loc.mjpeg) {           // Pixel2Pixel creator window: Motion-JPEG proxy (no H.264 encoder on that computer)
          const { MjpegPlayer } = await import('./js/mjpeg.js');
          const e = { kind: 'video', w: loc.mjpeg.srcW, h: loc.mjpeg.srcH, gen: 0 };
          e.player = new MjpegPlayer(loc.mjpeg.buf, { fps: loc.mjpeg.fps, w: loc.mjpeg.w, h: loc.mjpeg.h, onFrame: () => { e.gen++; } });
          await e.player.ready(); e.el = e.player.canvas;
          if (MDA.tok !== tok) { e.player.destroy(); return; }
          if (!L.w) { L.w = e.w; L.h = e.h; }
          MDA.els.set(L.id, e); return;
        }
        const el = await loadEl(url, loc ? loc.kind : L.kind);
        if (MDA.tok !== tok) { if (el.pause) { el.pause(); el.remove(); } return; }
        const w = (loc && loc.srcW) || el.videoWidth || el.naturalWidth, hh = (loc && loc.srcH) || el.videoHeight || el.naturalHeight;
        if (!L.w) { L.w = w; L.h = hh; }
        MDA.els.set(L.id, { el, kind: loc ? loc.kind : L.kind, w, h: hh });
      } catch (_) { errs.push(loc ? loc.name : L.name); }
    }));
    if (MDA.tok !== tok) return;
    if (ct.legacy && !ct.map) ct.map = legacyMap(p, ct.layers[0]);
    MDA.clock.reset(); MDA.playing = true;
    for (const e of mdVideos()) { ctl(e).loop = false; ctl(e).currentTime = 0; }
    mdSync();
    p.stage.video = { contents: [{ id: ct.id, layers: ct.layers.map((L) => ({ id: L.id, w: L.w, h: L.h })), map: ct.map }], content: ct.id };   // same mapping engine as the app
    if (errs.length) MDA.err = t('mdErr') + ' — ' + errs.join(', ');
  }
  if (ST.R) ST.R.invalidate && ST.R.invalidate();
  if (ST.stage) { ST.stage.poke(); ST.stage.sync(); }
  mediaUi();
}
function mdTime() { return MDA.clock.time(); }
function mdDuration() { return Math.max(0, ...mdVideos().map((e) => ctl(e).duration || 0).filter(Number.isFinite)); }
function mdPlay(on) { MDA.playing = on; MDA.clock.play(on); mdSync(); if (ST.stage) ST.stage.poke(); }
function mdSeek(x) { MDA.clock.seek(x); for (const e of mdVideos()) { const d = ctl(e).duration || 0; if (d) ctl(e).currentTime = Math.min(x, d - 0.04); } mdSync(); if (ST.stage) ST.stage.poke(); }
/** Creator mode: one media of the content replaced by a local file (session only, never sent anywhere). */
async function mdReplaceNative(ct, L) {   // inside Pixel2Pixel (creator window): any codec, through the app's proxies
  const C = window.p2pCreator, f = await C.pick(); if (!f) return;
  MDA.prog = { id: L.id, p: null }; MDA.err = null; mediaUi();
  try {
    let src = f.path, loc = { name: f.name, kind: f.kind };
    if (f.kind === 'video') {
      const pr = await C.probe(f.path);
      if (pr && pr.ok && !pr.playable) {
        const px = await C.proxy({ id: 'cr' + Date.now(), file: f.path, maxW: L.w || pr.w }, (q) => { MDA.prog = { id: L.id, p: q }; mediaUi(); });
        if (!px || !px.ok) throw new Error((px && px.err) || 'proxy');
        src = px.path; loc.srcW = px.srcW; loc.srcH = px.srcH;
        if (px.kind === 'mjpeg') loc.mjpeg = { buf: await C.read(src), fps: px.fps, w: px.w, h: px.h, srcW: px.srcW, srcH: px.srcH };
      }
    }
    if (!loc.mjpeg) { const buf = await C.read(src); loc.url = URL.createObjectURL(new Blob([buf], { type: f.kind === 'video' ? 'video/mp4' : '' })); }
    const prev = MDA.local.get(L.id); if (prev && prev.url) URL.revokeObjectURL(prev.url);
    MDA.local.set(L.id, loc);
    if (ct.custom) { let blob = null; if (loc.url) { try { blob = await (await fetch(loc.url)).blob(); } catch (_) { /* */ } } crSaveFile(L.id, loc, blob); }
  } catch (e) { MDA.err = t('mdErr') + ' — ' + f.name + ' (' + (e.message || e) + ')'; }
  MDA.prog = null;
  mediaSelect(MDA.list.indexOf(ct));
}
function mdReplace(ct, L) {
  if (window.p2pCreator) { mdReplaceNative(ct, L); return; }
  const inp = h('input', { type: 'file', accept: 'video/mp4,video/webm,video/quicktime,image/*' });
  inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const prev = MDA.local.get(L.id); if (prev) URL.revokeObjectURL(prev.url);
    const loc = { url: URL.createObjectURL(f), name: f.name, kind: kindOf(f) };
    MDA.local.set(L.id, loc);
    mediaSelect(MDA.list.indexOf(ct));
    if (ct.custom) crSaveFile(L.id, loc, f);   // v0.9.41: kept for the next opening
  });
  inp.click();
}
function mdRestore(ct, L) { const prev = MDA.local.get(L.id); if (prev) URL.revokeObjectURL(prev.url); MDA.local.delete(L.id); CRS.delFile(L.id); mediaSelect(MDA.list.indexOf(ct)); }
const layoutMedias = (p) => ((p && p.contents) || []).filter((m) => Array.isArray(m.zones) && m.zones.length && m.w && m.h);
/** v0.9.41: a new content of the recipient on the Content Layout: one layer (one file) per layout media, each mapped as
 *  its layout, all in the same content — the videos play in sync, as the project's contents do. */
function mdNewFromLayouts(lays) {
  const n = MDA.list.filter((c) => c.custom).length + 1, id = 'mine' + Date.now();
  const layers = lays.map((md, k) => ({ id: `${id}_l${k}`, name: md.name, w: md.w, h: md.h, kind: 'image', tpl: null, tplName: '', url: null, cl: md.id }));
  const nc = { id, name: t('mdMine', { n }), note: '', custom: true, map: {}, layers };
  for (const [sid, z] of Object.entries(M.contentMapOf(S.p, { layers: layers.map((L) => ({ id: L.id, cl: L.cl, w: L.w, h: L.h })), map: {} }))) nc.map[sid] = { layer: z.layer, x: z.x, y: z.y, w: z.w, h: z.h, rot: z.rot || 0, flip: !!z.flip };
  for (const L of layers) delete L.cl;
  if (!Object.keys(nc.map).length) { toast(t('mdNoZone'), 'err'); return; }
  MDA.list.push(nc);
  for (const L of nc.layers) mdChartSet(nc, L);
  MDA.edit = nc.id;   // a new content opens on its media to choose
  mediaSelect(MDA.list.length - 1);
  crSave();
}
/** v0.9.41: delete one of the recipient's contents (and its stored files). */
function mdDelete(ct) {
  for (const L of ct.layers) { const loc = MDA.local.get(L.id); if (loc && loc.url && !loc.chart) URL.revokeObjectURL(loc.url); MDA.local.delete(L.id); CRS.delFile(L.id); }
  const i = MDA.list.indexOf(ct); if (i >= 0) MDA.list.splice(i, 1);
  mediaSelect(-1); crSave();
}
// ------------------------------------------------------------------ v0.9.41: the recipient's contents kept on this computer
// The presentation is a file: what the creator adds (contents + chosen files) is kept in this browser (IndexedDB), keyed
// by the presentation, and comes back when the file is opened again. Files are copied in the browser's storage.
const CRS = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => { try { const r = indexedDB.open('p2p-creator', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const x = db.transaction('kv', mode); const out = fn(x.objectStore('kv')); x.oncomplete = () => res(out && out.result); x.onerror = () => rej(x.error); x.onabort = () => rej(x.error || new Error('abort')); }); };
  const key = () => { const p = S.p, pr = (p && p._present) || {}; return 'pr:' + [p && (p.id || p.name), pr.title, pr.date].join('|'); };
  return {
    key,
    get: async (id) => { try { return await tx('readonly', (st) => st.get(id)); } catch (_) { return null; } },
    put: async (rec) => tx('readwrite', (st) => st.put(rec)),
    delFile: async (lid) => { try { await tx('readwrite', (st) => st.delete(key() + ':f:' + lid)); } catch (_) { /* */ } }
  };
})();
async function crSave() {
  if (!S.p || !S.p._present) return;
  const list = MDA.list.filter((c) => c.custom).map((c) => ({ id: c.id, name: c.name, note: c.note, map: c.map, layers: c.layers.map(({ url, own, ...L }) => L) }));
  try { await CRS.put({ id: CRS.key(), at: Date.now(), list }); } catch (_) { /* private mode: not kept */ }
}
async function crSaveFile(lid, loc, blob) {
  try {
    const { url, ...meta } = loc;
    await CRS.put({ id: CRS.key() + ':f:' + lid, meta, blob: blob || null });
  } catch (e) { toast(t('crFull'), 'err'); }
}
async function crRestore(p) {
  const rec = await CRS.get(CRS.key()); if (!rec || !Array.isArray(rec.list) || !rec.list.length || MDA.p !== p) return;
  for (const c of rec.list) {
    if (MDA.list.some((x) => x.id === c.id)) continue;
    MDA.list.push({ ...c, custom: true, layers: c.layers.map((L) => ({ ...L, url: null })) });
    for (const L of c.layers) {
      const f = await CRS.get(CRS.key() + ':f:' + L.id);
      if (f && (f.blob || (f.meta && f.meta.mjpeg))) MDA.local.set(L.id, { ...f.meta, ...(f.blob ? { url: URL.createObjectURL(f.blob) } : {}) });
      else mdChartSet(MDA.list[MDA.list.length - 1], L);
    }
  }
  toast(t('crBack', { n: rec.list.length }), 'ok');
  mediaUi();
}
function mdNewFromTemplate(ct) {
  const n = MDA.list.filter((c) => c.custom).length + 1;
  const nc = { id: 'mine' + Date.now(), name: t('mdMine', { n }), note: '', custom: true, map: {}, layers: [] };
  for (const L of ct.layers) { const id = L.id + '_m' + n; nc.layers.push({ id, name: L.name, w: L.w, h: L.h, kind: L.kind, tpl: L.tpl || null, tplName: L.tplName || '', url: null }); }
  const ren = new Map(ct.layers.map((L, k) => [L.id, nc.layers[k].id]));
  for (const [sid, m] of Object.entries(ct.map || {})) nc.map[sid] = { ...m, layer: ren.get(m.layer) };
  MDA.list.push(nc);
  for (const L of nc.layers) mdChartSet(nc, L);   // starts on the alignment charts: the zones show where each file goes
  mediaSelect(MDA.list.length - 1);
  crSave();
}
/**
 * Alignment chart of a media (v1.50.169): at the media's size, every screen's zone drawn (colour, name, size, an arrow to
 * the top of the screen), a 10 % grid and the media's frame — played as that media, it shows how the file will land.
 */
const CHART_COLORS = ['#4F8BFF', '#F2994A', '#27AE60', '#EB5757', '#BB6BD9', '#2D9CDB', '#F2C94C', '#6FCF97', '#FF7EB6', '#9B51E0'];
function chartCanvas(ct, L) {
  const p = S.p, W = L.w || 1920, H = L.h || 1080, k = Math.min(1, 4096 / W, 4096 / H);
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d'); g.scale(k, k);
  g.fillStyle = '#15181d'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = Math.max(1, W / 1500);
  for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(W * i / 10, 0); g.lineTo(W * i / 10, H); g.moveTo(0, H * i / 10); g.lineTo(W, H * i / 10); g.stroke(); }
  const fs = Math.max(18, Math.min(W, H) / 18);
  p.surfaces.forEach((s, i) => {
    const m = (ct.map || {})[s.id]; if (!m || m.layer !== L.id) return;
    const col = CHART_COLORS[i % CHART_COLORS.length];
    g.fillStyle = col + '55'; g.fillRect(m.x, m.y, m.w, m.h);
    g.strokeStyle = col; g.lineWidth = Math.max(3, fs / 6); g.strokeRect(m.x, m.y, m.w, m.h);
    // the screen's top, as seen on the screen (zone turned / mirrored)
    g.save(); g.translate(m.x + m.w / 2, m.y + m.h / 2); g.rotate((m.rot || 0) * Math.PI / 180); if (m.flip) g.scale(-1, 1);
    const sw = ((m.rot || 0) / 90) % 2 === 1, zw = sw ? m.h : m.w, zh = sw ? m.w : m.h, f = Math.min(fs, zw / 8, zh / 5);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${f}px Geist, Helvetica, Arial, sans-serif`; g.fillText(s.name, 0, -f * 0.2);
    g.font = `500 ${f * 0.55}px Geist, Helvetica, Arial, sans-serif`; g.fillText(`${Math.round(m.w)} × ${Math.round(m.h)} px`, 0, f * 0.75);
    g.beginPath(); g.moveTo(0, -zh / 2 + f * 0.3); g.lineTo(-f * 0.45, -zh / 2 + f * 1.0); g.lineTo(f * 0.45, -zh / 2 + f * 1.0); g.closePath(); g.fill();   // ▲ top of the screen
    g.restore();
  });
  g.strokeStyle = '#d23845'; g.lineWidth = Math.max(4, W / 600); g.strokeRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 ${fs * 0.6}px Geist, Helvetica, Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillText(`${L.name} · ${W} × ${H} px`, fs * 0.4, fs * 0.3);
  return c;
}
function mdChartSet(ct, L) {
  const prev = MDA.local.get(L.id); if (prev && prev.url) URL.revokeObjectURL(prev.url);
  const c = chartCanvas(ct, L);
  const url = c.toDataURL('image/png');
  MDA.local.set(L.id, { url, name: t('mdChart'), kind: 'image', chart: true });
}
function mdChart(ct, L) { mdChartSet(ct, L); mediaSelect(MDA.list.indexOf(ct)); }
/**
 * Layout of a media (v1.50.171): the media's picture — its Content Layout as exported (L.tpl) or the drawn chart — with every
 * screen's zone and a table of coordinates (media pixels, origin top left): the creators know where each screen sits.
 */
function mdLayoutView(ct, L) {
  const p = S.p, W = L.w || 1920, H = L.h || 1080;
  const zones = p.surfaces.map((s, i) => ({ s, i, m: (ct.map || {})[s.id] })).filter((z) => z.m && z.m.layer === L.id && !z.m.off);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'clvsvg'); svg.setAttribute('preserveAspectRatio', 'none');
  const rects = zones.map((z) => { const r = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x: z.m.x, y: z.m.y, width: z.m.w, height: z.m.h })) r.setAttribute(k, v); r.style.setProperty('--c', CHART_COLORS[z.i % CHART_COLORS.length]); svg.append(r); return r; });
  const img = h('img', { class: 'clvimg', alt: '', src: L.tpl || chartCanvas(ct, L).toDataURL('image/png') });
  const rows = [];
  const hi = (k) => { rects.forEach((r, j) => r.classList.toggle('on', j === k)); rows.forEach((r, j) => r.classList.toggle('on', j === k)); };
  const n = (x) => String(Math.round(x));
  const tb = h('table', { class: 'clvtab' },
    h('thead', {}, h('tr', {}, ['clvScreen', 'X', 'Y', 'clvSize', 'clvRot', 'clvFlip', 'clvScale'].map((k) => h('th', {}, k.length > 1 ? t(k) : k)))),
    h('tbody', {}, zones.map((z, k) => {
      const sw = ((z.m.rot || 0) / 90) % 2 === 1, sc = (sw ? z.m.h : z.m.w) / (z.s.w || 1);
      const tr = h('tr', { onmouseenter: () => hi(k), onclick: () => hi(k) },
        h('td', {}, h('i', { class: 'clvdot', style: `background:${CHART_COLORS[z.i % CHART_COLORS.length]}` }), z.s.name, h('small', {}, ` ${z.s.w} × ${z.s.h} px`)),
        h('td', {}, n(z.m.x)), h('td', {}, n(z.m.y)), h('td', {}, `${n(z.m.w)} × ${n(z.m.h)}`), h('td', {}, `${n(z.m.rot || 0)}°`), h('td', {}, z.m.flip ? t('clvYes') : '—'), h('td', {}, `${Math.round(sc * 1000) / 10} %`));
      rows.push(tr); return tr;
    })));
  const close = () => { ov.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const ov = h('div', { class: 'modal-ov', onclick: (e) => { if (e.target === ov) close(); } },
    h('div', { class: 'modal clv' },
      h('div', { class: 'clvhead' }, h('div', {}, h('h3', {}, L.tpl ? t('mdChartCl', { n: L.tplName || L.name }) : L.name), h('div', { class: 'note' }, `${L.name} · ${W} × ${H} px · ${t('clvNote')}`)),
        h('button', { class: 'btn mdpp', onclick: close }, '✕')),
      h('div', { class: 'clvfig', style: `aspect-ratio:${W} / ${H}` }, img, svg),
      zones.length ? h('div', { style: 'overflow-x:auto' }, tb) : h('div', { class: 'note' }, t('clvNone'))));
  document.addEventListener('keydown', esc);
  document.body.append(ov);
}
const fmtT = (x) => { x = Math.max(0, x || 0); const m = Math.floor(x / 60), s2 = x - m * 60; return `${m}:${s2 < 10 ? '0' : ''}${s2.toFixed(1)}`; };
/** « Contents » panel of the 3D view. */
function mediaPanel() {
  if (!MDA.list.length && !mdCreator()) return null;
  const box = h('div', { class: 'mdpanel' });
  MDA.box = box; mediaUi(true);
  return box;
}
function mediaUi(force = false) {
  const box = MDA.box; if (!box || (!force && !box.isConnected)) return;
  box.innerHTML = '';
  // v0.9.42: a click plays the content (the current one: play / pause), never reopens its media editor
  const pick = (i) => { if (i >= 0 && i === MDA.cur && MDA.els.size) { if (mdVideos().length) mdPlay(!mdPlaying()); mediaUi(); return; } MDA.edit = null; mediaSelect(i); };
  const item = (i, code, name, note) => h('button', { class: 'mditem' + (MDA.cur === i ? ' on' : ''), onclick: () => pick(i) },
    h('span', { class: 'mdcode' }, code), h('span', { class: 'mdtxt' }, h('b', {}, name), note ? h('small', {}, note) : null));
  // minimised (v1.50.173): only the header (current content) and the play bar — the 3D stays free
  if (MDA.min === undefined) { try { MDA.min = localStorage.getItem('p2pv.mdmin') === '1'; } catch (_) { MDA.min = false; } }
  const toggle = () => { MDA.min = !MDA.min; try { localStorage.setItem('p2pv.mdmin', MDA.min ? '1' : '0'); } catch (_) { /* private mode */ } mediaUi(); };
  box.classList.toggle('min', !!MDA.min);
  const curName = MDA.cur >= 0 && MDA.list[MDA.cur] ? MDA.list[MDA.cur].name : t('mdNone');
  box.append(h('button', { class: 'mdhead', title: MDA.min ? t('mdMax') : t('mdMin'), onclick: toggle },
    h('span', {}, t('mdTitle')), MDA.min ? h('span', { class: 'mdcurname' }, curName) : null,
    h('span', { class: 'mdcount' }, `${Math.max(0, MDA.cur + 1)} / ${MDA.list.length}`),
    h('span', { class: 'mdchev', 'aria-hidden': 'true' }, MDA.min ? '▴' : '▾')));
  if (MDA.min) { if (mdVideos().length) box.append(makeTransport({ time: mdTime, duration: mdDuration, playing: () => mdPlaying(), play: mdPlay, seek: mdSeek })); return; }
  box.append(h('div', { class: 'mdlist' }, item(-1, '—', t('mdNone'), ''), MDA.list.map((c, i) => item(i, c.custom ? '★' : String(i + 1).padStart(2, '0'), c.name, c.note))));
  if (MDA.err) box.append(h('div', { class: 'mderr' }, MDA.err));
  const ct = MDA.list[MDA.cur];
  if (ct && mdCreator() && ct.custom && MDA.edit !== ct.id) box.append(h('div', { class: 'mdedit-row' }, h('button', { class: 'btn mdpp', onclick: () => { MDA.edit = ct.id; mediaUi(); } }, '✎ ' + t('mdEdit'))));
  if (ct && mdCreator() && ct.custom && MDA.edit === ct.id) {         // media replaceable: the recipient's own content, one file per media (+ its alignment chart)
    const rows = h('div', { class: 'mdlayers' });
    for (const L of ct.layers) {
      const loc = MDA.local.get(L.id), e = MDA.els.get(L.id);
      const ar = e && L.w && Math.abs(e.w / e.h - L.w / L.h) > 0.01;
      rows.append(h('div', { class: 'mdlayer' },
        h('span', { class: 'mdtxt' }, h('b', {}, L.name), h('small', {}, t('mdExpected', { w: L.w || '?', h: L.h || '?' }) + (MDA.prog && MDA.prog.id === L.id ? ' · ' + t('mdProxy', { p: MDA.prog.p == null ? '…' : Math.round(MDA.prog.p * 100) }) : loc ? ' · ' + loc.name + (e ? ` (${e.w}×${e.h})` : '') : !L.url ? ' · ' + t('mdEmpty') : '')),
          ar ? h('small', { class: 'mdwarn' }, t('mdRatio')) : null),
        h('button', { class: 'btn mdpp' + (loc && loc.chart ? ' on' : ''), title: t('mdChartH'), onclick: () => mdChart(ct, L) }, t('mdChart')),
        h('button', { class: 'btn mdpp', title: t('clvH'), onclick: () => mdLayoutView(ct, L) }, t('clvBtn')),
        h('button', { class: 'btn mdpp', onclick: () => mdReplace(ct, L) }, loc && !loc.chart ? t('mdReplace') : t('mdChoose'))));
    }
    box.append(h('div', { class: 'mdsub' }, t('mdCreator')), rows, h('div', { class: 'mdedit-row' },
      h('button', { class: 'btn mdpp mddel', onclick: () => { if (confirm(t('mdDelQ', { n: ct.name }))) mdDelete(ct); } }, t('mdDel')),
      h('button', { class: 'btn mdpp', onclick: () => { MDA.edit = null; mediaUi(); } }, t('mdEditDone'))));
  }
  if (mdCreator()) {   // v0.9.40: a new content on a planned content's template, or on any Content Layout media of the project
    const tplCt = MDA.list.find((c) => !c.custom && !c.legacy);   // v0.9.42: « same template » removed — new contents are made on the layouts
    const lays = layoutMedias(S.p);   // v0.9.41: ONE content made of every layout (one file each), played in sync
    if (lays.length) box.append(h('button', { class: 'btn mdpp mdnew', title: t('mdNewLH'), onclick: () => mdNewFromLayouts(lays) }, '+ ' + t(lays.length > 1 ? 'mdNewAll' : 'mdNewL', { n: lays[0].name, w: lays[0].w, h: lays[0].h, k: lays.length })));
    if (!tplCt && !layoutMedias(S.p).length) box.append(h('div', { class: 'mdsub' }, t('mdNoTpl')));
  }
  if (mdVideos().length) box.append(makeTransport({ time: mdTime, duration: mdDuration, playing: () => mdPlaying(), play: mdPlay, seek: mdSeek }));
}
/** Screens never placed in 3D get the desktop app's automatic layout (from the composition). */
function ensurePlaced(p) {
  const un = p.surfaces.filter((s) => !s.stage || !s.stage.placed);
  if (!un.length) return;
  if (un.length === p.surfaces.length) { M.stageFromComp(p, un.map((s) => s.id), 0, 0); return; }
  let right = -Infinity;
  for (const s of p.surfaces) if (s.stage.placed) right = Math.max(right, s.stage.x + M.surfaceMeters(p, s).w / 2);
  if (!Number.isFinite(right)) right = 0;
  for (const s of un) { const m = M.surfaceMeters(p, s); s.stage = { ...s.stage, placed: true, x: right + 0.5 + m.w / 2, y: m.h / 2, z: 0, rx: 0, ry: 0, rz: 0 }; right += m.w + 0.5; }
}
async function getStage() {
  if (ST.stage) return ST.stage;
  if (!ST.loading) ST.loading = import('./js/stage3d.js').then((mod) => {
    ST.canvas = h('canvas', { class: 'c3d' });
    ST.R = new Renderer(() => {});
    ST.R.liveProvider = (key) => { if (!key.startsWith('med:')) return null; const e = MDA.els.get(key.slice(4)); if (!e) return null; const ct = MDA.list[MDA.cur], L = ct && ct.layers.find((x) => x.id === key.slice(4)); return { img: e.el, w: (L && L.w) || e.w, h: (L && L.h) || e.h }; };
    ST.R.liveStamp = () => (MDA.els.size ? (mdVideos().length ? 'v' + Math.round(mdTime() * 30) : 'i' + MDA.cur + '.' + [...MDA.local.keys()].length) : '');
    hooks.renderer = ST.R;
    ST.stage = new mod.Stage3D(ST.canvas, hooks);
    ST.stage.setTool('none');
    return ST.stage;
  });
  return ST.loading;
}
function renderStage(main) {
  const p = S.p;
  main.className = 'plan-mode';
  const box = h('div', { class: 'stagebox s3d' }, bootBox(t('loading3d')));
  main.append(h('div', { class: 'plan one' }, box));
  getStage().then((stage) => {
    if (!S.view3d || !box.isConnected) return;
    box.innerHTML = '';
    box.append(ST.canvas);
    if (ST.synced !== p) { ensurePlaced(p); ST.R.syncLogos(p.logos || []); ST.synced = p; ST.stage.framedOnce = false; }
    mediaList(p);
    stage.setPresentation(true);
    stage.activate();
    stage.sync();
    // viewpoints: presets + the cameras saved in the project
    const presets = [['persp', t('vPersp')], ['front', t('vFront')], ['foh', t('vFoh')], ['top', t('vTop')], ['side', t('vSide')]];
    const views = h('div', { class: 'views3d' }, presets.map(([v, l]) => h('button', { class: 'vbtn', onclick: () => stage.goView(v, true, 1600, { arc: true, ease: 'smooth' }) }, l)),
      (p.stage.views || []).map((v) => h('button', { class: 'vbtn saved', onclick: () => stage.goView(v, true, Number.isFinite(+v.dur) ? +v.dur * 1000 : 2000, { arc: true, ease: 'smooth' }) }, v.name)));
    const cues = (p.stage.cues || []);
    // v0.9.40: the cues one by one, in any order (the recipient calls the next look), + the whole sequence
    const seqBtn = cues.length && M.motionObjects(p).length ? h('button', { class: 'btn seq', onclick: () => (ST.seq && ST.seq.all ? stopSeq() : playSeq(seqBtn)) }, '▶ ' + t('playSeq')) : null;
    const cueBar = seqBtn ? h('div', { class: 'seqbar cuebar' }, h('span', { class: 'cuelbl' }, t('cuesL')),
      cues.map((c, i) => h('button', { class: 'btn cue' + (ST.cueAt === i ? ' on' : ''), title: t('cueGo'), onclick: (e) => goCue(i, e.currentTarget) }, c.name || `Cue ${i + 1}`)),
      cues.length > 1 ? seqBtn : null) : null;
    const fsBtn = h('button', { class: 'ic', title: t('full'), onclick: () => { const on = !document.body.classList.contains('fs'); document.body.classList.toggle('fs', on); fsBtn.innerHTML = on ? ICON_SHRINK : ICON_EXPAND; } });
    fsBtn.innerHTML = document.body.classList.contains('fs') ? ICON_SHRINK : ICON_EXPAND;
    // v0.9.39: FR / EN on the 3D view too (the header is hidden in full screen), and the designers' guide
    const langBtn = h('button', { class: 'ic lng', title: lang === 'fr' ? 'English' : 'Français', onclick: () => setLang(lang === 'fr' ? 'en' : 'fr') }, lang === 'fr' ? 'EN' : 'FR');
    const guideBtn = gfxGuideAvailable(p) ? h('button', { class: 'btn gdbtn', onclick: () => openGfxGuide(p) }, '? ' + t('gdBtn')) : null;
    box.append(...[views, h('div', { class: 'zoombtns' }, langBtn, fsBtn), guideBtn ? h('div', { class: 'gdbar' }, guideBtn) : null, cueBar, mediaPanel()].filter(Boolean));
  }).catch((e) => { console.warn(e); box.innerHTML = ''; box.append(h('div', { class: 'loading3d err' }, t('err3d') + ' — ' + (e.message || e))); });
}
// ------------------------------------------------------------------ v0.9.39: guide for the graphic designers (creators' presentation)
// Explains how to make the contents (sizes, templates, test, delivery) and gives the PSD / After Effects files embedded
// in the presentation by Pixel2Pixel (_present.gfx → files in __P2P_MEDIA, ids gfx:*).
function setLang(l) { lang = l; try { localStorage.setItem('p2pv.lang', lang); } catch (_) { /* private mode */ } render(); const g = document.querySelector('.gdov'); if (g && S.p) { g.remove(); openGfxGuide(S.p); } }
const gfxFiles = (p) => ((p && p._present && Array.isArray(p._present.gfx)) ? p._present.gfx : []);
const gfxGuideAvailable = (p) => !!(p && p._present && (gfxFiles(p).length || p._present.creator || layoutMedias(p).length || (Array.isArray(p._contents) && p._contents.length)));
function gfxUrl(id) { const m = (Array.isArray(globalThis.__P2P_MEDIA) ? globalThis.__P2P_MEDIA : []).concat(S.p && S.p._mediaUrls || []).find((x) => x.id === id); return m ? m.url : ''; }
function gfxDownload(f) {
  const url = gfxUrl(f.id); if (!url) { toast(t('gdMissing'), 'err'); return; }
  const a = h('a', { href: url, download: f.file }); document.body.append(a); a.click(); a.remove();
}
function openGfxGuide(p) {
  document.querySelectorAll('.gdov').forEach((x) => x.remove());
  const files = gfxFiles(p), creator = !!(p._present && p._present.creator), lays = layoutMedias(p);
  const sec = (title, ...kids) => h('section', { class: 'gdsec' }, h('h3', {}, title), ...kids);
  const li = (...k) => h('li', {}, ...k);
  // one row per layout: its PSD and its After Effects project
  const byLay = new Map();
  for (const f of files) { const k = f.layout || f.id; if (!byLay.has(k)) byLay.set(k, { name: f.name, w: f.w, h: f.h, list: [] }); byLay.get(k).list.push(f); }
  const layRow = (g) => h('div', { class: 'gdfile' },
    h('span', { class: 'gdkind' }, 'L'),
    h('span', { class: 'gdtxt' }, h('b', {}, g.name), h('small', {}, `${g.w} × ${g.h} px` + g.list.map((f) => ` · ${f.kind === 'aep' ? 'AE' : 'PSD'} ${fmt(f.mb || 0, 1)} ${lang === 'fr' ? 'Mo' : 'MB'}`).join(''))),
    ...g.list.map((f) => h('button', { class: 'btn' + (f.kind === 'aep' ? ' ae' : ''), title: f.file, onclick: () => gfxDownload(f) }, f.kind === 'aep' ? 'After Effects' : 'Photoshop')));
  const all = files.length > 1 ? h('button', { class: 'btn ghost', onclick: () => files.forEach((f, i) => setTimeout(() => gfxDownload(f), i * 400)) }, t('gdDlAll')) : null;
  const layTab = lays.length ? h('table', { class: 'gdtab' }, h('thead', {}, h('tr', {}, h('th', {}, t('gdL')), h('th', { class: 'num' }, t('gdPx')), h('th', { class: 'num' }, t('gdZ')))),
    h('tbody', {}, lays.map((m) => h('tr', {}, h('td', {}, m.name), h('td', { class: 'num' }, `${m.w} × ${m.h}`), h('td', { class: 'num' }, String(m.zones.length)))))) : null;
  const n = (k) => String(k);
  let i = 1;
  const body = h('div', { class: 'gdbody' },
    h('p', { class: 'gdlead' }, t('gdLead')),
    sec(n(i++) + ' · ' + t('gdS1'), h('ul', {}, li(t('gdS1a')), li(t('gdS1b')), li(t('gdS1c')))),
    layTab ? sec(n(i++) + ' · ' + t('gdS3'), layTab, h('p', { class: 'note' }, t('gdS3n'))) : null,
    sec(n(i++) + ' · ' + t('gdS2'), byLay.size ? h('div', { class: 'gdfiles' }, [...byLay.values()].map(layRow)) : h('p', { class: 'note' }, t('gdNoFiles')), all,
      byLay.size ? h('ul', { class: 'gdnotes' }, li(t('gdN_psd')), files.some((f) => f.kind === 'aep') ? li(t('gdN_aep')) : null) : null),
    sec(n(i++) + ' · ' + t('gdS4'), creator ? h('ol', {}, li(t('gdT1')), li(t('gdT2')), li(t('gdT3')), li(t('gdT4')), li(t('gdT5'))) : h('p', {}, t('gdT0'))),
    (p.stage.cues || []).length ? sec(n(i++) + ' · ' + t('gdS6'), h('p', {}, t('gdS6t'))) : null,
    sec(n(i++) + ' · ' + t('gdS5'), h('ul', {}, li(t('gdD1')), li(t('gdD2')), li(t('gdD3')))));
  const ov = h('div', { class: 'gdov', onclick: (e) => { if (e.target === ov) ov.remove(); } },
    h('div', { class: 'gdbox' },
      h('div', { class: 'gdhead' }, h('b', {}, t('gdTitle')),
        h('div', { class: 'seg gdlang' }, ['fr', 'en'].map((l) => h('button', { class: lang === l ? 'on' : '', onclick: () => setLang(l) }, l.toUpperCase()))),
        h('button', { class: 'ic', 'aria-label': 'close', onclick: () => ov.remove() }, '✕')),
      body));
  document.body.append(ov);
}
/** Motor cue list played as in the desktop app: each cue from the reached position, motor speeds respected, S-curve. */
function stopSeq() { if (ST.seq) ST.seq.stop = true; }
/** v0.9.40: one cue, from where the motors are now (another cue or the sequence running stops first). */
async function goCue(i, btn) {
  const p = S.p, stage = ST.stage, c = (p.stage.cues || [])[i]; if (!stage || !c) return;
  stopSeq(); await new Promise((r) => setTimeout(r, 40));
  const run = ST.seq = { stop: false, all: false };
  ST.cueAt = i;
  document.querySelectorAll('.cuebar .cue').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('run', k === i); });
  await seqTween(run, c.pos || {}, +c.fade || 0);
  if (btn && btn.isConnected) btn.classList.remove('run');
  if (ST.seq === run) ST.seq = null;
}
function seqTween(run, target, fade) {
  const p = S.p, stage = ST.stage;
  return new Promise((res) => {
    const T = M.motionTravel(p, target, fade), tracks = [];
    for (const o of M.motionObjects(p)) { const tg = target[o.key]; if (!tg) continue; for (const a of o.axes) { if (!(a.axis in tg)) continue; const lo = Math.min(+a.min || 0, +a.max || 0), hi = Math.max(+a.min || 0, +a.max || 0); tracks.push({ h: o.holder, k: a.axis, a: +o.holder[a.axis] || 0, b: Math.min(hi, Math.max(lo, +tg[a.axis] || 0)) }); } }
    const t0 = performance.now();
    const step = () => { const u = T > 0 ? (performance.now() - t0) / (T * 1000) : 1; const e = M.motionEase(u); for (const tr of tracks) tr.h[tr.k] = tr.a + (tr.b - tr.a) * e; stage.syncTransforms(); if (u >= 1 || run.stop) res(); else requestAnimationFrame(step); };
    step();
  });
}
async function playSeq(btn) {
  const p = S.p, stage = ST.stage; if (!stage) return;
  const cues = p.stage.cues || []; if (!cues.length) return;
  stopSeq(); await new Promise((r) => setTimeout(r, 40));
  const run = ST.seq = { stop: false, all: true };
  if (btn) btn.textContent = '■ ' + t('stopSeq');
  const tween = (target, fade) => seqTween(run, target, fade);
  const sleep = (ms) => new Promise((r) => { const t0 = performance.now(); const tick = () => (run.stop || performance.now() - t0 >= ms ? r() : setTimeout(tick, 30)); tick(); });
  do {
    for (const [i, c] of cues.entries()) { if (run.stop) break; ST.cueAt = i; document.querySelectorAll('.cuebar .cue').forEach((b, k) => b.classList.toggle('on', k === i)); await tween(c.pos || {}, +c.fade || 0); if (run.stop) break; await sleep((+c.wait || 0) * 1000); }
  } while (!run.stop && p.stage.motionLoop);
  if (ST.seq === run) ST.seq = null;
  if (btn && btn.isConnected) btn.textContent = '▶ ' + t('playSeq');
}

function sidePanel(p, s) {
  if (s.kind === 'proj') {                                    // projection screen: size, projectors, screen — no cabinets
    const m = M.surfaceMeters(p, s), pjs = (p.projectors || []).filter((x) => x.surf === s.id);
    return h('div', { class: 'side' }, h('h3', {}, s.name), h('div', { class: 'note' }, s.group || t('projScreen')),
      h('div', { class: 'kv' },
        h('span', {}, t('size')), h('span', {}, `${s.w} × ${s.h} px`),
        h('span', {}, t('phys')), h('span', {}, `${fmt(m.w, 2)} × ${fmt(m.h, 2)} m`),
        h('span', {}, t('projectorsL')), h('span', {}, pjs.length ? pjs.map((x) => x.name).join(', ') : '—'),
        s.gain && s.gain !== 1 ? [h('span', {}, t('gain')), h('span', {}, fmt(s.gain, 2))] : null,
        [h('span', {}, t('projMode')), h('span', {}, s.rearProj ? t('rearProj') : t('frontProj'))]),
      can('download') && planTabs(s).length ? h('button', { class: 'btn primary block dl', onclick: () => downloadSurface(p, s, 'pattern') }, `${t('download')} · ${t('pattern')}`) : null);
  }
  const st = M.surfaceStats(p, s), ti = M.tileInfo(s), pn = s.panel;
  const side = h('div', { class: 'side' },
    h('h3', {}, s.name),
    h('div', { class: 'note' }, s.group || ''),
    h('div', { class: 'kv' },
      h('span', {}, t('size')), h('span', {}, `${s.w} × ${s.h} px`),
      h('span', {}, t('grid')), h('span', {}, `${ti.cols} × ${ti.rows} (${fmt(st.tiles)})`),
      pn ? [h('span', {}, t('model')), h('span', {}, `${pn.brand || ''} ${pn.model || ''}`.trim())] : null,
      s.pitch ? [h('span', {}, t('pitch')), h('span', {}, fmt(s.pitch, 2) + ' mm')] : null,
      [h('span', {}, t('phys')), h('span', {}, M.physicalSize(s) || '—')],
      st.kg ? [h('span', {}, t('weight')), h('span', {}, fmt(st.kg) + ' kg')] : null,
      st.wattsMax && can('power') ? [h('span', {}, t('wmax')), h('span', {}, fmt(st.wattsMax / 1000, 2) + ' kW')] : null),
    can('download') && planTabs().length ? h('button', { class: 'btn primary block dl', onclick: () => downloadSurface(p, s, S.tab) }, `${t('download')} · ${S.tab === 'data' ? t('data') : S.tab === 'power' ? t('power') : t('pattern')}`) : null);
  if (!can('tables')) return side;
  if (can('data') && (S.tab === 'data' || S.tab === 'pattern' || !planTabs().length)) side.append(h('h2', {}, `${t('ports')} · ${st.ports}`), portsTable(p, s));
  if (can('power') && (S.tab === 'power' || S.tab === 'pattern' || !planTabs().length)) side.append(h('h2', { style: { marginTop: '18px' } }, `${t('circuits')} · ${st.circuits}`), circuitsTable(p, s));
  return side;
}
function outputPanel(p, o) {
  const sl = M.slicesOfOutput(p, o.id);
  const side = h('div', { class: 'side' }, h('h3', {}, o.name), h('div', { class: 'note' }, t('output')),
    h('div', { class: 'kv' }, h('span', {}, t('outRes')), h('span', {}, `${o.w} × ${o.h} px`), h('span', {}, t('slices')), h('span', {}, String(sl.length))),
    can('download') ? h('button', { class: 'btn primary block dl', onclick: () => downloadOutput(p, o) }, t('download')) : null);
  if (sl.length) side.append(h('h2', { style: { marginTop: '18px' } }, `${t('slices')} · ${sl.length}`),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, t('screen')), h('th', {}, t('inSize')), h('th', {}, t('at')))),
      h('tbody', {}, sl.map((x) => { const d = M.sliceDims(x); return h('tr', {}, h('td', {}, h('b', {}, M.sliceName(p, x))), h('td', {}, `${Math.round(x.src.w)}×${Math.round(x.src.h)}`), h('td', {}, `${Math.round(x.x)}, ${Math.round(x.y)}${x.rot ? ' · ' + x.rot + '°' : ''}${d && (Math.round(d.ow) !== Math.round(x.src.w) || Math.round(d.oh) !== Math.round(x.src.h)) ? ' · ' + Math.round(d.ow) + '×' + Math.round(d.oh) : ''}`)); }))));
  return side;
}
function portsTable(p, s) {
  const rows = portRows(p, s);
  if (!rows.length) return h('div', { class: 'empty' }, t('noPorts'));
  const labs = M.portLabels(p, s), red = (p.processor && p.processor.redundancy) || 'none', head = Number(p.processor && p.processor.headroom) || 100;
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, t('port')), red !== 'none' ? h('th', {}, t('backup')) : null, h('th', {}, t('proc')), h('th', {}, t('tiles')), h('th', {}, t('load')), h('th', {}, t('path')))),
    h('tbody', {}, rows.map((r, k) => {
      const g = labs[k] ? labs[k].g : k + 1, col = M.PORT_COLORS[(g - 1) % M.PORT_COLORS.length];
      return h('tr', {}, h('td', {}, h('span', { class: 'sw', style: { background: col } }), h('b', {}, r.main)), red !== 'none' ? h('td', {}, r.backup || '') : null,
        h('td', {}, red === 'processor' ? `A${r.proc}/B${r.proc}` : String(r.proc)), h('td', {}, String(r.tiles)),
        h('td', { class: r.load > 1 ? 'bad' : r.load > head / 100 ? 'w' : '' }, Math.round(r.load * 100) + ' %'), h('td', {}, `${tileRef(r.from)} → ${tileRef(r.to)}`));
    })));
}
function circuitsTable(p, s) {
  const rows = circuitRows(p, s);
  if (!rows.length) return h('div', { class: 'empty' }, t('noCircuits'));
  const tri = Number(p.power && p.power.phases) >= 3, mu = rows.some((r) => r.multi);
  const L = M.PORT_COLORS.length;
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, t('circuit')), tri ? h('th', {}, t('phase')) : null, mu ? h('th', {}, t('multi')) : null, h('th', {}, t('tiles')), h('th', {}, t('watts')), h('th', {}, t('amps')), h('th', {}, t('path')))),
    h('tbody', {}, rows.map((r) => h('tr', {},
      h('td', {}, h('span', { class: 'sw', style: { background: M.PORT_COLORS[L - 1 - ((r.n - 1) % L)] } }), h('b', {}, 'C' + r.n)), tri ? h('td', {}, r.phase) : null, mu ? h('td', {}, r.multi ? `${r.multi}·${r.way}` : '') : null,
      h('td', {}, String(r.tiles)), h('td', {}, fmt(r.W)), h('td', { class: r.load > 1 ? 'bad' : r.load > 0.8 ? 'w' : '' }, fmt(r.A, 1)), h('td', {}, `${tileRef(r.from)} → ${tileRef(r.to)}`)))));
}

// ------------------------------------------------------------------ wiring
$('#btnBack').addEventListener('click', () => history.back());
document.querySelectorAll('#lang button').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.l; try { localStorage.setItem('p2pv.lang', lang); } catch (_) { /* private mode */ } render(); }));
window.addEventListener('popstate', () => { document.body.classList.remove('fs'); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (_) { /* none */ } if (S.tool) S.tool = null; else if (S.screen) S.screen = null; else if (S.output) S.output = null; else if (S.view3d) S.view3d = false; else if (S.extra) S.extra = null; else if (S.p && !PRESENT) { S.p = null; S.rec = null; } render(); });
if (!PRESENT && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__p2pv = { S, openText, render, openTool };
if (PRESENT) {
  document.body.classList.add('present');
  const txt = EMBED.textContent.trim();
  let nm = ''; try { nm = SHR.packageInfo(txt).name || ''; } catch (_) { /* plain project */ }
  document.title = (nm ? nm + ' — ' : '') + 'Pixel2Pixel';
  openText(txt, nm || 'presentation', false);
} else render();
// v0.9.23: shared database (cabinets, projectors, processors) — cached copy at once, then the sheet when online
if (!PRESENT) { DBS.loadCached(); DBS.sync(false).then((r) => { if (r && r.ok && r.changed) { if (S.tool) render(); toast((lang === 'fr' ? 'Base de données à jour : ' : 'Database up to date: ') + r.counts.panels + (lang === 'fr' ? ' dalles, ' : ' cabinets, ') + r.counts.models + (lang === 'fr' ? ' projecteurs' : ' projectors')); } }).catch(() => {}); }
window.__p2pv.DBS = DBS;
// opened from a live share link (#s=<id>.<key>&g=<server>): fetch, then forget the key from the address bar
{ const sh = SHR.parseShareHash(location.hash); if (sh) { try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { /* sandboxed frame */ } openShareLink(sh); } }
window.__p2pv.MDA = MDA; window.__p2pv.ST = ST; window.__p2pv.mediaSelect = mediaSelect; window.__p2pv.mdNewFromTemplate = mdNewFromTemplate; window.__p2pv.mdLayoutView = mdLayoutView; window.__p2pv.SHR = SHR; window.__p2pv.checkShare = checkShare; window.__p2pv.openShareLink = openShareLink;
