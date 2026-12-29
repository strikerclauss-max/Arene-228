# Variables à remplacer avant de coller

| Variable | Exemple |
|---|---|
| [NOM_DU_PROJET] | Arène 228 |
| [DIRECTION_ARTISTIQUE] | Tableau de stade et feuille de match : net, lumineux, sportif |
| [PALETTE_COULEURS] | Encre #101B3D, craie #F6F8FC, bleu #2447E8, jaune #FFC21A, rouge #D1293D, vert #0E7C52 |
| [PUBLIC_CIBLE] | Organisateurs de tournois amateurs, surtout sur mobile |
| [LANGUE] | Français |

Modules : supprimez ceux dont vous n'avez pas besoin (A à H). Le module B est le socle, gardez-le. Si vous supprimez G (argent), tous les tournois sont gratuits.

---

# PROMPT (tout ce qui suit)

Tu es à la fois architecte full-stack et directeur artistique. Construis [NOM_DU_PROJET], une plateforme web où des organisateurs créent et pilotent des compétitions de jeux vidéo, et où des joueurs s'inscrivent et jouent.

- Public : [PUBLIC_CIBLE]
- Langue de toute l'interface : [LANGUE] (textes dans des fichiers de traduction, un fichier par domaine)
- Direction artistique : [DIRECTION_ARTISTIQUE]
- Palette : [PALETTE_COULEURS]

Crée une identité, des textes et des visuels entièrement originaux. N'imite aucune plateforme existante et n'invente ni chiffres, ni clients, ni témoignages.

## Technique
- React + TypeScript côté client, serveur Node, Firestore et Firebase Authentication (connexion Google).
- Le serveur fait autorité sur les inscriptions, le seeding, les résultats, les classements et les soldes. Le client n'écrit jamais ces données directement.
- Règles de sécurité Firestore en refus par défaut.
- Temps réel pour le bracket, le salon de match et les notifications.
- Toute logique de compétition dans des fonctions pures, testées.
- Dates stockées en UTC, affichées dans le fuseau du visiteur.
- Mobile d'abord, PWA.

## Données
User (profil, comptes de jeu, niveau), Team (effectif, capitaine, remplaçants, coach), Space (identité, membres, rôles), Game (tailles d'équipe, mode de report), Tournament, Stage, Participant (statut, pré-seed, verrou), Match (bestOf, état, score), Report (auteur, score, preuve), Ticket, Ladder, LedgerEntry.

## Module A — Page « Organisateurs »
Page publique qui convainc un organisateur de créer son espace :
1. Accroche avec un bracket de démonstration manipulable : cliquer un vainqueur le fait avancer jusqu'à la finale.
2. Trois bénéfices : gagner du temps (de l'inscription aux gains), tous les formats, suivre son audience.
3. Trois cas d'usage : distribuer des gains, mettre en avant des sponsors, avoir sa propre arène personnalisée.
4. FAQ : formats, jeux, revenus, ce qu'est un espace, comment démarrer, support.
5. Appel à l'action « Créer mon espace » et formulaire de contact.
Prévois titre, description, données structurées FAQ et aperçu de partage.

## Module B — Espaces et tournois (socle)
Espace : page publique de l'organisation avec logo, couleurs, tournois, fil d'actualité, membres. Rôles : propriétaire, admin (tout le tournoi), modérateur (chat et aide, sans toucher au bracket), joueur.

Assistant de création en 4 champs : jeu, nom, taille d'équipe, date de début. Réglages avancés repliés :
- format, petite finale, minimum et maximum de participants ;
- remplaçants, coachs, « le capitaine confirme pour l'équipe » ;
- sur invitation, non répertorié (lien direct seulement), chat public, texte de prix libre ;
- pilotage automatique (seeding et lancement à l'heure prévue) ou manuel (l'organisateur lance chaque tour) ;
- fenêtre de check-in, délai « rejoindre le salon », délai « rejoindre la partie », démarrage auto des parties.

Cycle : brouillon → publié → inscriptions → check-in → seeding → en cours → terminé (ou annulé).
Valeurs proposées : check-in 30 min avant le début ; salon 10 min ; partie 10 min.
Règles :
- S'inscrire ne suffit pas : il faut confirmer pendant le check-in.
- Sous le minimum de confirmés à l'heure du début, le tournoi ne démarre pas et l'organisateur est alerté.
- Liste d'attente pour remplacer les absents.
- Absence à l'expiration du délai « salon » : disqualification automatique et victoire par forfait pour l'adversaire. Si les deux sont absents : intervention de l'admin.

## Module C — Seeding et formats
Seeding : automatique par niveau, ou manuel avec : valeur de pré-seed par participant, tri croissant ou décroissant, mélange, verrou par participant ou global, annulation des 10 dernières actions.
- Un participant avec pré-seed passe toujours avant un participant sans, même si sa valeur est 0 ou négative.
- Mode « compétitif » : les têtes de série sont placées le plus loin possible les unes des autres.
- Mode « direct » : n°1 contre n°2 au match 1, n°3 contre n°4 au match 2, etc.

Formats, à livrer dans cet ordre :
1. Élimination directe (exemptions aux meilleures têtes de série ; sans petite finale, les 3e et 4e sont ex æquo et partagent les gains).
2. Double élimination (tableau principal, repêchage, grande finale).
3. Toutes rondes.
4. Système suisse (pas de revanche ; départage Buchholz puis Sonneborn-Berger).
5. GSL (groupes de 4 à double élimination).
6. Battle royale et chacun pour soi (points de classement + points d'élimination, barème configurable).
Permets les phases multiples (ex. suisse puis élimination) avec qualification automatique.
Permets les tournois récurrents à partir d'un modèle (horaire, quotidien, hebdomadaire, mensuel).

## Module D — Salon de match et résultats
États : en attente → prêt → en cours → terminé, avec « litige » et « annulé ».
Salon : adversaires, compte à rebours, bouton « Prêt », veto de cartes ou de camp si configuré, code de partie, chat, bouton « Appeler un admin ».
Report par les joueurs :
- n'importe quel joueur d'un camp saisit le score ou le vainqueur, avec capture d'écran facultative ;
- deux déclarations identiques : validation immédiate ;
- une seule déclaration : minuteur (proposé : 10 min), puis validation automatique ;
- déclarations contradictoires : litige, bracket bloqué, l'admin tranche et sa décision est journalisée.
La validation fait avancer le bracket dans une transaction, sans doublon possible.
Outils admin : disqualifier, forfait, corriger un résultat (avec avertissement si le tour suivant a commencé), déplacer, reprogrammer.

## Module E — Ladders et classements
Ladder permanent à saisons : on rejoint, on affronte des adversaires de niveau proche, le classement Elo évolue (départ 1000, K = 32, proposé), remise à zéro par saison, historique conservé. Classements filtrables par jeu et période.

## Module F — Support et statistiques
Boîte de tickets liée au match ou au tournoi, avec statut et responsable. Tableau de bord d'espace : inscriptions, taux de check-in, forfaits, litiges, joueurs qui reviennent, évolution de l'audience. Emplacements sponsors sur l'espace et les pages de tournoi.

## Module G — Argent (SIMULATION UNIQUEMENT)
Aucun paiement réel : porte-monnaie fictif, mention « mode démonstration » visible.
- L'organisateur finance la cagnotte depuis son porte-monnaie et répartit les gains par rang (total = 100 %).
- Versement par équipe : parts égales (par défaut), capitaine seul, ou alignement actif ; modifiable jusqu'à la fin du tournoi.
- Droits d'entrée facultatifs, désactivés par défaut ; commission configurable (proposée : 10 %).
- Registre en ajout seul, montants en entiers, remboursement en cas d'annulation, aucun solde négatif.
- Prévois l'interface d'un futur prestataire de paiement, avec vérification d'identité avant retrait.

## Module H — Ouverture et marque blanche
Thème par espace (logo, couleurs, bannière), bracket intégrable en iframe, API de lecture, webhooks signés HMAC pour le report automatique par un jeu.

## Design
Le bracket et la feuille de match sont la signature visuelle ; le reste reste sobre.
- Définis les couleurs en variables à partir de la palette, avec des rôles fixes : action, attente ou check-in, litige ou élimination, validé. Une couleur d'état est toujours accompagnée d'un texte ou d'une icône.
- Deux polices au maximum. Si la direction ne dit rien : Barlow Condensed (titres, scores, chiffres alignés) et Figtree (texte).
- Titres en casse de phrase. Pas de grille de cartes identiques, pas de dégradés décoratifs, pas d'étiquettes en capitales, pas d'animation au défilement.
- Animation réservée aux actions : avancée d'un vainqueur, confirmation de check-in.
- Mobile : bracket lisible tour par tour avec balayage, « Mon prochain match » épinglé, action principale sous le pouce.
- Organisateur sur grand écran : salle de régie avec matchs à problème en haut.
- Contraste AA, clavier, focus visible, mouvement réduit respecté.
- Écrans vides et erreurs : dire ce qui se passe et quoi faire ensuite.

## Méthode
Construis par étapes et arrête-toi après chacune pour que je teste :
1. Design system, navigation, connexion, modèle de données, règles de sécurité.
2. Module B + élimination directe.
3. Module D.
4. Module C complet.
5. Les autres modules présents ci-dessus, un par un.
À chaque étape : données de démonstration clairement fictives, tests des fonctions de compétition (nombre impair, 2, 5, 8 et 33 participants, double absence, litige), et liste de ce qui est simulé ou manquant.

Commence par l'étape 1.
