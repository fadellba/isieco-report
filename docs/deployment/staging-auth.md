# Auth staging sans e-mail

## Objectif et périmètre

Le projet staging peut fonctionner temporairement sans serveur SMTP vérifié afin de tester l'inscription citoyenne et la création administrative de comptes. Cette configuration est strictement réservée au projet Supabase staging `mlhbdautaxufubaybzyt` et au service API staging.

Ne pas appliquer cette configuration à la production. La confirmation d'adresse e-mail reste une protection nécessaire avant toute ouverture publique.

## 1. Inscription citoyenne sans confirmation

Dans le Dashboard Supabase du projet staging :

1. Ouvrir **Authentication → Providers → Email**.
2. Désactiver **Confirm email**.
3. Enregistrer la configuration.

Les inscriptions citoyennes sont alors confirmées automatiquement par Supabase Auth. Le code applicatif continue d'attribuer uniquement le rôle `CITOYEN` côté serveur. Aucun e-mail de confirmation n'est requis pour se connecter.

Cette option ne règle pas l'envoi des e-mails de récupération de mot de passe, de changement d'adresse ou d'autres notifications Auth. Ces parcours restent dépendants du SMTP.

## 2. Création de comptes par l'administrateur sans invitation

Dans **Render → isieco-api-staging → Environment**, définir :

```text
AUTH_EMAIL_INVITATIONS_ENABLED=false
```

Puis redéployer le service API staging.

Le back-office détecte le mode `INITIAL_PASSWORD` via `GET /api/v1/accounts/provisioning-mode` et demande un mot de passe initial (12 caractères minimum). L'API crée directement l'utilisateur via Supabase Admin `createUser`, avec `email_confirm=true`. Cette opération ne déclenche pas d'e-mail. Le compte métier et son premier rôle sont ensuite créés dans la même transaction que leur journalisation d'audit.

L'administrateur doit communiquer le mot de passe au titulaire par un canal sûr. Utiliser uniquement des comptes de test et des mots de passe qui ne sont utilisés nulle part ailleurs. Le mot de passe n'est ni stocké dans le profil métier ni recopié dans le journal d'audit.

Pour rétablir l'envoi normal des invitations, remettre `AUTH_EMAIL_INVITATIONS_ENABLED=true` ou supprimer la variable, puis redéployer l'API. Le mode normal utilise `inviteUserByEmail`.

## 3. Retour au fonctionnement normal

Avant la production ou une démonstration avec de vrais utilisateurs :

- réactiver **Confirm email** dans Supabase Production ;
- configurer un fournisseur SMTP transactionnel et faire vérifier son domaine expéditeur ;
- publier les enregistrements DNS demandés par le fournisseur (SPF, DKIM et DMARC selon ses recommandations) ;
- activer `AUTH_EMAIL_INVITATIONS_ENABLED=true` sur l'API de production ;
- tester inscription, invitation, confirmation, récupération et changement de mot de passe.

La configuration staging sans e-mail n'est pas un contournement permanent du SMTP. Mailtrap ou tout autre fournisseur doit avoir un domaine expéditeur validé avant de reprendre ces parcours.

## 4. Limites connues en mode staging sans e-mail

- Les liens d'invitation ne sont pas envoyés ; le mot de passe est défini par l'administrateur pendant la création.
- L'inscription citoyenne peut se faire sans confirmation e-mail si **Confirm email** est désactivé sur le projet staging.
- Les e-mails de récupération de mot de passe et les notifications Auth restent indisponibles sans SMTP fonctionnel.
- Les comptes créés en mode `INITIAL_PASSWORD` sont déjà confirmés. Ils ne prouvent donc pas le parcours de vérification d'adresse e-mail.
- Ce mode n'est pas adapté aux comptes réels, aux données personnelles réelles ni à la production.
