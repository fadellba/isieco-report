# Résolution des localités à partir du GPS

Le back-office peut afficher une localité estimée lorsqu'un signalement ou un dossier possède des coordonnées, mais qu'aucun repère textuel n'a été saisi.

## Fonctionnement

- Le front appelle `GET /api/v1/locations/reverse` uniquement lorsqu'un détail est ouvert ou qu'un élément est sélectionné dans le centre de commandement.
- L'API NestJS interroge le fournisseur configuré par `GEOCODING_ENDPOINT`. Le fournisseur par défaut est Nominatim / OpenStreetMap.
- Les résultats sont mis en cache 30 jours dans le processus API.
- Les requêtes sont sérialisées avec un intervalle minimal d'une seconde par processus.
- Le libellé retourné est une estimation destinée à faciliter la lecture. Les coordonnées GPS originales restent les données de référence et ne sont pas modifiées.
- L'interface conserve l'affichage des coordonnées et présente l'attribution OpenStreetMap lorsqu'une localité a été résolue.

## Configuration

Variables facultatives côté API :

- `GEOCODING_ENDPOINT` : URL du service de reverse geocoding. Par défaut : `https://nominatim.openstreetmap.org/reverse`.
- `GEOCODING_USER_AGENT` : identifiant explicite de l'application envoyé au fournisseur.

La politique publique Nominatim limite l'usage à une requête par seconde pour l'application, exige un User-Agent identifiable, l'attribution visible et la mise en cache. Ne pas utiliser ce mécanisme pour géocoder en masse, précharger une zone ou suivre les déplacements. Pour plusieurs instances API, le cache et le limiteur en mémoire ne sont pas partagés : configurer un limiteur/cache distribué ou un fournisseur adapté avant toute montée en charge horizontale.

## Confidentialité

Lorsqu'aucun repère textuel n'a été saisi, les coordonnées envoyées au service de géocodage sont transmises au fournisseur configuré afin d'obtenir un libellé de localité. Le déploiement doit intégrer cette transmission à sa notice d'information et à son analyse de protection des données. Un fournisseur interne ou contractuellement approuvé peut être configuré sans modifier le contrat API.
