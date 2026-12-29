import type { Locale } from './LocaleContext';
import type {
  MatchState,
  ParticipantStatus,
  TournamentFormat,
  TournamentStatus,
} from '../domain/types';

export interface UiDictionary {
  brand: string;
  skipToContent: string;
  nav: {
    home: string;
    tournaments: string;
    rankings: string;
    spaces: string;
    organizers: string;
    payments: string;
    profile: string;
    more: string;
    signedOut: string;
    currencyLabel: string;
    mobileNavLabel: string;
    desktopNavLabel: string;
    langSwitchLabel: string;
  };
  home: {
    eyebrow: string;
    title: string;
    subtitle: string;
    createBtn: string;
    joinBtn: string;
    openTournamentsTitle: string;
    seeAll: string;
    loading: string;
    emptyText: string;
    emptySignIn: string;
    quickStatsFormats: string;
    quickStatsMatchRoom: string;
    quickStatsOffline: string;
    quickLinksTitle: string;
    quickLinksSpacesDesc: string;
    quickLinksRankingsDesc: string;
    quickLinksOrganizersDesc: string;
  };
  tournaments: {
    title: string;
    subtitle: string;
    createBtn: string;
    signInBtn: string;
    mineTitle: string;
    publicTitle: string;
    loading: string;
    loadError: string;
    emptyTitle: string;
    emptyDesc: string;
    detailBack: string;
    copyLink: string;
    linkCopied: string;
    tabBracket: string;
    tabParticipants: string;
    tabControlRoom: string;
    tabOrganization: string;
    exportBtn: string;
    exportStandingsCsv: string;
    exportMatchesCsv: string;
    exportJson: string;
    exportedNotice: string;
    prizePrefix: string;
    confirmedSuffix: string;
    placesSuffix: string;
    waitlistSuffix: string;
    officialWinner: string;
    noBracketTitle: string;
    noBracketDesc: string;
    openMatchRoom: string;
    openOrEdit: string;
    pinnedNextMatch: string;
    formats: Record<TournamentFormat, string>;
    statuses: Record<TournamentStatus, string>;
    participantStatuses: Record<ParticipantStatus, string>;
    matchStatuses: Record<MatchState, string>;
  };
  profile: {
    title: string;
    loading: string;
    signedOutTitle: string;
    signedOutBody: string;
    signInBtn: string;
    signOutBtn: string;
    publicTitle: string;
    privateTitle: string;
    privateNotice: string;
    saveBtn: string;
    saving: string;
    saved: string;
    saveError: string;
    fields: {
      displayName: string;
      handle: string;
      skillLevel: string;
      preferredRole: string;
      gameAccounts: string;
      gameAccountsPlaceholder: string;
      bio: string;
      bioPlaceholder: string;
      email: string;
      timezone: string;
    };
    paymentsSoon: string;
  };
  payments: {
    title: string;
    subtitle: string;
    status: string;
    emptyTitle: string;
    emptyDesc: string;
    action: string;
    currencyLabel: string;
    currencyValue: string;
    availabilityLabel: string;
    availabilityValue: string;
  };
  standings: {
    title: string;
    rank: string;
    player: string;
    played: string;
    wins: string;
    draws: string;
    losses: string;
    diff: string;
    score: string;
    scheduleTitle: string;
    roundPrefix: string;
    nextSwissRound: string;
  };
  rankings: {
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyDesc: string;
    signInBtn: string;
    createBtn: string;
    allGames: string;
    allSeasons: string;
    openBtn: string;
  };
}

const FR: UiDictionary = {
  brand: 'Arène 228',
  skipToContent: 'Aller au contenu principal',
  nav: {
    home: 'Accueil',
    tournaments: 'Tournois',
    rankings: 'Classements',
    spaces: 'Mes espaces',
    organizers: 'Organisateurs',
    payments: 'Paiements',
    profile: 'Profil',
    more: 'Plus',
    signedOut: 'Non connecté',
    currencyLabel: 'Devise : FCFA',
    mobileNavLabel: 'Navigation mobile',
    desktopNavLabel: 'Navigation principale',
    langSwitchLabel: 'Changer de langue',
  },
  home: {
    eyebrow: 'Arène 228',
    title: 'Votre arène e-sport, prête sur mobile',
    subtitle:
      'Créez vos tableaux, suivez les classements et validez chaque score en direct depuis un seul endroit.',
    createBtn: 'Créer un tournoi',
    joinBtn: 'Rejoindre',
    openTournamentsTitle: 'Tournois ouverts',
    seeAll: 'Tout voir',
    loading: 'Chargement des tournois…',
    emptyText: 'Aucun tournoi ouvert pour le moment.',
    emptySignIn: 'Se connecter',
    quickStatsFormats: '6 formats de compétition',
    quickStatsMatchRoom: 'Feuille de match en direct',
    quickStatsOffline: 'Export CSV & JSON intégré',
    quickLinksTitle: 'Accès rapide',
    quickLinksSpacesDesc: 'Gérez vos communautés, sponsors et statistiques.',
    quickLinksRankingsDesc: 'Ladders saisonniers avec progression Elo.',
    quickLinksOrganizersDesc: 'Guide, cas d’usage et questions fréquentes.',
  },
  tournaments: {
    title: 'Tournois',
    subtitle: 'Retrouvez les compétitions ouvertes, les tableaux et les résultats officiels.',
    createBtn: 'Créer un tournoi',
    signInBtn: 'Se connecter avec Google',
    mineTitle: 'Mes tournois organisés',
    publicTitle: 'Tournois ouverts',
    loading: 'Chargement…',
    loadError: 'Impossible de charger les tournois pour le moment.',
    emptyTitle: 'Aucun tournoi pour le moment',
    emptyDesc: 'Les tournois publiés apparaîtront ici dès leur ouverture.',
    detailBack: 'Retour aux tournois',
    copyLink: 'Copier le lien',
    linkCopied: 'Lien copié',
    tabBracket: 'Tableau',
    tabParticipants: 'Participants',
    tabControlRoom: 'Salle de régie',
    tabOrganization: 'Organisation',
    exportBtn: 'Exporter',
    exportStandingsCsv: 'Classement (CSV)',
    exportMatchesCsv: 'Feuille de match (CSV)',
    exportJson: 'Sauvegarde complète (JSON)',
    exportedNotice: 'Export téléchargé.',
    prizePrefix: 'Prix',
    confirmedSuffix: 'confirmé(s)',
    placesSuffix: 'places',
    waitlistSuffix: 'en attente',
    officialWinner: 'Vainqueur officiel',
    noBracketTitle: 'Le tableau n’est pas encore généré',
    noBracketDesc: 'Les rencontres s’afficheront ici dès le lancement après le check-in.',
    openMatchRoom: 'Salon de match',
    openOrEdit: 'Ouvrir / corriger',
    pinnedNextMatch: 'Mon prochain match',
    formats: {
      single_elim: 'Élimination directe',
      double_elim: 'Double élimination',
      round_robin: 'Toutes rondes',
      swiss: 'Système suisse',
      gsl: 'Groupes GSL (4)',
      battle_royale: 'Battle Royale',
    },
    statuses: {
      draft: 'Brouillon',
      published: 'Publié',
      registration: 'Inscriptions ouvertes',
      checkin: 'Check-in ouvert',
      seeding: 'Seeding',
      running: 'En cours',
      completed: 'Terminé',
      cancelled: 'Annulé',
    },
    participantStatuses: {
      registered: 'Inscrit',
      waitlist: 'Liste d’attente',
      checked_in: 'Confirmé',
      disqualified: 'Disqualifié',
      withdrawn: 'Désinscrit',
    },
    matchStatuses: {
      waiting: 'En attente',
      ready: 'Prêt',
      ongoing: 'En cours',
      dispute: 'Litige',
      completed: 'Validé',
      cancelled: 'Annulé',
    },
  },
  profile: {
    title: 'Profil',
    loading: 'Vérification de votre session…',
    signedOutTitle: 'Vous n’êtes pas connecté',
    signedOutBody:
      'Connectez-vous avec votre compte Google pour créer et mettre à jour votre profil Arène 228.',
    signInBtn: 'Se connecter avec Google',
    signOutBtn: 'Se déconnecter',
    publicTitle: 'Mon profil',
    privateTitle: 'Mes informations privées',
    privateNotice:
      'Ces informations restent strictement confidentielles et ne sont visibles que par vous.',
    saveBtn: 'Enregistrer',
    saving: 'Enregistrement…',
    saved: 'Profil enregistré.',
    saveError: 'L’enregistrement a échoué. Vérifiez les champs saisis.',
    fields: {
      displayName: 'Nom affiché',
      handle: 'Pseudonyme',
      skillLevel: 'Niveau estimé',
      preferredRole: 'Rôle principal',
      gameAccounts: 'Comptes de jeu',
      gameAccountsPlaceholder: 'Pseudo#1234, identifiant',
      bio: 'Présentation',
      bioPlaceholder: 'Quelques mots sur votre parcours',
      email: 'Adresse email vérifiée',
      timezone: 'Fuseau horaire',
    },
    paymentsSoon: 'Bientôt disponible',
  },
  payments: {
    title: 'Paiements',
    subtitle: 'Suivi transparent des frais et dotations en franc CFA (FCFA).',
    status: 'Bientôt disponible',
    emptyTitle: 'Aucun paiement en ligne actif pour le moment',
    emptyDesc:
      'Aucun encaissement n’est effectué dans l’application tant que le service de paiement réel n’est pas activé.',
    action: 'Voir les tournois',
    currencyLabel: 'Devise affichée',
    currencyValue: 'FCFA (sans décimales)',
    availabilityLabel: 'Disponibilité',
    availabilityValue: 'Bientôt disponible',
  },
  standings: {
    title: 'Classement',
    rank: 'Rang',
    player: 'Joueur',
    played: 'J',
    wins: 'V',
    draws: 'N',
    losses: 'D',
    diff: 'Diff',
    score: 'Pts',
    scheduleTitle: 'Rencontres par ronde',
    roundPrefix: 'Ronde',
    nextSwissRound: 'Générer la ronde suivante',
  },
  rankings: {
    title: 'Classements',
    subtitle: 'Ladders permanents par saisons avec progression Elo (départ 1000, K = 32).',
    emptyTitle: 'Aucun classement actif pour le moment',
    emptyDesc: 'Les organisateurs peuvent ouvrir un ladder saisonnier rattaché à leur espace.',
    signInBtn: 'Se connecter avec Google',
    createBtn: 'Créer un classement',
    allGames: 'Tous les jeux',
    allSeasons: 'Toutes les saisons',
    openBtn: 'Ouvrir le classement',
  },
};

const EN: UiDictionary = {
  brand: 'Arène 228',
  skipToContent: 'Skip to main content',
  nav: {
    home: 'Home',
    tournaments: 'Tournaments',
    rankings: 'Rankings',
    spaces: 'My spaces',
    organizers: 'Organizers',
    payments: 'Payments',
    profile: 'Profile',
    more: 'More',
    signedOut: 'Signed out',
    currencyLabel: 'Currency: FCFA',
    mobileNavLabel: 'Mobile navigation',
    desktopNavLabel: 'Primary navigation',
    langSwitchLabel: 'Switch language',
  },
  home: {
    eyebrow: 'Arène 228',
    title: 'Your e-sports arena, built for mobile',
    subtitle:
      'Generate brackets, track live standings, and validate every match result from one sleek workspace.',
    createBtn: 'Create tournament',
    joinBtn: 'Join',
    openTournamentsTitle: 'Open tournaments',
    seeAll: 'View all',
    loading: 'Loading tournaments…',
    emptyText: 'No open tournaments right now.',
    emptySignIn: 'Sign in',
    quickStatsFormats: '6 competition formats',
    quickStatsMatchRoom: 'Live match sheet',
    quickStatsOffline: 'CSV & JSON data export',
    quickLinksTitle: 'Quick access',
    quickLinksSpacesDesc: 'Manage communities, sponsors, and analytics.',
    quickLinksRankingsDesc: 'Seasonal ladders powered by Elo ratings.',
    quickLinksOrganizersDesc: 'Overview, use cases, and frequently asked questions.',
  },
  tournaments: {
    title: 'Tournaments',
    subtitle: 'Browse open competitions, live brackets, and official match sheets.',
    createBtn: 'Create tournament',
    signInBtn: 'Sign in with Google',
    mineTitle: 'My organized tournaments',
    publicTitle: 'Open tournaments',
    loading: 'Loading…',
    loadError: 'Unable to load tournaments right now.',
    emptyTitle: 'No tournaments yet',
    emptyDesc: 'Published tournaments will appear here as soon as they open.',
    detailBack: 'Back to tournaments',
    copyLink: 'Copy link',
    linkCopied: 'Link copied',
    tabBracket: 'Bracket',
    tabParticipants: 'Participants',
    tabControlRoom: 'Control room',
    tabOrganization: 'Manage',
    exportBtn: 'Export',
    exportStandingsCsv: 'Standings (CSV)',
    exportMatchesCsv: 'Match sheet (CSV)',
    exportJson: 'Full backup (JSON)',
    exportedNotice: 'Export downloaded.',
    prizePrefix: 'Prize',
    confirmedSuffix: 'checked in',
    placesSuffix: 'spots',
    waitlistSuffix: 'waitlisted',
    officialWinner: 'Official champion',
    noBracketTitle: 'Bracket not generated yet',
    noBracketDesc: 'Matches will appear here once the organizer launches after check-in.',
    openMatchRoom: 'Match room',
    openOrEdit: 'Open / edit',
    pinnedNextMatch: 'My next match',
    formats: {
      single_elim: 'Single elimination',
      double_elim: 'Double elimination',
      round_robin: 'Round robin',
      swiss: 'Swiss system',
      gsl: 'GSL Groups (4)',
      battle_royale: 'Battle Royale',
    },
    statuses: {
      draft: 'Draft',
      published: 'Published',
      registration: 'Registration open',
      checkin: 'Check-in open',
      seeding: 'Seeding',
      running: 'Live',
      completed: 'Completed',
      cancelled: 'Cancelled',
    },
    participantStatuses: {
      registered: 'Registered',
      waitlist: 'Waitlist',
      checked_in: 'Checked in',
      disqualified: 'Disqualified',
      withdrawn: 'Withdrawn',
    },
    matchStatuses: {
      waiting: 'Pending',
      ready: 'Ready',
      ongoing: 'Live',
      dispute: 'Dispute',
      completed: 'Verified',
      cancelled: 'Cancelled',
    },
  },
  profile: {
    title: 'Profile',
    loading: 'Checking session…',
    signedOutTitle: 'You are not signed in',
    signedOutBody:
      'Sign in with Google to create and update your Arène 228 player or organizer profile.',
    signInBtn: 'Sign in with Google',
    signOutBtn: 'Sign out',
    publicTitle: 'My profile',
    privateTitle: 'Private information',
    privateNotice: 'These details remain strictly private and are only visible to you.',
    saveBtn: 'Save',
    saving: 'Saving…',
    saved: 'Profile saved.',
    saveError: 'Unable to save profile. Please review the fields.',
    fields: {
      displayName: 'Display name',
      handle: 'Handle',
      skillLevel: 'Skill level',
      preferredRole: 'Primary role',
      gameAccounts: 'Game accounts',
      gameAccountsPlaceholder: 'Player#1234, ID',
      bio: 'Bio',
      bioPlaceholder: 'A few words about your competitive background',
      email: 'Verified email',
      timezone: 'Time zone',
    },
    paymentsSoon: 'Coming soon',
  },
  payments: {
    title: 'Payments',
    subtitle: 'Transparent entry and prize displays in CFA francs (FCFA).',
    status: 'Coming soon',
    emptyTitle: 'No online payments active yet',
    emptyDesc:
      'No in-app charges are processed until a live payment provider is connected.',
    action: 'Browse tournaments',
    currencyLabel: 'Display currency',
    currencyValue: 'FCFA (no decimals)',
    availabilityLabel: 'Availability',
    availabilityValue: 'Coming soon',
  },
  standings: {
    title: 'Standings',
    rank: 'Rank',
    player: 'Player',
    played: 'P',
    wins: 'W',
    draws: 'D',
    losses: 'L',
    diff: 'Diff',
    score: 'Pts',
    scheduleTitle: 'Matches by round',
    roundPrefix: 'Round',
    nextSwissRound: 'Generate next round',
  },
  rankings: {
    title: 'Rankings',
    subtitle: 'Persistent seasonal ladders with Elo ratings (start 1000, K = 32).',
    emptyTitle: 'No active rankings yet',
    emptyDesc: 'Organizers can launch a seasonal ladder linked to their space.',
    signInBtn: 'Sign in with Google',
    createBtn: 'Create ladder',
    allGames: 'All games',
    allSeasons: 'All seasons',
    openBtn: 'Open ranking',
  },
};

export function getUiText(locale: Locale): UiDictionary {
  return locale === 'en' ? EN : FR;
}
