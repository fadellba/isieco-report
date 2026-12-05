# Module Verification

Vérification indépendante du résultat terrain, consultation des preuves, demande de reprise et clôture contrôlée des dossiers.

## Invariants métier

- Une seule décision est possible pour la dernière soumission d'intervention. Une vérification est applicable lorsque `dateVerification >= dateSoumissionCompteRendu) ; une soumission ultérieure redevient vérifiable.
- Le vérificateur ne peut pas vérifier sa propre intervention (séparation des tâches). Les interventions qu’il a lui-même renseignées sont exclues de la file et du détail en attente.
- `CONFORME` est réservé à un résultat terrain `TERMINEE` et exige au moins une photo `APRES_INTERVENTION` de l'agent. Les photos du signalement citoyen représentent séparément l'état initial ; aucune photo `AVANT_INTERVENTION` de l'agent n'est requise. Les résultats `PARTIELLE` et `IMPOSSIBLE` nécessitent une reprise motivée.
- `A_REPRENDRE` exige un motif ; l'affectation reste active et l'état `REPRISE` autorise une nouvelle intervention.
- Une décision `CONFORME` clôt l'affectation, passe le contenu à `TERMINE`, et journalise la décision.
- Le dossier est clôturé uniquement lorsqu'il ne reste aucun contenu actif dont la prise en charge n'est pas `TERMINE`. Les contenus retirés sont exclus de ce calcul.
- La vérification, les mises à jour de l'affectation/contenu/dossier et les événements métier sont atomiques dans une transaction sérialisable.

## Routes API

Toutes les routes sont préfixées par `/api/v1`, authentifiées par Supabase Auth et protégées par `VERIFICATEUR_CLOTURE`.

| Méthode | Route | Description |
|---|---|---|
| GET | `/verification/pending` | File paginée des dernières soumissions non vérifiées |
| GET | `/verification/assignments/:idAffectation` | Détail du dernier compte rendu en attente, avec métadonnées des photos |
| GET | `/verification/assignments/:idAffectation/photos/:idPhotoIntervention/url` | URL signée de 60 secondes pour une photo de la dernière intervention en attente |
| GET | `/verification/assignments/:idAffectation/citizen-photos/:idPhotoSignalement/url` | URL signée de 60 secondes pour une photo citoyenne du dossier rattaché |
| POST | `/verification/assignments/:idAffectation/decision` | Valide la résolution ou demande une reprise |

## Accès aux preuves

La file de vérification expose séparément les photos initiales des signalements citoyens et les photos après intervention de l'agent terrain ; elle ne révèle jamais les chemins Storage. Le vérificateur obtient une URL signée après contrôle de la dernière soumission en attente, de l'association entre la photo et l'intervention, de l'expiration du média et de la séparation des tâches. La consultation n'est pas un flux public.

## Limites

Le vérificateur ne modifie pas les affectations opérationnelles directement en dehors de sa décision. Une demande de reprise ne réouvre pas une affectation refusée par l'équipe, et une décision conforme ne clôture pas un dossier ayant d'autres contenus actifs non terminés. La commande de purge est disponible et doit être planifiée par Cron dans l'environnement d'hébergement. Les workflows d'approbation/publication des variantes photo restent à développer.
