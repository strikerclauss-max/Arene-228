# Spécification de sécurité Firestore — Arène 228 (Phase 0)

## 1. Invariants de données
1. **Refus par défaut** : Toute collection non explicitement autorisée est refusée en lecture et en écriture.
2. **Séparation PII** : L'email et le solde fictif vivent uniquement sous `/users/{userId}/private/info`, jamais dans `/users/{userId}`.
3. **Intégrité d'identité** : Tout champ `uid`, `ownerId`, `authorId` ou `captainId` doit correspondre exactement à `request.auth.uid` à la création et reste immuable à la mise à jour.
4. **Email vérifié** : Toute écriture authentifiée exige `request.auth.token.email_verified == true`.
5. **Autorité sur les résultats et les soldes** : Les clients ne peuvent pas modifier directement `/tournaments/{t}/matches/{m}`, `/stages/{s}`, `/ladders/{l}`, ni `/spaces/{s}/ledger/{e}`. Seuls les administrateurs plateforme vérifiés (en attendant la migration hors Starter Tier pour un backend Admin SDK) ou le futur serveur autoritatif écrivent ces documents.
6. **Registre en ajout seul** : `/spaces/{spaceId}/ledger/{entryId}` interdit `update` et `delete` pour tous les clients.
7. **Champs stricts & bornes** : Chaque création valide `hasAll` + `hasOnly`, chaque mise à jour passe par `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)`, et chaque chaîne/liste possède une limite de taille.
8. **Requêtes `list` bornées par la règle** : Aucune règle `allow list: if isSignedIn();` sans contrainte sur `resource.data`.

## 2. Les 12 charges utiles malveillantes (« Dirty Dozen »)
1. **Usurpation d'identité (Shadow UID)** : `CREATE /users/userA` avec `{ "uid": "userB", ... }` -> REFUS (`PERMISSION_DENIED`).
2. **Injection de champ fantôme (Shadow Update)** : `UPDATE /users/userA` avec `{ "displayName": "Ok", "isAdmin": true }` -> REFUS (`hasOnly` + blueprint).
3. **Lecture PII croisée** : `GET /users/victim/private/info` par `attacker` -> REFUS (`isOwner(userId)`).
4. **Email administrateur non vérifié** : Écriture sur `/games/val` avec `email: "mickjohnygames790@gmail.com"` mais `email_verified: false` -> REFUS.
5. **Modification de score directe par un joueur** : `UPDATE /tournaments/t1/matches/m1` avec `{ "winnerId": "attacker", "state": "completed" }` -> REFUS (`isAdmin()`).
6. **Altération du registre financier fictif** : `UPDATE` ou `DELETE /spaces/s1/ledger/e1` -> REFUS (`allow update, delete: if false`).
7. **Création de ticket au nom d'un autre joueur** : `CREATE /tickets/tk1` avec `{ "authorId": "victim" }` -> REFUS (`incoming().authorId == request.auth.uid`).
8. **Escalade de rôle dans un espace** : `CREATE /spaces/s1/members/attacker` avec `{ "role": "owner" }` par un non-propriétaire -> REFUS.
9. **Empoisonnement d'identifiant (ID Poisoning)** : `CREATE /teams/<string de 300 caractères>` -> REFUS (`isValidId`).
10. **Falsification de timestamp** : `CREATE /tickets/tk2` avec `createdAt` daté de l'an 2099 -> REFUS (`incoming().createdAt == request.time`).
11. **Tableau géant (Denial of Wallet)** : `CREATE /teams/tm1` avec `rosterIds` contenant 500 UIDs -> REFUS (`rosterIds.size() <= 10`).
12. **Écriture sur match terminé (Terminal State Locking)** : `CREATE /tournaments/t1/matches/mDone/reports/r9` alors que `match.state == 'completed'` -> REFUS.

## 3. Matrice de relation
- `/spaces/{spaceId}/members/{memberId}` dérive sa gouvernance du parent `/spaces/{spaceId}` (`ownerId == request.auth.uid`).
- `/tournaments/{tournamentId}/participants/{participantId}` vérifie `exists(/tournaments/{tournamentId})` à la création.
- `/tournaments/{tournamentId}/matches/{matchId}/reports/{reportId}` vérifie l'état du match parent (`state != 'completed' && state != 'cancelled'`).
