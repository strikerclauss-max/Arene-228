export const organizersText = {
  pageTitle: 'Organisez des compétitions sans tableur',
  subtitle:
    'De l’inscription au podium officiel, pilotez vos tournois de jeux vidéo sur téléphone comme sur grand écran.',
  ctaPrimary: 'Créer mon espace',
  ctaSecondary: 'Explorer les tournois',
  benefitsTitle: 'Trois avantages immédiats',
  benefits: [
    {
      title: 'Gagnez du temps à chaque manche',
      description:
        'Inscriptions, check-in, liste d’attente automatique et validation des scores regroupés sur une seule feuille de match.',
    },
    {
      title: 'Six formats prêts à l’emploi',
      description:
        'Élimination directe, double élimination, toutes rondes, système suisse, groupes GSL et Battle Royale avec phase finale.',
    },
    {
      title: 'Suivez votre communauté',
      description:
        'Visualisez vos taux de présence, vos litiges, vos forfaits et vos joueurs fidèles directement depuis votre espace.',
    },
  ],
  useCasesTitle: 'Cas d’usage',
  useCases: [
    {
      title: 'Récompenses claires en FCFA',
      description:
        'Affichez vos dotations en franc CFA sans décimales et gardez un suivi transparent du palmarès (paiements en ligne bientôt disponible).',
    },
    {
      title: 'Visibilité pour vos sponsors',
      description:
        'Ajoutez vos partenaires locaux directement sur votre page d’espace avec lien sécurisé et phrase d’accroche.',
    },
    {
      title: 'Votre arène à vos couleurs',
      description:
        'Personnalisez les couleurs de votre espace, centralisez vos tournois et partagez une vue épurée intégrable en direct.',
    },
  ],
  faqTitle: 'Questions fréquentes',
  faq: [
    {
      question: 'Quels formats de tournoi sont disponibles ?',
      answer:
        'Élimination directe, double élimination, toutes rondes, système suisse (avec départages Buchholz et Sonneborn-Berger), groupes GSL de 4 joueurs et Battle Royale avec barème configurable.',
    },
    {
      question: 'Quels jeux puis-je organiser ?',
      answer:
        'Tous les jeux du catalogue (eFootball, FC, Street Fighter, Tekken, Valorant, Free Fire, Call of Duty Mobile…) en 1v1 jusqu’au 5v5.',
    },
    {
      question: 'Comment fonctionnent les gains et inscriptions payantes ?',
      answer:
        'Tous les montants sont affichés en FCFA, sans décimales. Les paiements en ligne seront bientôt disponibles.',
    },
    {
      question: 'Qu’est-ce qu’un espace organisateur ?',
      answer:
        'C’est la page officielle de votre club, salle ou communauté. Elle regroupe vos couleurs, vos tournois, vos sponsors, vos classements et vos statistiques.',
    },
    {
      question: 'Comment démarrer rapidement ?',
      answer:
        'Connectez-vous avec Google, créez votre espace puis publiez un premier tournoi en quatre informations : jeu, nom, format d’équipe et date de début.',
    },
    {
      question: 'Comment obtenir de l’aide pendant un tournoi ?',
      answer:
        'Les joueurs peuvent appeler un arbitre depuis le salon de match. Toutes les demandes remontent dans la régie de l’organisateur et dans le suivi des tickets de votre espace.',
    },
  ],
  contactTitle: 'Contacter l’équipe',
  contactSubtitle:
    'Une question sur un événement local ou un partenariat ? Envoyez un message ci-dessous.',
  contactSignInHint: 'Connectez-vous avec Google pour envoyer un message à l’équipe.',
  contactSent: 'Votre message a bien été transmis.',
  contactFields: {
    name: 'Votre nom ou organisation',
    email: 'Adresse e-mail de contact',
    subject: 'Sujet',
    message: 'Message',
    submit: 'Envoyer le message',
    sending: 'Envoi…',
  },
} as const;

export const rankingsText = {
  pageTitle: 'Classements',
  subtitle: 'Ladders permanents par saisons avec progression Elo (départ 1000, K = 32).',
  createTitle: 'Créer un classement',
  createBtn: 'Nouveau classement',
  allGames: 'Tous les jeux',
  allSeasons: 'Toutes les saisons',
  joinBtn: 'Rejoindre le classement',
  joinedLabel: 'Inscrit dans ce classement',
  emptyTitle: 'Aucun classement actif pour le moment',
  emptyDesc: 'Les organisateurs peuvent ouvrir un ladder saisonnier rattaché à leur espace.',
  recordMatchTitle: 'Enregistrer un résultat',
  recordBtn: 'Valider et mettre à jour l’Elo',
  resetSeasonTitle: 'Nouvelle saison',
  resetSeasonBtn: 'Remettre à zéro et archiver',
  resetSeasonPlaceholder: 'Ex. Saison 2 — 2027',
  closeOpponentsTitle: 'Adversaires de niveau proche',
  historyTitle: 'Dernières rencontres',
  archivedSeasonsLabel: 'Saisons archivées',
  columns: {
    rank: '#',
    player: 'Joueur',
    elo: 'Elo',
    record: 'V / D',
    streak: 'Série',
    peak: 'Record',
  },
} as const;

export const spaceEnhancementsText = {
  tabs: {
    tournaments: 'Tournois',
    stats: 'Statistiques',
    sponsors: 'Sponsors & thème',
    tickets: 'Support',
  },
  statsTitle: 'Statistiques de l’espace',
  statsEmpty: 'Créez un tournoi pour voir apparaître vos premiers indicateurs.',
  statsLabels: {
    tournaments: 'Tournois créés',
    completed: 'Terminés',
    registrations: 'Inscriptions',
    checkInRate: 'Taux de check-in',
    forfeits: 'Forfaits',
    disputes: 'Litiges actifs',
    uniquePlayers: 'Joueurs uniques',
    returningPlayers: 'Joueurs récurrents',
  },
  sponsorsTitle: 'Partenaires et sponsors',
  sponsorsEmpty: 'Aucun sponsor configuré pour cet espace.',
  sponsorsAddBtn: 'Ajouter le sponsor',
  sponsorsRemove: 'Retirer',
  themeTitle: 'Couleurs et présentation',
  themeSaveBtn: 'Enregistrer l’apparence',
  themeSaved: 'Apparence et sponsors enregistrés.',
  embedTitle: 'Intégrer un tableau',
  embedHint: 'Copiez ce lien épuré pour afficher un tournoi en direct sur un écran ou un site.',
  embedCopyBtn: 'Copier le lien d’intégration',
  embedCopied: 'Lien d’intégration copié',
  ticketsTitle: 'Demandes de support',
  ticketsEmpty: 'Aucune demande d’assistance pour cet espace.',
} as const;

export const offlineText = {
  installApp: 'Installer l’application',
  installIosBtn: 'Installer sur iPhone',
  iosTitle: 'Installer Arène 228',
  iosStep1: 'Touchez le bouton Partager dans la barre de Safari.',
  iosStep2: 'Sélectionnez « Sur l’écran d’accueil » puis validez.',
  close: 'Fermer',
  offlineBanner: 'Mode hors ligne — Affichage des données en mémoire.',
} as const;
