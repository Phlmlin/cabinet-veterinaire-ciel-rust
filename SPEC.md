# Cabinet Vétérinaire CIEL — spécification de migration

Référence du 11 décembre 2026. Cette spécification décrit le projet récupéré à Owendo, ses interfaces et sa base PostgreSQL. La migration vise un second projet généré par `laravel new cabinet-veterinaire-ciel-rust --rust`, avec Inertia, React et Tailwind CSS v4. Les conventions de stockage, contrôleurs, formulaires, tests et assemblage seront celles du squelette effectivement produit. Aucune convention PHP n’est présumée. Les identifiants techniques des objets ci-dessous désignent le système source.

## Périmètre et source de vérité

La vitrine publique, l’espace propriétaire et le logiciel interne partagent la même identité visuelle, les mêmes dossiers, les mêmes disponibilités et les mêmes paramètres. Le code React/TanStack, le SQL actif, les règles de visibilité et les chaînes FR/EN sont les références de comparaison. Les documents PRODUCT.md et DESIGN.md expliquent l’intention. Les propositions de REVUE-PRESENTATION.md restent distinctes du comportement existant. Les journaux utilisateurs, mots de passe, jetons, données vétérinaires et documents du cabinet ne constituent pas des données de démonstration.

Le schéma Drizzle TypeScript est vide. Pour reconstituer la base initiale, la source utilise les migrations SQL de supabase/migrations, les correctifs de drizzle/migrations puis scripts/neon-clinic.sql, avec les substitutions documentées dans scripts/init-neon.mjs. Conserver l’effet final de cette succession, y compris les restrictions ultérieures, les horaires et les paramètres initiaux. L’annexe PostgreSQL relève le schéma effectif, ses contraintes et son comportement transactionnel. Aucune migration de données de production n’est nécessaire pour mesurer la parité fonctionnelle sur des jeux fictifs.

## Acteurs, identité et autorisations

| Acteur | Entrée et périmètre | Résultat attendu |
|---|---|---|
| Visiteur | Vitrine, prise de rendez-vous, demandes de suivi, consultation des créneaux et informations publiques | Une demande entre dans le circuit du cabinet sans compte obligatoire. |
| Client | Compte actif vérifié, portail et factures dont il est propriétaire | Le rattachement par profile_id détermine les animaux, actes et documents visibles. Le portail gère le cas du compte sans fiche. |
| Secrétaire | Personnel actif, agenda, dossiers, soins, suivis, facturation, caisse et lectures ou actions autorisées par section | La visibilité des écrans et des boutons suit les rôles, les opérations serveur et PostgreSQL vérifient les droits indépendamment. |
| Administrateur | Droits du personnel, administration des comptes, paramètres, journal et opérations sensibles | Autorisation exigée pour gérer les rôles, mots de passe du personnel, réglages, achats et réinitialisations soumis à ce rôle. |

Les rôles persistés sont admin, secretaire et client. Un employé RH et un utilisateur habilité sont deux entités distinctes. Le titre de vétérinaire en vitrine n’implique pas un quatrième rôle technique. Préserver is_active, la garde du dernier administrateur applicable, le contrôle du propriétaire d’une facture et le refus des accès directs aux écrans réservés.

Conserver l’inscription avec nom, la vérification de l’e-mail par code, la connexion e-mail/mot de passe et le parcours Google présent dans la source, le renvoi de code, la récupération de mot de passe, la déconnexion, l’édition de compte et la restauration de session après rechargement. Le profil est initialisé pour l’identité vérifiée. L’adresse initialement réservée à l’administration ne confère le rôle qu’après vérification. Les jetons périmés entraînent un rafraîchissement contrôlé puis, en cas d’échec, un retour à la connexion. Une désactivation interdit le back-office. L’annexion du dossier après une réservation utilise un jeton signé à durée limitée et un rattachement en attente conservé par le navigateur. Tester séparément fiche déjà liée, déjà existante sans compte, nouvelle fiche, jeton invalide et compte désactivé. Les fichiers privés et l’accès serveur ne doivent jamais recevoir leurs autorisations depuis un rôle déclaré dans le formulaire.

## Parcours métier

### Représentations de CIEL

L’historique et les affectations existants appartiennent à Owendo. L’administratrice crée chaque nouvelle représentation avec sa ville, sa province, son adresse et son téléphone. Elle y affecte les secrétaires, configure ses disponibilités et ouvre la réservation en ligne. Un même compte de secrétaire peut être affecté à plusieurs cabinets.

Le visiteur et le client connecté choisissent le cabinet avant la date. Les horaires, fermetures, capacités et demandes à confirmer sont propres au cabinet choisi. Le portail réunit les rendez-vous du client et indique le cabinet de chacun.

Le personnel consulte et modifie les dossiers et opérations de la représentation active. L’administratrice peut consulter toutes ses représentations ensemble et sélectionner un cabinet pour y saisir une opération. Une réservation du lundi à 8 h à Port-Gentil doit apparaître dans son agenda, laisser disponible le créneau d’Owendo et rester inaccessible à une secrétaire affectée uniquement à Owendo, y compris par lien direct.

### Fonctionnalités du cabinet

1. **Vitrine et contacts.** Reprendre l’accueil, le bandeau de rendez-vous et d’urgence, les prestations, l’équipe et les valeurs du cabinet, les demandes de contrats de suivi, les coordonnées, horaires, repères et mentions légales. Garder les liens de téléphone et de navigation, le logo par défaut ou personnalisé, les métadonnées, la destination canonique du domaine et les redirections existantes.
2. **Réserver.** Sélectionner date et créneau, préciser propriétaire, téléphone, quartier, adresse électronique facultative, animal, espèce, motif et urgence. Priorité aux exceptions datées puis aux horaires hebdomadaires. Recalculer la capacité au moment de la réservation, sérialiser l’accès au créneau et conserver le traitement particulier des urgences quand il est plein. Rapprocher propriétaire et animal conformément aux fonctions SQL. Produire un rendez-vous site à confirmer, la trace d’audit et l’état de confirmation affiché. Conserver la proposition de compte, le retour de connexion et la reprise du dossier. Limite serveur de trois demandes par téléphone sur une heure pour chacune des deux familles de formulaires publics.
3. **Contrats de suivi.** Choix ferme, particulier ou toilettage. Coordonnées et message. Le personnel traite le statut de la demande, la relie au dossier selon le flux en place et retrouve son numéro. Ces demandes sont distinctes des contrats de travail.
4. **Accueil et planning.** Tableau de bord avec rendez-vous et urgences, alertes vaccinales, demandes, indicateurs d’encaissement et de stock. Listes et vues jour, semaine et mois, filtres, compteurs de sections non lues et marquage de lecture. Confirmation, évolution du statut et édition du rendez-vous. Création interne avec client ou animal existant ou nouveau et vaccination facultative dans la même opération. Respecter les liens préremplis et les cas de jours fermés.
5. **Dossiers.** Recherche, listes, création, édition et fiches propriétaires et animaux. Coordonnées, quartier, contrats, liens de compte, numéros de dossier, espèce, caractéristiques, constantes et historique. Une consultation peut être associée à un rendez-vous. Conserver diagnostic, traitement, résumé client et note interne dans leurs emplacements respectifs. Mettre à jour les constantes de l’animal selon le déclencheur. Préserver les prescriptions, lignes de médicaments, posologie, durée, quantité, notes, brouillon et validation. Les documents présentés au propriétaire suivent le périmètre de publication de l’interface.
6. **Vaccins.** Vaccin libre ou suggéré, administration, rappel facultatif et notes. Raccourcis de rappel à 21, 30, 182 ou 365 jours. Alertes en retard, aujourd’hui, demain, jusqu’à trois ou sept jours, au-delà. Préserver les filtres dont trente jours et tous, les listes par animal, les synthèses et coordonnées du propriétaire.
7. **Portail.** Vues aperçu, nouveau rendez-vous, rendez-vous, animaux et factures. Afficher les informations du cabinet, le prochain rendez-vous, les consultations publiées, vaccins, ordonnances validées et soldes. Un client peut annuler sa propre demande encore à confirmer. Préserver le compte sans dossier, la reprise de rattachement, la page Mon compte et les liens vers les factures autorisées.
8. **Facturation et caisse.** Proforma et facture, lignes libellées avec quantités et prix, numérotation, totaux et conversion. Les paiements peuvent être partiels. Conserver les gardes contre les états incompatibles, le traitement de l’annulation et ses régularisations. Une facture à 10 000 FCFA avec 4 000 à l’émission et 6 000 au solde doit produire les états partiellement payée puis payée, et un encaissement total de 10 000. Le journal permet les opérations manuelles autorisées, les filtres et l’impression, et distingue entrées, sorties et solde.
9. **Stock et achats.** Produits, laboratoire, molécule, unité, quantité, seuil, prix, péremption et fournisseur. Entrées/sorties motivées, historique, alertes. Fournisseurs, bons d’achat, lignes et cycle de réception. Réceptionner une seule fois une commande de trois articles à 1 200 FCFA ajoute trois unités et crée une sortie de caisse de 3 600 FCFA. Préserver les droits par action et les relations entre mouvement, bon et journal.
10. **Personnel et RH.** Fiches d’employés, matricule, poste, statut, embauche, coordonnées, compte associé et historique contractuel. Contrats CDI, CDD, stage ou prestation avec dates, salaire, notes et pièce jointe. Pour le contrat courant, sélectionner celui couvrant aujourd’hui, sinon le plus récent. Signalement d’échéance à 30 jours inclus. Conserver impression, confirmation de suppression et nettoyage des fichiers. Équipe gère les comptes autorisés, rôle, activation et changement de mot de passe.
11. **Rapports et journal.** Périodes, synthèses, graphiques et détail nominatif avec rendez-vous, consultations, vaccins, factures et paiements. Distinguer facturé, payé et restant dû. Préserver le regroupement par propriétaire, les événements ordonnés et le classement par reste dû puis facturé. Export CSV et impression selon les actions présentes. Le journal permet d’identifier l’action, l’acteur, l’entité et son contexte. Préserver les suppressions motivées, leur impact préalable, les snapshots historiques et les remises à zéro distinctes avec confirmations.
12. **Paramètres.** Nom, adresse, repère, ville/pays, deux téléphones, vétérinaire, e-mail facultatif, slogan et logo. Les changements se répercutent dans les composants consommateurs. Conservation des saisies lors de la sauvegarde du logo, remontée des erreurs et relecture après modification. Respecter les droits d’écriture et la visibilité des seules clés publiques appropriées.

## Contrats de saisie et de restitution

- Validation à refaire côté serveur. Téléphone gabonais de 8 à 20 caractères avant normalisation des séparateurs. En local, zéro puis 7 ou 8 chiffres. Après +241 ou 00241, zéro facultatif puis 8 chiffres. Se reporter aux tests existants pour les entrées limites.
- Rendez-vous public. Nom de 2 à 120 caractères, quartier jusqu’à 120, e-mail valide ou vide jusqu’à 160, nom d’animal de 1 à 80, espèce de 2 à 60 et motif de 2 à 600. Date ISO excluant le dimanche, heure HH:mm liée aux disponibilités et champ anti-robot vide. Contrat de suivi avec message facultatif jusqu’à 1 000 caractères.
- Création d’un membre du personnel. Nom de 2 à 120 caractères, e-mail valide, téléphone facultatif jusqu’à 40, mot de passe de 8 à 72, rôle admin ou secretaire. Les identifiants de ressources sont vérifiés côté serveur.
- Le logo accepte une image jusqu’à 300 Kio. Les pièces RH utilisent GET, PUT et DELETE sur /api/contracts avec autorisation du personnel. Chemin sous employees avec identifiants et nom assaini. PDF, JPEG ou PNG, contenu non vide jusqu’à 10 Mio. Suppression par lots de 1 000 chemins maximum. Téléchargement privé en pièce jointe et sans cache public.
- Affichage des dates dans Africa/Libreville, heures HH:mm, monnaies entières en FCFA, groupement des milliers. CSV en UTF-8 avec BOM et séparateur point-virgule, guillemets échappés. Conserver affichages vides, états d’attente, confirmations, messages d’erreur, états désactivés et comportement de rafraîchissement observables.

## Design et interactions

Reprendre les textes français/anglais de chaque écran et la préférence ciel-lang, les vues mobiles et bureau, l’accès clavier, les libellés accessibles et les documents imprimables. Charte bleu royal #1B3385 et #122059, cobalt #2E58FF, fond #F4F7FC, cartes blanches, bordures #E2E8F4. Titres Outfit, interface DM Sans, chiffres tabulaires, rayon des panneaux 16 px et des contrôles 10 px, transitions de 150 ms. Les valeurs CSS effectives priment. Garder les jetons clairs/sombres, marges, ombres, coupures responsives et règles d’impression de src/theme.css et src/styles.css. Réutiliser les ressources source et les primitives React lorsque les conventions du squelette le permettent. Conserver accueil avec image, navigation latérale du personnel, navigation du portail, formulaires, calendriers, tableaux, dialogues, notifications et visite guidée contextualisée avec préférences persistées.

## Validation prévue, dans l’ordre demandé

- **Squelette.** Comparer le résultat du générateur annoncé à sa propre documentation et aux fichiers réellement générés. Vérifier présence du manifeste Rust, commande de développement, adaptateur Inertia, React, Tailwind v4 et PostgreSQL. Lancer cargo check dans le dossier frère vierge avant toute adaptation. Documenter les commandes réellement disponibles dans son AGENTS.md.
- **Phase 1.** Rejouer les migrations et données initiales sur PostgreSQL jetable. Comparer inventaire, relations, énumérations, valeurs par défaut et garanties d’intégrité. Couvrir inscription, vérification, connexion, restauration/expiration de session, Google selon configuration, récupération, changement de mot de passe, désactivation, initialisation du premier administrateur et matrice d’accès. Tester les quatre acteurs, deux clients distincts et l’accès direct aux documents.
- **Phase 2.** Tests fonctionnels des douze parcours ci-dessus avec vérifications après relecture. Couvrir dates fermées, réservations concurrentes, quotas, changements d’état, paiement partiel, annulation, réception répétée, stock, journal, suppressions et fichiers. Tester les refus et annuler les écritures partielles en cas d’échec. Exécuter cargo check et la suite fonctionnelle à la fin de chaque lot.
- **Phase 3.** Comparer chaque route et chaque état significatif en français et anglais, sur mobile et bureau, avec captures appariées. Tester navigation, clavier, formulaires, filtres, visite guidée, CSV, documents imprimés, erreurs et rechargement. Exécuter cargo check, tests fonctionnels et build frontend selon les commandes du squelette. L’acceptation finale suppose des preuves de ces résultats dans le projet cible.

## Références techniques et annexes

Les annexes dressent les contrats à conserver et les points d’entrée du code original. Le catalogue PostgreSQL décrit les métadonnées en lecture seule. Son relevé n’exporte aucune ligne métier.

## Inventaire des routes et opérations directes

| Route | Fichier | Tables directes | Appels RPC directs |
|---|---|---|---|
| Racine et enveloppe | src/routes/__root.tsx |  |  |
| /achats | src/routes/_authenticated/achats.tsx | products, purchase_order_items, purchase_orders, suppliers | receive_purchase_order |
| /agenda | src/routes/_authenticated/agenda.tsx | animals, appointments, clients, opening_hours, profiles, schedule_exceptions | create_staff_appointment |
| /animaux/$id | src/routes/_authenticated/animaux/$id.tsx | animals, consultations, invoice_items, invoices, payments, products, stock_movements, vaccinations |  |
| /animaux | src/routes/_authenticated/animaux/index.tsx | animals, clients |  |
| /caisse | src/routes/_authenticated/caisse.tsx | cash_entries, invoices, purchase_orders, settings |  |
| /clients/$id | src/routes/_authenticated/clients/$id.tsx | animals, appointments, clients, invoices, profiles, user_roles |  |
| /clients | src/routes/_authenticated/clients/index.tsx | animals, appointments, clients, contract_requests |  |
| /compte | src/routes/_authenticated/compte.tsx | profiles |  |
| /contrats | src/routes/_authenticated/contrats.tsx | clients, contract_requests |  |
| /disponibilites | src/routes/_authenticated/disponibilites.tsx | opening_hours, schedule_exceptions |  |
| /employes/$id | src/routes/_authenticated/employes/$id.tsx | employee_contracts, employees |  |
| /employes | src/routes/_authenticated/employes/index.tsx | employee_contracts, employees |  |
| /equipe | src/routes/_authenticated/equipe.tsx | profiles, user_roles |  |
| /factures/$id | src/routes/_authenticated/factures/$id.tsx | invoice_items, invoices, payments |  |
| /factures | src/routes/_authenticated/factures/index.tsx | animals, clients, invoice_items, invoices, payments, vaccinations | create_invoice_document |
| /journal | src/routes/_authenticated/journal.tsx | audit_logs |  |
| /parametres | src/routes/_authenticated/parametres.tsx | settings | reset_all_data |
| /portail | src/routes/_authenticated/portail.tsx | animals, appointments, clients, consultations, invoices, payments, prescriptions, vaccinations |  |
| /rapports | src/routes/_authenticated/rapports.tsx | appointments, cash_entries, clients, consultations, invoices, payments, products, purchase_orders, stock_movements, vaccinations |  |
| Garde des sessions | src/routes/_authenticated/route.tsx |  |  |
| /stock | src/routes/_authenticated/stock.tsx | products, stock_movements, suppliers |  |
| /tableau-de-bord | src/routes/_authenticated/tableau-de-bord.tsx | appointments, cash_entries, contract_requests, employee_contracts, invoices, payments, products, vaccinations |  |
| /vaccins | src/routes/_authenticated/vaccins.tsx | animals, vaccinations |  |
| /a-propos | src/routes/a-propos.tsx |  |  |
| /api/contracts | src/routes/api/contracts.ts |  |  |
| /auth | src/routes/auth.tsx | user_roles |  |
| /contact | src/routes/contact.tsx |  |  |
| /contrats-suivi | src/routes/contrats-suivi.tsx |  |  |
| / | src/routes/index.tsx |  |  |
| /mentions-legales | src/routes/mentions-legales.tsx |  |  |
| /reinitialiser-mot-de-passe | src/routes/reinitialiser-mot-de-passe.tsx |  |  |
| /rendez-vous | src/routes/rendez-vous.tsx |  |  |
| /services | src/routes/services.tsx |  |  |
| /verifier-email | src/routes/verifier-email.tsx |  |  |

## Référentiel de parité par écran

Les libellés suivants sont extraits de la source React. Ils précisent les actions, filtres, dialogues et retours observables. Les composants partagés complètent les routes qui les importent.

### src/routes/_authenticated/achats.tsx

- Finance / Stock
- Achats
- Bons de commande et fournisseurs
- Consultation seule — prix d'achat masqués
- Bons de commande
- Fournisseurs
- Fournisseur requis.
- Ajoutez au moins une ligne.
- Bon de commande créé.
- Commande réceptionnée.
- Nouveau bon de commande
- Fournisseur
- Choisir
- Créez d'abord un fournisseur.
- Date
- Lignes
- Libellé libre
- Désignation
- Ajouter une ligne
- Notes
- Total
- Créer le bon de commande
- Chargement...
- Aucun bon de commande
- Marquer commandé
- Réceptionner
- Numéro
- Statut
- Actions
- Nom requis.
- Fournisseur enregistré.
- Nouveau fournisseur
- Modifier le fournisseur
- Nom
- Personne de contact
- Téléphone
- E-mail
- Adresse
- Enregistrer
- Aucun fournisseur
- Total acheté
- Modifier
- Aucun bon de commande.

### src/routes/_authenticated/agenda.tsx

- Rendez-vous mis à jour.
- Accueil / Agenda
- Agenda
- Rendez-vous, urgences et demandes reçues du site
- Demandes reçues du site
- Aucune demande en attente.
- URGENCE
- Nouveau client
- Client connu
- Fiche client
- Fiche animal
- Non rattaché
- Confirmer
- Refuser
- Affichage de l'agenda
- Jour
- Semaine
- Mois
- Liste
- Période précédente
- Semaine du
- Période suivante
- Aujourd'hui
- Aller à une date
- Tous les statuts
- Toute l'équipe
- Sans nom
- Urgences uniquement
- rendez-vous affichés
- Chargement...
- Aucun rendez-vous
- Ajustez les filtres ou créez un rendez-vous.
- Assigner
- Non assigné
- Client
- Animal
- Rattachement mis à jour.
- Changer de client
- Changer le client rattaché
- Rechercher par nom ou téléphone
- Aucun client trouvé.
- Créer une nouvelle fiche client
- Nom et téléphone requis.
- Consultation
- Vaccin
- Rendez-vous créé.
- Nouveau rendez-vous
- Créer un rendez-vous
- Rechercher un client
- Désélectionner
- Nom ou téléphone
- Ou créer un client
- Nom complet
- Téléphone
- Quartier
- Nouvel animal
- Animal à créer
- Nom de l'animal
- Espèce
- Date
- Heure
- Motif
- Autre (préciser)
- Préciser le motif
- Vaccin prévu
- Ex. Rage
- Urgence
- Enregistrer

### src/routes/_authenticated/animaux/$id.tsx

- Dossiers médicaux
- Dossier médical
- Chargement...
- Animal introuvable
- Constantes récentes
- Poids
- Température
- Allergies
- Consultations
- Vaccins
- Ordonnances
- Factures
- Historique des consultations
- Aucune consultation
- Diagnostic
- Traitement
- Résumé client
- Note interne
- Suivi des constantes
- Aucune consultation enregistrée.
- Date
- Poids (kg)
- Température (°C)
- Régime
- Courbe de poids
- Courbe de température
- Vaccinations
- Aucun vaccin.
- Ordonnances & traitements
- Aucune ordonnance enregistrée
- Les traitements prescrits lors des consultations apparaîtront ici.
- Factures de l'animal
- Aucune facture liée
- Vous pouvez facturer une consultation depuis l'onglet Consultations.
- Numéro
- Statut
- Montant
- Le nom est obligatoire.
- L'espèce est obligatoire.
- Fiche animal mise à jour.
- Identité
- Modifier
- Propriétaire
- Téléphone
- Nom
- Espèce
- Race
- Sexe
- Date de naissance
- Origine
- Enregistrer
- Annuler
- Naissance
- Régime actuel
- Dernier poids
- Consultation corrigée.
- Corriger
- Corriger la consultation
- Résumé visible par le client
- Note interne (jamais montrée au client)
- Enregistrer la correction
- Consultation vétérinaire
- Cet animal n'a pas de propriétaire.
- Ajoutez au moins une ligne.
- Produit utilisé en consultation
- Facturer cette consultation
- Facturer la consultation
- Désignation
- Produit du stock
- — Produit du stock (sortie auto) —
- Qté
- PU (XAF)
- Retirer
- Ajouter une ligne
- Total
- Créer la facture
- Consultation enregistrée.
- Nouvelle consultation
- Nom du vaccin requis.
- Vaccin enregistré.
- Ajouter un vaccin
- Nouveau vaccin
- Vaccin
- Administré le
- Prochain rappel
- Consultation associée
- Aucune

### src/routes/_authenticated/animaux/index.tsx

- Dossiers médicaux
- Animaux
- Dossiers médicaux et suivi
- Rechercher un animal, un dossier ou un propriétaire
- Chargement...
- Aucun animal
- Créez un animal depuis une fiche client.
- Dossier
- Nom
- Espèce
- Race
- Propriétaire
- Poids
- Sélectionnez un propriétaire.
- Nom obligatoire.
- Animal enregistré.
- Nouvel animal
- Propriétaire *
- Choisir un client
- Nom *
- Sexe
- Date de naissance
- Origine
- Régime
- Allergies
- Enregistrer

### src/routes/_authenticated/caisse.tsx

- La caisse a été remise à zéro.
- Solde initial de caisse
- Saisie manuelle
- La désignation est obligatoire.
- Le montant doit être supérieur à 0.
- Écriture enregistrée
- Saisissez le montant compté.
- Le motif est obligatoire.
- Ajustement de caisse — écart de comptage
- La caisse est juste, aucun ajustement nécessaire.
- Ajustement enregistré
- Écriture supprimée
- Solde d'ouverture au
- Facture
- Achat
- Finance / Stock
- Caisse
- Entrées, sorties et solde cumulé
- Nouvelle entrée
- Nouvelle sortie
- Ajustement de caisse
- Remettre la caisse à zéro
- Imprimer
- Exporter CSV
- Solde actuel de la caisse
- Dernière remise à zéro le
- Aujourd'hui
- 7 jours
- Ce mois
- Personnalisé
- Encaissements en espèces uniquement.
- Total entrées
- Total sorties
- Solde de clôture
- Journal de caisse
- Espèces
- Chargement...
- La caisse ne contient aucune écriture
- Commencez par constater l'argent présent dans le tiroir.
- Définir le solde initial de caisse
- Le solde d'ouverture se calcule ensuite automatiquement à partir des écritures : il n'y a jamais à le saisir de nouveau.
- Aucun mouvement de caisse
- Solde
- Supprimer
- Totaux de la période
- Entrées
- Sorties
- Numéro
- Date
- Désignation
- Origine
- Entrée
- Sortie
- Ajustement
- Solde initial
- Un écart de comptage se constate, il ne s'efface pas : créez un nouvel ajustement si nécessaire.
- Écriture générée automatiquement : corrigez-la en agissant sur le document d'origine (facture ou bon de commande).
- Signature
- Comptez le tiroir et saisissez le montant réellement présent. L'écart est calculé et constaté par une nouvelle écriture.
- Solde théorique
- Montant compté dans le tiroir (XAF)
- Écart constaté
- Motif (obligatoire)
- Ex. Erreur de rendu de monnaie
- Annuler
- Constater l'écart
- Le numéro est attribué automatiquement par le système.
- Ex. Fonds de caisse du matin
- Montant (XAF)
- Règlement en espèces (seul mode accepté).
- Notes
- Enregistrer
- Supprimer cette écriture ?
- Cette action est définitive.
- Remettre la caisse à zéro ?
- Solde actuel
- écritures qui vont être supprimées
- Cette opération est définitive. Les encaissements liés aux factures ne seront plus visibles dans la caisse ; les factures et leurs paiements, eux, ne sont pas touchés.
- Ex. Clôture d'exercice
- Saisissez REINITIALISER pour confirmer
- Remettre à zéro

### src/routes/_authenticated/clients/$id.tsx

- Dossiers médicaux
- Fiche client
- Chargement...
- Client introuvable
- Animaux
- Aucun animal enregistré.
- Rendez-vous
- Aucun rendez-vous.
- Factures
- Aucune facture.
- Contrat mis à jour.
- Le nom complet est obligatoire.
- Le téléphone est obligatoire.
- Ce numéro est déjà utilisé par un autre client. Le téléphone sert à reconnaître les clients à la prise de rendez-vous : un doublon casserait cette reconnaissance.
- Fiche client mise à jour.
- Informations
- Modifier
- Nom complet
- Téléphone
- E-mail
- Quartier
- Adresse
- Notes internes
- Toute correction est enregistrée au Journal avec l'ancienne et la nouvelle valeur.
- Enregistrer
- Annuler
- Type de contrat
- Compte mis à jour.
- Compte réactivé.
- Compte désactivé.
- Compte client relié
- Compte relié
- Désactivé
- Actif
- Détacher le compte
- Réactiver le compte
- Désactiver le compte
- Aucun compte relié.
- Relier un compte
- Relier un compte client
- Rechercher par e-mail ou nom
- Aucun compte trouvé.
- Sans nom

### src/routes/_authenticated/clients/index.tsx

- Demande traitée.
- Dossiers médicaux
- Clients
- Fiches clients, contrats et animaux
- Demandes de contrat reçues du site
- Créer / rattacher le client
- Rechercher par nom, téléphone ou quartier
- Chargement...
- Aucun client
- Enregistrez un client au comptoir.
- Nom
- Téléphone
- Quartier
- Contrat
- Animaux
- Créé le
- Nom et téléphone obligatoires.
- Client enregistré.
- Nouveau client
- Nom complet *
- Téléphone *
- Type de contrat
- E-mail (facultatif)
- Adresse
- Notes internes
- Animal (facultatif)
- Nom de l'animal
- Espèce
- Race
- Sexe
- Origine
- Régime
- Premier rendez-vous (facultatif)
- Motif de consultation
- Date
- Enregistrer

### src/routes/_authenticated/compte.tsx

- Profil mis à jour.
- Enregistrement impossible.
- Mot de passe incorrect.
- Mot de passe modifié.
- Impossible de modifier le mot de passe.
- Direction clinique
- Secrétariat
- Client
- Compte
- Mon compte
- Gérez vos informations personnelles et votre mot de passe
- Informations personnelles
- Rôle :
- Adresse e-mail
- Nom complet
- Ex. Dr. Loïs Nontse
- Téléphone (Gabon)
- Enregistrement...
- Enregistrer
- Sécurité
- Modifiez votre mot de passe de connexion.
- Mot de passe actuel
- Nouveau mot de passe
- Confirmer le mot de passe
- Modification...
- Changer le mot de passe

### src/routes/_authenticated/contrats.tsx

- Statut mis à jour.
- Client créé et contrat rattaché.
- Demande rattachée au client.
- Dossiers médicaux
- Demandes de contrat
- Ferme, particulier et toilettage reçus du site
- Demandes reçues
- Nom, téléphone, quartier
- À traiter
- Toutes
- Chargement...
- Aucune demande de contrat
- Les demandes envoyées depuis la page d'accueil apparaîtront ici.
- Client
- Créer le client
- Rattacher à un client
- Rattacher à un client existant
- Rechercher
- Nom ou téléphone
- Aucun client
- Choisir

### src/routes/_authenticated/disponibilites.tsx

- L'heure de fermeture doit suivre l'ouverture.
- Cette plage en chevauche une autre le même jour.
- La plage n'est pas un multiple exact de la durée d'un créneau : la fin est tronquée.
- Horaires enregistrés.
- Aucune plage à activer sur ce jour.
- Jour mis à jour.
- Créneau supprimé.
- Ce jour n'a aucune plage à copier.
- Choisissez au moins un jour de destination.
- Horaires copiés.
- Exception mise à jour.
- Exception supprimée.
- Période
- État
- Horaires
- Motif
- jours
- Fermé
- Ouvert
- Modifier
- Supprimer
- Accueil / Agenda
- Disponibilités
- Horaires ouverts aux rendez-vous, congés et jours fériés
- Horaires récurrents de la semaine
- Chargement...
- créneaux/jour
- Copier sur d'autres jours
- Ajouter une plage
- Aucune plage définie.
- place(s)
- créneaux
- fin tronquée
- Exceptions à venir
- Masquer les passées
- Voir les passées
- Aucune exception à venir
- Exceptions passées
- Plage horaire
- Ouverture
- Fermeture
- Durée d'un créneau (min)
- Rendez-vous simultanés
- Génère
- créneaux.
- Plage active
- Annuler
- Enregistrer
- Journée fermée
- Copier les horaires
- Les plages du jour choisi remplaceront celles des jours cochés.
- Copier

### src/routes/_authenticated/employes/$id.tsx

- Nom et prénom obligatoires.
- Fiche mise à jour.
- Statut mis à jour.
- Date de début requise.
- La date de fin précède le début.
- Contrat enregistré.
- Document mis à jour.
- Impossible d'ouvrir le document.
- Administration
- Employé
- Chargement…
- Employé introuvable
- Durée indéterminée
- Poste non renseigné
- Nouveau contrat
- Réintégrer
- Marquer comme sorti
- Imprimer la fiche
- Identité et coordonnées
- Nom
- Prénom
- Poste
- Téléphone
- E-mail
- Quartier
- Adresse
- Date d'entrée
- Notes internes
- Enregistrer
- Contrat en cours
- Aucun contrat
- Ajoutez le contrat de cet employé.
- Type
- Période
- indéterminée
- Durée
- Salaire mensuel
- Expiré
- Échéance proche
- Ouvrir le contrat
- Historique des contrats
- Aucun contrat enregistré
- Début
- Fin
- Salaire
- Document
- Ouvrir
- Aucun
- Remplacer
- Téléverser
- Fiche employé
- Nom complet
- Statut
- Signature de l'employé
- Signature de la direction
- Type de contrat
- Salaire mensuel (FCFA)
- Fin (vide si CDI)
- Notes
- Contrat signé (PDF, JPG, PNG — 10 Mo max)
- Annuler
- Enregistrer le contrat
- Document du contrat
- Fichier (PDF, JPG, PNG — 10 Mo max)

### src/routes/_authenticated/employes/index.tsx

- Nom et prénom obligatoires.
- Employé enregistré.
- Administration
- Employés
- Gestion du personnel du cabinet et de leurs contrats
- Nouvel employé
- Rechercher
- Nom, prénom, poste, téléphone
- Statut
- En poste
- Sortis
- Tous
- Chargement…
- Aucun employé
- Enregistrez les membres du personnel du cabinet et leurs contrats.
- indéterminée
- Expiré
- Matricule
- Nom complet
- Poste
- Contrat en cours
- Salaire mensuel
- Téléphone
- Actions
- Identité et coordonnées
- Nom
- Prénom
- Vétérinaire, secrétaire, toiletteur…
- E-mail
- Quartier
- Adresse
- Date d'entrée
- Notes internes
- Premier contrat
- Type de contrat
- Salaire mensuel (FCFA)
- Début
- Fin (vide si CDI)
- Contrat signé (PDF, JPG, PNG — 10 Mo max)
- Annuler
- Enregistrer

### src/routes/_authenticated/equipe.tsx

- Rôle mis à jour.
- Compte mis à jour.
- Administration
- Équipe
- Accès réservé à l'administrateur
- Personnel du cabinet
- Comptes du personnel (administrateurs et secrétaires), rôles et accès
- Aucun membre du personnel
- Nom
- E-mail
- Téléphone
- Rôle
- Statut
- Actions
- Administrateur
- Secrétaire
- Actif
- Désactivé
- Désactiver
- Activer
- Mot de passe défini.
- Mot de passe
- Définir un mot de passe
- Nouveau mot de passe (8 caractères min.)
- Enregistrer
- Membre créé.
- Créer un membre
- Nouveau membre de l'équipe
- Nom complet
- Mot de passe provisoire (8 caractères min.)
- Créer le compte

### src/routes/_authenticated/factures/$id.tsx

- Finance / Stock
- Mon espace
- Document
- Document introuvable
- Facture proforma
- Facture
- Imprimer
- Total
- Déjà versé
- Reste à payer
- Type de contrat
- Désignation
- Qté
- PU
- Montant
- Document proforma — non encaissable.
- Historique des versements
- Aucun versement enregistré.
- Montant invalide.
- Le versement dépasse le reste à payer.
- Versement enregistré.
- Enregistrer un paiement
- Nouveau versement (espèces)
- Montant (FCFA)
- Date
- Notes
- Enregistrer

### src/routes/_authenticated/factures/index.tsx

- Proforma convertie en facture.
- Facture annulée.
- Tous
- Proformas
- Factures
- Impayées
- Partielles
- Convertir
- Finance / Stock
- Facturation
- Proformas et factures en francs CFA
- Chargement...
- Aucun document
- Créez une proforma ou une facture.
- Total
- Reste
- Numéro
- Type
- Client
- Date
- Reste à payer
- Statut
- Actions
- Proforma
- Facture
- Moitié
- Tout
- Montant invalide.
- Le montant dépasse le reste à payer.
- Paiement enregistré.
- Encaisser
- Montant reçu (espèces)
- Enregistrer le paiement
- Vaccin
- Sélectionnez un client.
- Ajoutez au moins une ligne.
- Document créé.
- Nouveau document
- Nouvelle proforma / facture
- Vaccins dus pour ce client
- Désignation
- Ajouter une ligne
- Enregistrer
- Document enregistré
- Numéro attribué
- Fermer
- Ouvrir et imprimer

### src/routes/_authenticated/journal.tsx

- Administration
- Journal
- Accès réservé à l'administrateur
- Journal des modifications
- Traçabilité des opérations sensibles
- Du
- Au
- Action
- Toutes
- Chargement...
- Aucune entrée sur la période
- Date
- Utilisateur
- Table
- Détails

### src/routes/_authenticated/parametres.tsx

- Toutes les données ont été remises à zéro.
- Accès administrateur requis.
- Paramètres enregistrés.
- Choisissez un fichier image.
- Le logo doit peser moins de 300 Ko.
- Administration
- Paramètres
- Informations et identité visuelle du cabinet
- Impossible de charger les paramètres.
- Réessayer
- Informations du cabinet
- Enregistrer
- Logo du cabinet
- PNG ou JPG carré, moins de 300 Ko. Le logo s'affiche sur le site public et dans l'application.
- Téléverser un logo
- Rétablir le logo par défaut
- Zone dangereuse
- Sont conservés : les comptes utilisateurs et leurs rôles, les horaires d'ouverture et leurs exceptions, les paramètres du cabinet et le logo, ainsi que le Journal des modifications.
- Tout remettre à zéro
- Tout remettre à zéro ?
- Motif (obligatoire)
- Saisissez REINITIALISER pour confirmer
- Confirmation
- Annuler
- Tout effacer

### src/routes/_authenticated/portail.tsx

- Session expirée.
- Demande annulée.
- Impossible d'annuler cette demande.
- À jour
- En retard
- À renouveler
- Client
- Mes animaux
- Dossiers suivis
- Rendez-vous à venir
- Aucun prévu
- Rappels vaccins
- À planifier
- Tout est à jour
- Reste à payer (FCFA)
- Facture(s) en attente
- Compte à jour
- Mes rendez-vous
- Nouveau RDV
- Aucun rendez-vous.
- Urgence
- Annuler la demande
- Aucun animal enregistré.
- Vaccins
- Aucun vaccin enregistré.
- Rappel :
- Fait le
- Résumés de visite
- Aucun résumé de visite.
- Ordonnances validées
- Aucune ordonnance disponible.
- Mes factures
- Aucune facture.
- Total :
- Payé :
- Reste :
- Mon espace
- Tableau de bord
- Suivez vos rendez-vous, animaux, vaccins, ordonnances et factures
- Mon espace / Rendez-vous
- Prendre un rendez-vous
- Choisissez un créneau sans ressaisir vos coordonnées
- Mon espace / Suivi
- Historique et demandes de rendez-vous en cours
- Animaux & Vaccins
- Fiches de vos animaux et rappels de vaccination
- Mon espace / Documents
- Factures & Visites
- Factures, paiements, résumés de visite et ordonnances
- Actualiser
- Retour au tableau de bord
- Les informations de votre dossier sont momentanément indisponibles. Vos données ne sont pas perdues.
- Réessayer
- Espace client
- Bonjour,
- Mon compte
- Animaux
- RDV à venir
- Aucun dossier rattaché
- Contactez le cabinet pour rattacher votre compte à votre fiche client, ou prenez un premier rendez-vous en ligne.

### src/routes/_authenticated/rapports.tsx

- Rendez-vous
- Consultation
- Vaccin
- Versement
- Chiffre facturé
- Chiffre encaissé
- Reste à encaisser
- Consultations
- Nouveaux clients
- Clients
- Vaccins
- rappel
- Factures
- Caisse
- Stock
- Stock à risque
- seuil
- Achats
- Finance / Stock
- Rapports
- Détail de la période, client par client
- Aujourd'hui
- 7 jours
- Ce mois
- Cette année
- Période
- jours
- comparée à
- vs période précédente
- Encaissements par jour
- Aucun encaissement sur la période.
- Encaissé
- Rendez-vous par statut
- Aucun rendez-vous sur la période.
- Chiffre facturé par type de contrat
- Aucune facture sur la période.
- Facturé
- Clients de la période
- Chargement…
- Aucun client sur cette période.
- Client
- Animaux
- Actes
- Payé
- Reste dû
- Nouveau
- Tout afficher
- Aucun rendez-vous.
- Date
- Animal
- Motif
- Statut
- Urgence
- Aucune consultation.
- Poids / Temp.
- Diagnostic
- Vaccins administrés
- Aucun vaccin ni rappel.
- Prochain rappel
- Rappels dus ou en retard
- Factures et impayés
- Aucune facture.
- Numéro
- Total
- Reste
- Ancienneté
- Aucune écriture de caisse.
- Libellé
- Entrée
- Sortie
- Solde
- valeur
- Aucun mouvement ni alerte de stock.
- Produit
- Type
- Quantité
- Produits à surveiller
- péremption
- sous seuil
- Achats fournisseurs
- Aucun bon de commande.
- Fournisseur
- Montant
- Facture
- RDV
- consult.
- vaccin(s)
- facture(s)

### src/routes/_authenticated/stock.tsx

- Nom du produit requis.
- Produit enregistré.
- Quantité invalide.
- Mouvement enregistré.
- Finance / Stock
- Stock
- Produits, seuils et péremptions
- Rechercher par nom, laboratoire, molécule ou type
- Nouveau produit
- Chargement...
- Aucun produit
- Périmé
- Périme sous 30 j
- Sous seuil
- OK
- Mouvement
- Modifier
- Numéro
- Produit
- Laboratoire
- Molécule
- Type
- Quantité
- Prix d'achat
- Péremption
- État
- Actions
- Modifier le produit
- Nom
- Unité
- Quantité initiale
- Seuil d'alerte
- Prix d'achat (FCFA)
- Prix de vente (FCFA)
- Fournisseur
- Aucun
- Enregistrer
- Mouvement de stock
- Entrée
- Sortie
- Motif

### src/routes/_authenticated/tableau-de-bord.tsx

- Utilisateur
- Rendez-vous
- Encaissé
- Entrées
- Sorties
- Rendez-vous aujourd'hui
- Planifiés ce jour
- Demandes à confirmer
- En attente de validation
- Tout est à jour
- Urgences en attente
- Priorité immédiate
- Aucune urgence
- Vaccins à renouveler
- Sous 30 jours
- Factures impayées
- Solde restant dû
- Stocks faibles
- Sous le seuil d'alerte
- Périment sous 30 jours
- Contrôle péremption
- Demandes de contrat
- À traiter
- Contrats échéance (30 j)
- Ressources humaines
- Accueil / Agenda
- Tableau de bord
- Vue du jour et tendances du cabinet
- Direction clinique
- Secrétariat
- Bonjour,
- Compléter mon profil
- Ouvrir l'agenda
- Nouvelle facture
- Gérer
- Impayés
- Stocks bas
- Contrats
- Rendez-vous par jour (30 j)
- Aucun rendez-vous sur 30 jours
- Les rendez-vous enregistrés apparaîtront ici.
- Répartition des statuts
- Aucune donnée
- La répartition s'affichera dès le premier rendez-vous.
- Chiffre encaissé par mois
- Rapports
- Aucun encaissement
- Les factures payées alimenteront ce graphique.
- Caisse : entrées / sorties par mois
- Voir la caisse
- Aucun mouvement de caisse
- Les entrées et sorties de caisse s'afficheront ici.
- Rendez-vous du jour
- Tout voir
- Aucun rendez-vous aujourd'hui
- Les nouveaux rendez-vous apparaîtront ici.
- URGENCE

### src/routes/_authenticated/vaccins.tsx

- En retard
- Aujourd'hui
- Demain
- 3 jours
- 7 jours
- 30 jours
- Tous
- Dossiers médicaux
- Rappels de vaccins
- Rappels de vaccination à honorer
- Animal, propriétaire, téléphone, vaccin
- Chargement...
- Aucun rappel
- Aucun vaccin à renouveler pour cette période.
- Urgence
- Animal
- Propriétaire
- Téléphone
- Vaccin
- Rappel prévu
- Actions
- Vaccination enregistrée.
- Vacciné
- Confirmer la vaccination
- Date d'administration
- Enregistrer
- Prendre RDV
- Sélectionnez un animal.
- Nom du vaccin obligatoire.
- Vaccin enregistré.
- Nouveau vaccin
- Animal *
- Nom de l'animal, propriétaire ou téléphone
- Nom du vaccin *
- Notes

### src/routes/a-propos.tsx

- Transparence des tarifs
- Les tarifs en francs CFA sont annoncés clairement avant chaque acte.
- Disponibilité urgences
- Prise en charge prioritaire des urgences, y compris hors créneau habituel.
- Bien-être & pédagogie
- Respect du bien-être animal et conseils clairs pour accompagner les propriétaires.
- Le cabinet
- À propos du cabinet
- Notre approche vétérinaire
- Nous croyons qu'un bon suivi commence par un dossier clair : à chaque visite, les constantes de l'animal — poids, température, régime — sont relevées et conservées pour mesurer son évolution.
- Le cabinet propose également trois formules de contrat (Ferme, Particulier, Toilettage) pour lisser les coûts et planifier les interventions sur l'année.
- Nos valeurs

### src/routes/auth.tsx

- Le mot de passe doit contenir au moins 8 caractères.
- Saisissez votre e-mail.
- Connexion Google indisponible.
- Espace personnel
- Personnel du cabinet et clients disposant d'un compte.
- Connexion
- Créer un compte
- E-mail
- Mot de passe
- Afficher le mot de passe
- Masquer le mot de passe
- Connexion...
- Se connecter
- Mot de passe oublié ?
- Nom complet
- Créer mon compte
- ou
- Continuer avec Google
- Un client n'a pas besoin de compte pour prendre rendez-vous.
- Mot de passe oublié
- Indiquez votre e-mail : vous recevrez un code pour choisir un nouveau mot de passe.
- Annuler
- Envoyer le code

### src/routes/contact.tsx

- Adresse
- Téléphones
- Vétérinaire
- Horaires
- Coordonnées
- Nous contacter
- Pour une urgence, appelez directement le cabinet. Pour un rendez-vous, utilisez le formulaire de la page d'accueil.

### src/routes/contrats-suivi.tsx

- Contrats de suivi sanitaire
- Des formules adaptées aux élevages et fermes, aux particuliers et au toilettage régulier à Owendo et dans l'Estuaire.

### src/routes/index.tsx

- Confirmation humaine
- Chaque créneau est validé par notre secrétariat.
- Sans création de compte
- Prenez rendez-vous en 3 étapes avec créneaux en direct.
- Horaires & urgences
- Lun–Ven 08h–17h · Sam 09h–16h
- Suivi sanitaire
- Vaccins, déparasitage & bilans
- Hospitalisation & chirurgie
- Surveillance continue & bloc
- Toilettage & soins
- Pelage, griffes & dermatologie
- Des soins vétérinaires proches de vous
- Prendre rendez-vous
- Urgence
- Pôles de soins
- Un accompagnement complet à Owendo
- Voir tous les services
- Rendez-vous en ligne
- Prenez rendez-vous, sans créer de compte
- Choisissez votre créneau en 3 étapes simples. En cas d'urgence, activez le signalement prioritaire.
- Accompagnement annuel
- Nos contrats de suivi
- Trois formules adaptées aux éleveurs, aux familles et aux animaux nécessitant un entretien régulier.
- Détails des contrats
- Informations pratiques
- Nous localiser
- Horaires d'ouverture

### src/routes/mentions-legales.tsx

- Éditeur
- Vétérinaire
- Données personnelles
- Paiements
- Aucun paiement n'est effectué en ligne. Les règlements se font au cabinet, en francs CFA (XAF).
- Responsabilité
- Une demande de rendez-vous envoyée depuis le site ne vaut pas confirmation. Seul le cabinet confirme le créneau.
- Informations réglementaires
- Mentions légales

### src/routes/reinitialiser-mot-de-passe.tsx

- Nouveau mot de passe
- Mot de passe mis à jour.
- Code invalide ou expiré. Vérifiez le code reçu par e-mail.
- Code reçu par e-mail
- Enregistrer
- Retour à la connexion

### src/routes/rendez-vous.tsx

- Rendez-vous en ligne
- Prendre rendez-vous à Owendo
- Sélectionnez un jour ouvré et un créneau disponible en direct, sans création de compte préalable.

### src/routes/services.tsx

- Toilettage
- Bain traitant, tonte, coupe des griffes et contrôle de la peau et du pelage.
- Suivi sanitaire
- Vaccinations, déparasitage, visites de contrôle et carnet de santé tenu à jour.
- Hospitalisation
- Surveillance et soins continus de votre animal au cabinet le temps nécessaire.
- Chirurgie générale
- Stérilisations, sutures et interventions chirurgicales courantes en salle propre.
- Vente d'accessoires
- Colliers, laisses, alimentation, antiparasitaires et accessoires pour vos animaux.
- Soins & prestations
- Nos services
- Une prise en charge complète pour vos animaux de compagnie à Owendo.

### src/routes/verifier-email.tsx

- Vérifiez votre adresse e-mail
- Code invalide ou expiré.
- Code reçu par e-mail
- Vérifier
- Nouveau code envoyé.
- Envoi impossible.
- Renvoyer le code
- Retour à la connexion

### src/components/site/AppointmentForm.tsx

- Sélectionnez une date et un créneau disponible.
- Vérifiez les champs obligatoires.
- Demande envoyée — la secrétaire vous confirmera.
- Trop de demandes pour ce numéro. Réessayez dans une heure.
- Ce créneau vient d'être réservé. Merci d'en choisir un autre.
- Vérifiez les informations saisies.
- Indiquez votre nom complet.
- Indiquez une adresse e-mail valide.
- Mot de passe : 8 caractères minimum.
- Un compte existe déjà avec cet e-mail. Connectez-vous ci-dessous.
- Création impossible pour le moment.
- Saisissez votre mot de passe.
- E-mail ou mot de passe incorrect.
- Connexion impossible pour le moment.
- Créneau
- Coordonnées
- Confirmation
- Demander un rendez-vous
- Choisissez un créneau ouvert, puis sélectionnez votre animal.
- Sans compte : choisissez un créneau ouvert, puis laissez vos coordonnées.
- Merci, demande bien reçue.
- Notre secrétariat vous appelle rapidement pour confirmer votre créneau.
- Nouvelle demande
- Vous êtes connecté(e)
- Suivre mes rendez-vous dans mon espace
- Vous avez déjà un compte
- Connectez-vous avec votre mot de passe pour suivre ce rendez-vous dans votre espace.
- Un compte est déjà associé à ce numéro. Saisissez votre e-mail et votre mot de passe pour vous connecter.
- E-mail
- Mot de passe
- Votre mot de passe
- Mot de passe oublié ?
- Connexion...
- Se connecter
- Votre espace est prêt
- Ouvrir mon espace personnel
- Créer mon espace personnel
- Facultatif : suivez ce rendez-vous, vos animaux et vos factures en ligne. Vos coordonnées sont déjà pré-remplies.
- Nom complet
- Ex. Jean Nguema
- Téléphone
- 8 caractères minimum
- Création...
- Créer mon espace
- Type de demande
- Consultation standard
- Sur créneau disponible
- Urgence médicale
- Priorité vétérinaire · débloque les créneaux complets
- 1. Choisir une date
- Dimanches et jours complets désactivés.
- 2. Choisir un créneau
- Sélectionnez un jour
- Les horaires disponibles s'afficheront ici.
- Chargement des créneaux...
- Aucun créneau libre à cette date.
- Prochaine date libre
- Urgence
- Complet
- Créneau choisi
- Vos coordonnées
- Téléphone (Gabon)
- Utilisez le même numéro si vous êtes déjà client.
- Quartier
- E-mail (facultatif)
- L'animal
- Sélectionnez un de vos animaux ou saisissez-en un nouveau :
- Nouvel animal
- Nom de l'animal
- Ex. Rex, Minou...
- Espèce
- Chien, chat, caprin...
- Motif de consultation
- Vaccination, contrôle, symptôme...
- Vérification avant envoi
- Votre demande sera transmise immédiatement à notre secrétariat.
- Date & créneau
- Priorité
- Propriétaire
- Animal & motif
- Retour
- Modifier
- Votre sélection
- Étape 2 / 3 · Coordonnées
- Étape 3 / 3 · Confirmation
- Choisissez une date et un créneau
- Continuer
- Vérifier ma demande
- Envoi...
- Confirmer le rendez-vous

### src/components/site/ContractCards.tsx

- Élevage
- Contrat Ferme
- Suivi sanitaire des élevages : visites planifiées, vaccination du cheptel, déparasitage et conseils zootechniques.
- Famille
- Contrat Particulier
- Formule familiale : consultations de routine, rappels de vaccins, bilan annuel et tarif préférentiel sur les soins.
- Hygiène & pelage
- Contrat Toilettage
- Séances régulières de toilettage, bain traitant, coupe des griffes et contrôle dermatologique de l'animal.
- Demande de contrat envoyée.
- Trop de demandes pour ce numéro. Réessayez plus tard.
- Vérifiez les informations saisies.
- Demander ce contrat
- Demande de contrat
- Nous vous rappelons pour finaliser votre contrat.
- Nom complet
- Téléphone (Gabon)
- Quartier
- Message
- Envoi...
- Envoyer

### src/components/site/SiteLayout.tsx

- Accueil
- Services
- Rendez-vous
- Contrats
- À propos
- Contact
- Connexion
- Menu
- Horaires
- Navigation
- Mentions légales
- Tous droits réservés

### src/components/app/AgendaViews.tsx

- Animal
- Cabinet fermé
- rendez-vous
- Fermé

### src/components/app/AppShell.tsx

- Accueil / Agenda
- Tableau de bord
- Agenda
- Disponibilités
- Dossiers Médicaux
- Clients
- Animaux
- Vaccins
- Contrats
- Finance / Stock
- Facturation
- Caisse
- Stock
- Achats
- Rapports
- Administration
- Employés
- Équipe
- Journal
- Paramètres
- Mon espace
- Prendre un RDV
- Suivi & Documents
- Mes rendez-vous
- Animaux & Vaccins
- Factures & Visites
- Compte
- Mon compte
- Administrateur
- Secrétaire
- Client
- Nouveaux éléments
- Nouveaux rendez-vous
- Rappels vaccins dus
- Demandes de contrat
- Nouveaux clients
- Fermer le menu
- Se déconnecter
- Ouvrir le menu
- Gestion clinique
- Espace client
- Aller à une rubrique...
- Aller à une rubrique
- Notifications
- À traiter
- Nouveau RDV
- Plus
- Toutes les rubriques

### src/components/app/ClientPicker.tsx

- Changer
- Rechercher un client (nom ou téléphone)
- Clients récents
- Aucun client trouvé

### src/components/app/DeleteRecordDialog.tsx

- Fiche supprimée.
- Supprimer
- Supprimer définitivement
- Analyse en cours...
- Cette suppression détruira :
- Seront conservées :
- , qui garderont le nom du client.
- Cette fiche ne contient aucun historique.
- Cette action est irréversible.
- Motif (obligatoire)
- Saisissez SUPPRIMER pour confirmer
- Annuler

### src/components/app/MonthSchedule.tsx

- Journée mise à jour.
- Exception supprimée — horaires habituels rétablis.
- Période invalide.
- Période trop longue.
- Période bloquée.
- Mois précédent
- Mois suivant
- Ce mois
- Bloquer une période
- Jours ouverts
- Créneaux
- Occupation
- Jours complets
- Jours fermés
- rdv
- Fermé
- Complet
- Ouvert
- Presque complet
- Jour fermé avec des rendez-vous
- Matinée fermée
- Après-midi fermé
- Jour férié
- Congé
- Fermer la matinée
- Fermer l'après-midi
- Fermer cette journée
- Horaires exceptionnels
- Ouverture
- Fermeture
- Les horaires habituels de la semaine s'appliquent.
- Créneaux de la journée
- Chargement...
- Aucun créneau — journée fermée.
- libre(s)
- complet
- rendez-vous prévus
- Motif
- Congés, jour férié...
- Attention :
- rendez-vous déjà prévus ce jour-là.
- Ouvrir l'agenda pour les replanifier
- Rétablir les horaires habituels
- Annuler
- Enregistrer
- Du
- Au
- Congés annuels
- Bloquer

### src/components/app/PaymentBlock.tsx

- Rien payé
- Avance
- Tout payé
- Moitié
- Règlement (espèces)
- Montant versé (XAF)
- Total
- Versé
- Reste

### src/components/app/ReminderPicker.tsx

- Prochain rappel
- Pas de rappel

### src/components/app/VaccineAlerts.tsx

- En retard
- Aujourd'hui
- Demain
- Alertes vaccins
- Voir tous les vaccins
- Chargement...
- Aucun rappel de vaccin
- Rien à renouveler dans les 7 prochains jours.

### src/components/tour/tour-steps.ts

- Cette entrée du menu ouvre la section. Une pastille rouge signale les nouveautés.
- En-tête de la page
- Le titre rappelle où vous êtes ; les boutons d'action principaux sont à droite.
- Mon espace
- Vos animaux, rendez-vous et factures
- Mes animaux
- Retrouvez ici les animaux rattachés à votre fiche client.
- Mes rendez-vous
- Historique et prochains rendez-vous, avec leur statut.
- Mes factures
- Cliquez sur un numéro pour ouvrir et imprimer la facture.
- Tableau de bord
- Indicateurs du jour et tendances
- Bienvenue dans la visite guidée
- Nous allons parcourir les sections principales. Utilisez Suivant, Précédent ou Quitter à tout moment.
- Indicateurs clés
- Chaque carte est cliquable et ouvre la page concernée : urgences, vaccins, impayés, stocks, contrats.
- Alertes vaccins
- Les rappels en retard ou proches sont remontés ici en priorité.
- Graphiques
- Rendez-vous par jour, statuts, chiffre encaissé et mouvements de caisse sur 12 mois.
- Rendez-vous du jour
- La liste opérationnelle de la journée, avec les urgences signalées.
- Relancer la visite
- Ce bouton reste disponible sur toutes les pages pour relancer les explications.
- Agenda
- Rendez-vous, vues et statuts
- Nouveau rendez-vous
- Créez un rendez-vous : vous pouvez y créer une nouvelle fiche client si besoin.
- Vues Liste / Jour / Semaine / Mois
- Changez de vue selon votre besoin ; la date et les filtres suivent.
- Créneaux et statuts
- Confirmez, terminez ou annulez un rendez-vous directement depuis la liste.
- Disponibilités
- Horaires du cabinet et exceptions
- Horaires hebdomadaires
- Définissez les créneaux récurrents par jour ; vous pouvez copier un jour sur les autres.
- Exceptions
- Fermetures ponctuelles ou horaires spéciaux pour une date précise.
- Clients
- Fiches propriétaires et comptes
- Recherche
- Recherchez un client par nom, téléphone ou quartier.
- Liste cliquable
- Ouvrez une fiche pour corriger les informations, relier un compte ou consulter l'historique.
- Animaux
- Dossiers médicaux
- Dossier de l'animal
- Chaque fiche regroupe consultations (poids, température), vaccins et factures liées.
- Rappels de vaccins
- Rappels à honorer
- Filtres de rappel
- Retards, 7 jours (par défaut), 30 jours : cliquez pour filtrer.
- Recherche globale
- Animal, propriétaire, téléphone ou vaccin.
- Actions Vacciné / Prendre RDV
- « Vacciné » enregistre l'injection et le prochain rappel ; « Prendre RDV » ouvre l'agenda pré-rempli.
- Contrats
- Demandes de suivi
- Traitement des demandes
- Créez la fiche client depuis la demande ou reliez-la à un client existant.
- Facturation
- Proformas, factures et encaissements
- Nouvelle facture
- Créez une proforma ou une facture ; la numérotation est automatique.
- Suivi des règlements
- Ouvrez une facture pour encaisser en espèces (paiements partiels acceptés) et imprimer en A4.
- Caisse
- Entrées, sorties et solde
- Entrée / Sortie
- Saisissez une écriture manuelle ; l'administrateur dispose en plus de l'ajustement et de la remise à zéro.
- Journal de caisse
- Chaque ligne affiche le solde cumulé, avec filtres par période.
- Stock
- Produits, seuils, péremptions
- Nouveau produit
- Créez un produit avec seuil d'alerte et date de péremption.
- Mouvements de stock
- Entrées et sorties sont tracées ; les seuils bas remontent au tableau de bord.
- Achats
- Bons de commande et fournisseurs
- Commandes / Fournisseurs
- Basculez entre les bons de commande et le carnet fournisseurs.
- Réception d'une commande
- À la réception, les quantités alimentent automatiquement le stock.
- Rapports
- Synthèse par période
- Période
- Choisissez les dates ou un raccourci : aujourd'hui, 7 jours, ce mois, cette année.
- Export CSV et impression
- Exportez les indicateurs ou imprimez la synthèse en PDF.
- Employés
- Dossiers RH et contrats
- Contrats et échéances
- Les contrats arrivant à échéance sont signalés ; la fiche individuelle est imprimable.
- Équipe
- Comptes du personnel et rôles
- Créer un membre
- Ajoutez un compte administrateur ou secrétaire.
- Rôles et activation
- Changez le rôle, désactivez un compte ou définissez un mot de passe.
- Journal
- Traçabilité des modifications
- Lecture des modifications
- Chaque ligne indique qui a modifié quoi, avec le détail avant / après.
- Paramètres
- Cabinet, logo et zone dangereuse
- Informations du cabinet
- Coordonnées, logo et mentions reprises sur les documents imprimés.
- Zone dangereuse
- Remise à zéro complète des données : action irréversible, réservée à l'administrateur.

### src/components/tour/TourButton.tsx

- Visite guidée
- Lancer la visite guidée

### src/components/tour/TourMenu.tsx

- Visite guidée
- Choisissez une section : nous ouvrons la page et expliquons chaque élément important.
- Ne plus afficher automatiquement
- Fermer

### src/components/tour/TourOverlay.tsx

- Visite guidée
- Quitter la visite
- Quitter
- Précédent
- Terminer
- Suivant

## Migrations et provenance des comportements

- supabase/migrations/20260808224056_76a2f5c2-ad65-4c5c-951a-7c29420e0fed.sql — public.app_role, public.contract_type, public.appointment_status, public.invoice_kind, public.invoice_status, public.payment_method, public.po_status, public.movement_kind, public.profiles, public.user_roles, public.has_role, public.is_admin, public.is_staff, public.handle_new_user, on_auth_user_created, public.counters, public.next_counter, public.clients, public.animals, public.set_animal_no, trg_animal_no, public.appointments, public.contract_requests, public.set_contract_no, trg_contract_no, public.consultations, public.client_consultations, public.sync_animal_constants, trg_sync_constants, public.vaccinations, public.prescriptions
- supabase/migrations/20260808224212_dce6a2ee-06c8-466d-bcc5-da9b8a8844d6.sql — public.settings, public.invoices, public.invoice_items, public.set_invoice_number, trg_invoice_number, public.recalc_invoice_total, trg_invoice_total, public.guard_proforma_payment, trg_guard_proforma, public.cash_entries, public.set_cash_number, trg_cash_number, public.invoice_cash_sync, trg_invoice_cash, public.products, public.set_product_no, trg_product_no, public.stock_movements, public.apply_stock_movement, trg_apply_movement, public.purchase_orders, public.purchase_order_items, public.set_po_number, trg_po_number, public.recalc_po_total, trg_po_total, public.receive_purchase_order
- supabase/migrations/20260808231715_03a1d9d7-3e25-4f9c-b511-dd324620dd56.sql — public.handle_new_user
- supabase/migrations/20260808231900_ea08e856-e43d-46ec-a05b-371c31027041.sql — 
- supabase/migrations/20260808232026_4c724a8d-11e2-4995-836b-fe680ca9189e.sql — 
- supabase/migrations/20260809022056_d5a90d33-af4a-4de2-8b11-56d3fcdcbf52.sql — public.profiles, public.is_admin, public.is_staff, public.guard_last_admin, trg_guard_last_admin, public.guard_last_admin_profile, trg_guard_last_admin_profile, public.suppliers, public.update_updated_at_column, trg_suppliers_updated_at, public.products, public.purchase_orders, public.audit_logs, public.write_audit, public.audit_invoices, trg_audit_invoices, public.audit_cash_entries, trg_audit_cash, public.audit_purchase_orders, trg_audit_po, public.audit_user_roles, trg_audit_roles, public.audit_deletions, trg_audit_product_delete, trg_audit_client_delete, public.prescriptions, public.prescription_items
- supabase/migrations/20260809022125_cb5e3b90-230a-4144-a196-4aa053f0adf0.sql — 
- supabase/migrations/20260809032254_e35b6324-d9a0-4b09-b437-85c5c9267ee2.sql — public.contract_requests
- supabase/migrations/20260809081513_3e476d4e-7181-4996-a04b-713e3bec4dcf.sql — public.cash_entries
- supabase/migrations/20260809083938_28223a00-ad7c-43bd-bbf7-449d12d67479.sql — public.cash_entries, public.vaccinations, public.invoices, public.stock_movements, public.opening_hours, public.schedule_exceptions, trg_opening_hours_updated_at, trg_schedule_exceptions_updated_at, public.get_available_slots, public.get_availability_range, public.book_public_appointment
- supabase/migrations/20260809092939_2e260e6b-7d4b-4892-b515-bf94c9fe154c.sql — 
- supabase/migrations/20260809101517_2a0c5bf7-0fb0-425c-944f-834cda9718fe.sql — 
- supabase/migrations/20260809101609_2110f32f-9dce-4467-ade5-af74b9ae341f.sql — public.payments, public.cash_entries, public.guard_payment_total, trg_guard_payment_total, public.sync_invoice_from_payments, trg_sync_invoice_payments, public.invoice_cash_sync
- supabase/migrations/20260809102030_905e9262-fca2-4257-87e7-084b3b31eca0.sql — public.cash_entries, public.sync_invoice_from_payments
- supabase/migrations/20260809102114_ab3cd94d-3b1b-4372-b4f3-eac019503c95.sql — public.invoice_cash_sync
- supabase/migrations/20260809102735_d5747088-b4f2-41f6-841e-d3a6f1682948.sql — public.purge_demo_data
- supabase/migrations/20260809115840_93a3683e-2166-4c3d-902e-70e4ea17adb5.sql — 
- supabase/migrations/20260812103251_ea92de64-897c-41d7-81cb-1bccdc515c51.sql — public.purge_demo_data
- supabase/migrations/20260826232043_f3b2ff1c-254b-45bc-9191-7f7342789066.sql — public.employment_contract_type, public.employee_status, public.employees, public.employee_contracts, public.set_employee_matricule, trg_employee_matricule, public.audit_employees, trg_audit_employees, public.audit_employee_contracts, trg_audit_employee_contracts
- supabase/migrations/20260826235005_dbade677-45e7-488d-b0ef-c322c662d57f.sql — public.norm_text, public.norm_phone, public.book_public_appointment, public.handle_new_user
- supabase/migrations/20260827000435_39fd08ce-305b-4de0-8656-80e5c4e6ae41.sql — public.lookup_returning_client
- supabase/migrations/20260827000834_00e25b4c-156e-4bb1-bb16-7de36b4e62f4.sql — public.section_reads, public.mark_section_seen, public.unseen_counts
- supabase/migrations/20260827002319_38f605ae-4112-4de4-9c7f-5d0a1d9615d5.sql — public.unseen_counts
- supabase/migrations/20260827005300_bc944024-a531-4a56-af78-3790244ef2d3.sql — public.reset_cash_book, public.guard_client_delete, public.guard_animal_delete, trg_guard_client_delete, trg_guard_animal_delete, public.purge_demo_data
- supabase/migrations/20260827013016_1de48770-cce1-4271-b292-cfb9bb909cea.sql — public.audit_client_updates, public.audit_animal_updates, public.audit_consultation_updates, trg_audit_client_update, trg_audit_animal_update, trg_audit_consultation_update
- supabase/migrations/20260827013049_3a3badd1-79ab-4705-b593-101e249e9719.sql — 
- supabase/migrations/20260827014847_6ec13670-44e0-42d3-aecf-004331302b5e.sql — public.invoices, public.set_invoice_client_snapshot, trg_invoice_client_snapshot, trg_audit_product_delete, public.deletion_impact, public.delete_client, public.delete_animal, public.delete_employee, public.reset_all_data
- supabase/migrations/20260906231515_21806a85-69c3-47eb-ab5c-1cc2d1997077.sql — public.create_staff_appointment, public.create_invoice_document
- supabase/migrations/20261203120000_settings_write_grants.sql — 
- supabase/migrations/20261203121000_client_link_allowed.sql — clinic_private.client_link_allowed
- drizzle/migrations/0000_secure_client_linking_and_lookup.sql — public.handle_new_user
- drizzle/migrations/0001_restrict_settings_read.sql — 
- drizzle/migrations/0002_restrict_schedule_exceptions_read.sql — 
- drizzle/migrations/0003_allow_admin_settings_upsert.sql — 
- drizzle/migrations/0003_client_portal_linking_and_cancel.sql — clinic_private.get_appointment_client_id, clinic_private.claim_client_link, clinic_private.cancel_client_appointment
- drizzle/migrations/0004_check_account_exists.sql — clinic_private.has_clinic_account
- scripts/neon-clinic.sql — public.handle_new_user, public.ensure_clinic_profile, clinic_private.contract_files, clinic_private.create_staff, clinic_private.set_password, clinic_private.get_appointment_client_id, clinic_private.claim_client_link, clinic_private.cancel_client_appointment, clinic_private.has_clinic_account, public.current_clinic_user_id

## Catalogue PostgreSQL de référence

### Relations et colonnes (type, défaut, nullabilité)

| table_schema | table_name | column_name | type | is_nullable | column_default |
| --- | --- | --- | --- | --- | --- |
| clinic_private | bootstrap_admin | email | text | NO | — |
| clinic_private | contract_files | path | text | NO | — |
| clinic_private | contract_files | mime | text | NO | — |
| clinic_private | contract_files | content | bytea | NO | — |
| clinic_private | identities | id | uuid | NO | — |
| clinic_private | identities | name | text | NO | — |
| clinic_private | identities | email | text | NO | — |
| public | animals | id | uuid | NO | gen_random_uuid() |
| public | animals | record_no | text | YES | — |
| public | animals | client_id | uuid | NO | — |
| public | animals | name | text | NO | — |
| public | animals | species | text | NO | — |
| public | animals | breed | text | YES | — |
| public | animals | sex | text | YES | — |
| public | animals | birth_date | date | YES | — |
| public | animals | origin | text | YES | — |
| public | animals | diet | text | YES | — |
| public | animals | weight_kg | numeric | YES | — |
| public | animals | allergies | text | YES | — |
| public | animals | created_at | timestamp with time zone | NO | now() |
| public | appointments | id | uuid | NO | gen_random_uuid() |
| public | appointments | client_id | uuid | YES | — |
| public | appointments | animal_id | uuid | YES | — |
| public | appointments | contact_name | text | YES | — |
| public | appointments | contact_phone | text | YES | — |
| public | appointments | quartier | text | YES | — |
| public | appointments | animal_name | text | YES | — |
| public | appointments | species | text | YES | — |
| public | appointments | reason | text | YES | — |
| public | appointments | scheduled_date | date | NO | — |
| public | appointments | scheduled_time | time without time zone | NO | '09:00:00'::time without time zone |
| public | appointments | is_emergency | boolean | NO | false |
| public | appointments | status | public.appointment_status | NO | 'a_confirmer'::appointment_status |
| public | appointments | assigned_to | uuid | YES | — |
| public | appointments | source | text | NO | 'cabinet'::text |
| public | appointments | notes | text | YES | — |
| public | appointments | created_at | timestamp with time zone | NO | now() |
| public | audit_logs | id | uuid | NO | gen_random_uuid() |
| public | audit_logs | actor_id | uuid | YES | — |
| public | audit_logs | actor_email | text | YES | — |
| public | audit_logs | action | text | NO | — |
| public | audit_logs | table_name | text | NO | — |
| public | audit_logs | record_id | uuid | YES | — |
| public | audit_logs | summary | jsonb | NO | '{}'::jsonb |
| public | audit_logs | created_at | timestamp with time zone | NO | now() |
| public | cash_entries | id | uuid | NO | gen_random_uuid() |
| public | cash_entries | number | text | YES | — |
| public | cash_entries | entry_date | date | NO | CURRENT_DATE |
| public | cash_entries | label | text | NO | — |
| public | cash_entries | amount_in_xaf | bigint | NO | 0 |
| public | cash_entries | amount_out_xaf | bigint | NO | 0 |
| public | cash_entries | payment_method | public.payment_method | YES | — |
| public | cash_entries | invoice_id | uuid | YES | — |
| public | cash_entries | purchase_order_id | uuid | YES | — |
| public | cash_entries | kind_tag | text | YES | — |
| public | cash_entries | created_by | uuid | YES | — |
| public | cash_entries | created_at | timestamp with time zone | NO | now() |
| public | cash_entries | notes | text | YES | — |
| public | cash_entries | payment_id | uuid | YES | — |
| public | client_consultations | id | uuid | YES | — |
| public | client_consultations | animal_id | uuid | YES | — |
| public | client_consultations | consult_date | timestamp with time zone | YES | — |
| public | client_consultations | weight_kg | numeric | YES | — |
| public | client_consultations | temperature_c | numeric | YES | — |
| public | client_consultations | diet | text | YES | — |
| public | client_consultations | client_summary | text | YES | — |
| public | clients | id | uuid | NO | gen_random_uuid() |
| public | clients | full_name | text | NO | — |
| public | clients | phone | text | NO | — |
| public | clients | quartier | text | YES | — |
| public | clients | email | text | YES | — |
| public | clients | address | text | YES | — |
| public | clients | contract_type | public.contract_type | NO | 'aucun'::contract_type |
| public | clients | notes | text | YES | — |
| public | clients | profile_id | uuid | YES | — |
| public | clients | is_demo | boolean | NO | false |
| public | clients | created_at | timestamp with time zone | NO | now() |
| public | consultations | id | uuid | NO | gen_random_uuid() |
| public | consultations | animal_id | uuid | NO | — |
| public | consultations | client_id | uuid | YES | — |
| public | consultations | appointment_id | uuid | YES | — |
| public | consultations | consult_date | timestamp with time zone | NO | now() |
| public | consultations | weight_kg | numeric | YES | — |
| public | consultations | temperature_c | numeric | YES | — |
| public | consultations | diet | text | YES | — |
| public | consultations | diagnosis | text | YES | — |
| public | consultations | treatment | text | YES | — |
| public | consultations | client_summary | text | YES | — |
| public | consultations | internal_note | text | YES | — |
| public | consultations | created_by | uuid | YES | — |
| public | consultations | created_at | timestamp with time zone | NO | now() |
| public | contract_requests | id | uuid | NO | gen_random_uuid() |
| public | contract_requests | request_no | text | YES | — |
| public | contract_requests | contract_type | public.contract_type | NO | — |
| public | contract_requests | full_name | text | NO | — |
| public | contract_requests | phone | text | NO | — |
| public | contract_requests | quartier | text | YES | — |
| public | contract_requests | message | text | YES | — |
| public | contract_requests | status | text | NO | 'nouvelle'::text |
| public | contract_requests | client_id | uuid | YES | — |
| public | contract_requests | created_at | timestamp with time zone | NO | now() |
| public | counters | scope | text | NO | — |
| public | counters | current_value | bigint | NO | 0 |
| public | employee_contracts | id | uuid | NO | gen_random_uuid() |
| public | employee_contracts | employee_id | uuid | NO | — |
| public | employee_contracts | contract_type | public.employment_contract_type | NO | — |
| public | employee_contracts | start_date | date | NO | — |
| public | employee_contracts | end_date | date | YES | — |
| public | employee_contracts | salary_xaf | bigint | NO | 0 |
| public | employee_contracts | file_path | text | YES | — |
| public | employee_contracts | notes | text | YES | — |
| public | employee_contracts | created_at | timestamp with time zone | NO | now() |
| public | employee_contracts | created_by | uuid | YES | — |
| public | employees | id | uuid | NO | gen_random_uuid() |
| public | employees | matricule | text | YES | — |
| public | employees | last_name | text | NO | — |
| public | employees | first_name | text | NO | — |
| public | employees | job_title | text | YES | — |
| public | employees | phone | text | YES | — |
| public | employees | email | text | YES | — |
| public | employees | quartier | text | YES | — |
| public | employees | address | text | YES | — |
| public | employees | status | public.employee_status | NO | 'en_poste'::employee_status |
| public | employees | hired_on | date | YES | — |
| public | employees | profile_id | uuid | YES | — |
| public | employees | notes | text | YES | — |
| public | employees | created_at | timestamp with time zone | NO | now() |
| public | invoice_items | id | uuid | NO | gen_random_uuid() |
| public | invoice_items | invoice_id | uuid | NO | — |
| public | invoice_items | label | text | NO | — |
| public | invoice_items | quantity | numeric | NO | 1 |
| public | invoice_items | unit_price_xaf | bigint | NO | 0 |
| public | invoice_items | created_at | timestamp with time zone | NO | now() |
| public | invoices | id | uuid | NO | gen_random_uuid() |
| public | invoices | number | text | YES | — |
| public | invoices | kind | public.invoice_kind | NO | 'facture'::invoice_kind |
| public | invoices | client_id | uuid | YES | — |
| public | invoices | animal_id | uuid | YES | — |
| public | invoices | contract_type | public.contract_type | NO | 'aucun'::contract_type |
| public | invoices | issue_date | date | NO | CURRENT_DATE |
| public | invoices | status | public.invoice_status | NO | 'emise'::invoice_status |
| public | invoices | payment_method | public.payment_method | YES | — |
| public | invoices | paid_at | timestamp with time zone | YES | — |
| public | invoices | total_xaf | bigint | NO | 0 |
| public | invoices | notes | text | YES | — |
| public | invoices | converted_to | uuid | YES | — |
| public | invoices | created_by | uuid | YES | — |
| public | invoices | created_at | timestamp with time zone | NO | now() |
| public | invoices | consultation_id | uuid | YES | — |
| public | invoices | client_label | text | YES | — |
| public | invoices | client_phone | text | YES | — |
| public | opening_hours | id | uuid | NO | gen_random_uuid() |
| public | opening_hours | weekday | smallint | NO | — |
| public | opening_hours | is_open | boolean | NO | true |
| public | opening_hours | opens_at | time without time zone | NO | '08:00:00'::time without time zone |
| public | opening_hours | closes_at | time without time zone | NO | '12:00:00'::time without time zone |
| public | opening_hours | slot_minutes | integer | NO | 30 |
| public | opening_hours | capacity | integer | NO | 1 |
| public | opening_hours | created_at | timestamp with time zone | NO | now() |
| public | opening_hours | updated_at | timestamp with time zone | NO | now() |
| public | payments | id | uuid | NO | gen_random_uuid() |
| public | payments | invoice_id | uuid | NO | — |
| public | payments | amount_xaf | bigint | NO | — |
| public | payments | paid_on | date | NO | CURRENT_DATE |
| public | payments | notes | text | YES | — |
| public | payments | created_by | uuid | YES | — |
| public | payments | created_at | timestamp with time zone | NO | now() |
| public | prescription_items | id | uuid | NO | gen_random_uuid() |
| public | prescription_items | prescription_id | uuid | NO | — |
| public | prescription_items | product_id | uuid | YES | — |
| public | prescription_items | medication | text | NO | — |
| public | prescription_items | dosage | text | YES | — |
| public | prescription_items | duration | text | YES | — |
| public | prescription_items | quantity | numeric | NO | 1 |
| public | prescription_items | notes | text | YES | — |
| public | prescription_items | created_at | timestamp with time zone | NO | now() |
| public | prescriptions | id | uuid | NO | gen_random_uuid() |
| public | prescriptions | animal_id | uuid | NO | — |
| public | prescriptions | consultation_id | uuid | YES | — |
| public | prescriptions | content | text | YES | ''::text |
| public | prescriptions | validated | boolean | NO | false |
| public | prescriptions | created_at | timestamp with time zone | NO | now() |
| public | prescriptions | created_by | uuid | YES | — |
| public | prescriptions | prescribed_on | date | NO | CURRENT_DATE |
| public | products | id | uuid | NO | gen_random_uuid() |
| public | products | product_no | text | YES | — |
| public | products | name | text | NO | — |
| public | products | laboratory | text | YES | — |
| public | products | molecule | text | YES | — |
| public | products | type | text | YES | — |
| public | products | unit | text | NO | 'unite'::text |
| public | products | quantity | numeric | NO | 0 |
| public | products | threshold | numeric | NO | 0 |
| public | products | purchase_price_xaf | bigint | NO | 0 |
| public | products | sale_price_xaf | bigint | NO | 0 |
| public | products | supplier | text | YES | — |
| public | products | expiry_date | date | YES | — |
| public | products | created_at | timestamp with time zone | NO | now() |
| public | products | supplier_id | uuid | YES | — |
| public | profiles | id | uuid | NO | — |
| public | profiles | full_name | text | NO | ''::text |
| public | profiles | email | text | YES | — |
| public | profiles | phone | text | YES | — |
| public | profiles | created_at | timestamp with time zone | NO | now() |
| public | profiles | is_active | boolean | NO | true |
| public | purchase_order_items | id | uuid | NO | gen_random_uuid() |
| public | purchase_order_items | purchase_order_id | uuid | NO | — |
| public | purchase_order_items | product_id | uuid | YES | — |
| public | purchase_order_items | label | text | NO | — |
| public | purchase_order_items | quantity | numeric | NO | 1 |
| public | purchase_order_items | unit_price_xaf | bigint | NO | 0 |
| public | purchase_order_items | created_at | timestamp with time zone | NO | now() |
| public | purchase_orders | id | uuid | NO | gen_random_uuid() |
| public | purchase_orders | number | text | YES | — |
| public | purchase_orders | order_date | date | NO | CURRENT_DATE |
| public | purchase_orders | supplier | text | NO | — |
| public | purchase_orders | status | public.po_status | NO | 'a_commander'::po_status |
| public | purchase_orders | total_xaf | bigint | NO | 0 |
| public | purchase_orders | received_at | timestamp with time zone | YES | — |
| public | purchase_orders | notes | text | YES | — |
| public | purchase_orders | created_by | uuid | YES | — |
| public | purchase_orders | created_at | timestamp with time zone | NO | now() |
| public | purchase_orders | supplier_id | uuid | YES | — |
| public | schedule_exceptions | id | uuid | NO | gen_random_uuid() |
| public | schedule_exceptions | date | date | NO | — |
| public | schedule_exceptions | is_closed | boolean | NO | true |
| public | schedule_exceptions | opens_at | time without time zone | YES | — |
| public | schedule_exceptions | closes_at | time without time zone | YES | — |
| public | schedule_exceptions | reason | text | YES | — |
| public | schedule_exceptions | created_at | timestamp with time zone | NO | now() |
| public | schedule_exceptions | updated_at | timestamp with time zone | NO | now() |
| public | section_reads | user_id | uuid | NO | — |
| public | section_reads | section | text | NO | — |
| public | section_reads | last_seen_at | timestamp with time zone | NO | now() |
| public | settings | key | text | NO | — |
| public | settings | value | text | YES | — |
| public | stock_movements | id | uuid | NO | gen_random_uuid() |
| public | stock_movements | product_id | uuid | NO | — |
| public | stock_movements | kind | public.movement_kind | NO | — |
| public | stock_movements | quantity | numeric | NO | — |
| public | stock_movements | reason | text | YES | — |
| public | stock_movements | purchase_order_id | uuid | YES | — |
| public | stock_movements | created_by | uuid | YES | — |
| public | stock_movements | created_at | timestamp with time zone | NO | now() |
| public | stock_movements | consultation_id | uuid | YES | — |
| public | suppliers | id | uuid | NO | gen_random_uuid() |
| public | suppliers | name | text | NO | — |
| public | suppliers | contact_name | text | YES | — |
| public | suppliers | phone | text | YES | — |
| public | suppliers | email | text | YES | — |
| public | suppliers | address | text | YES | — |
| public | suppliers | notes | text | YES | — |
| public | suppliers | created_at | timestamp with time zone | NO | now() |
| public | suppliers | updated_at | timestamp with time zone | NO | now() |
| public | user_roles | id | uuid | NO | gen_random_uuid() |
| public | user_roles | user_id | uuid | NO | — |
| public | user_roles | role | public.app_role | NO | — |
| public | user_roles | created_at | timestamp with time zone | NO | now() |
| public | vaccinations | id | uuid | NO | gen_random_uuid() |
| public | vaccinations | animal_id | uuid | NO | — |
| public | vaccinations | vaccine | text | NO | — |
| public | vaccinations | given_on | date | NO | CURRENT_DATE |
| public | vaccinations | next_due | date | YES | — |
| public | vaccinations | notes | text | YES | — |
| public | vaccinations | created_at | timestamp with time zone | NO | now() |
| public | vaccinations | consultation_id | uuid | YES | — |

### Valeurs des énumérations

| type | valeurs |
| --- | --- |
| app_role | admin, secretaire, client |
| appointment_status | a_confirmer, confirme, termine, annule, absent |
| contract_type | aucun, ferme, particulier, toilettage |
| employee_status | en_poste, sorti |
| employment_contract_type | cdi, cdd, stage, prestation |
| invoice_kind | proforma, facture |
| invoice_status | emise, payee, annulee, convertie, partiellement_payee |
| movement_kind | entree, sortie |
| payment_method | especes, mobile_money, virement, cheque |
| po_status | a_commander, commande, recu, annule |

### Contraintes et liens

| relation | nom | expression |
| --- | --- | --- |
| clinic_private.identities | identities_email_not_null | NOT NULL email |
| clinic_private.identities | identities_id_not_null | NOT NULL id |
| clinic_private.identities | identities_name_not_null | NOT NULL name |
| clinic_private.identities | identities_pkey | PRIMARY KEY (id) |
| clinic_private.bootstrap_admin | bootstrap_admin_email_not_null | NOT NULL email |
| clinic_private.bootstrap_admin | bootstrap_admin_pkey | PRIMARY KEY (email) |
| profiles | profiles_created_at_not_null | NOT NULL created_at |
| profiles | profiles_full_name_not_null | NOT NULL full_name |
| profiles | profiles_id_fkey | FOREIGN KEY (id) REFERENCES clinic_private.identities(id) ON DELETE CASCADE |
| profiles | profiles_id_not_null | NOT NULL id |
| profiles | profiles_is_active_not_null | NOT NULL is_active |
| profiles | profiles_pkey | PRIMARY KEY (id) |
| user_roles | user_roles_created_at_not_null | NOT NULL created_at |
| user_roles | user_roles_id_not_null | NOT NULL id |
| user_roles | user_roles_pkey | PRIMARY KEY (id) |
| user_roles | user_roles_role_not_null | NOT NULL role |
| user_roles | user_roles_user_id_fkey | FOREIGN KEY (user_id) REFERENCES clinic_private.identities(id) ON DELETE CASCADE |
| user_roles | user_roles_user_id_not_null | NOT NULL user_id |
| user_roles | user_roles_user_id_role_key | UNIQUE (user_id, role) |
| counters | counters_current_value_not_null | NOT NULL current_value |
| counters | counters_pkey | PRIMARY KEY (scope) |
| counters | counters_scope_not_null | NOT NULL scope |
| clients | clients_contract_type_not_null | NOT NULL contract_type |
| clients | clients_created_at_not_null | NOT NULL created_at |
| clients | clients_full_name_not_null | NOT NULL full_name |
| clients | clients_id_not_null | NOT NULL id |
| clients | clients_is_demo_not_null | NOT NULL is_demo |
| clients | clients_phone_not_null | NOT NULL phone |
| clients | clients_pkey | PRIMARY KEY (id) |
| clients | clients_profile_id_fkey | FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE SET NULL |
| animals | animals_client_id_fkey | FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE |
| animals | animals_client_id_not_null | NOT NULL client_id |
| animals | animals_created_at_not_null | NOT NULL created_at |
| animals | animals_id_not_null | NOT NULL id |
| animals | animals_name_not_null | NOT NULL name |
| animals | animals_pkey | PRIMARY KEY (id) |
| animals | animals_record_no_key | UNIQUE (record_no) |
| animals | animals_species_not_null | NOT NULL species |
| appointments | appointments_animal_id_fkey | FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE SET NULL |
| appointments | appointments_assigned_to_fkey | FOREIGN KEY (assigned_to) REFERENCES profiles(id) ON DELETE SET NULL |
| appointments | appointments_client_id_fkey | FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL |
| appointments | appointments_created_at_not_null | NOT NULL created_at |
| appointments | appointments_id_not_null | NOT NULL id |
| appointments | appointments_is_emergency_not_null | NOT NULL is_emergency |
| appointments | appointments_pkey | PRIMARY KEY (id) |
| appointments | appointments_scheduled_date_not_null | NOT NULL scheduled_date |
| appointments | appointments_scheduled_time_not_null | NOT NULL scheduled_time |
| appointments | appointments_source_not_null | NOT NULL source |
| appointments | appointments_status_not_null | NOT NULL status |
| contract_requests | contract_requests_client_id_fkey | FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL |
| contract_requests | contract_requests_contract_type_not_null | NOT NULL contract_type |
| contract_requests | contract_requests_created_at_not_null | NOT NULL created_at |
| contract_requests | contract_requests_full_name_not_null | NOT NULL full_name |
| contract_requests | contract_requests_id_not_null | NOT NULL id |
| contract_requests | contract_requests_phone_not_null | NOT NULL phone |
| contract_requests | contract_requests_pkey | PRIMARY KEY (id) |
| contract_requests | contract_requests_request_no_key | UNIQUE (request_no) |
| contract_requests | contract_requests_status_check | CHECK ((status = ANY (ARRAY['nouvelle'::text, 'en_cours'::text, 'acceptee'::text, 'refusee'::text]))) |
| contract_requests | contract_requests_status_not_null | NOT NULL status |
| consultations | consultations_animal_id_fkey | FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE CASCADE |
| consultations | consultations_animal_id_not_null | NOT NULL animal_id |
| consultations | consultations_appointment_id_fkey | FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL |
| consultations | consultations_client_id_fkey | FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL |
| consultations | consultations_consult_date_not_null | NOT NULL consult_date |
| consultations | consultations_created_at_not_null | NOT NULL created_at |
| consultations | consultations_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL |
| consultations | consultations_id_not_null | NOT NULL id |
| consultations | consultations_pkey | PRIMARY KEY (id) |
| vaccinations | vaccinations_animal_id_fkey | FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE CASCADE |
| vaccinations | vaccinations_animal_id_not_null | NOT NULL animal_id |
| vaccinations | vaccinations_consultation_id_fkey | FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE SET NULL |
| vaccinations | vaccinations_created_at_not_null | NOT NULL created_at |
| vaccinations | vaccinations_given_on_not_null | NOT NULL given_on |
| vaccinations | vaccinations_id_not_null | NOT NULL id |
| vaccinations | vaccinations_pkey | PRIMARY KEY (id) |
| vaccinations | vaccinations_vaccine_not_null | NOT NULL vaccine |
| prescriptions | prescriptions_animal_id_fkey | FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE CASCADE |
| prescriptions | prescriptions_animal_id_not_null | NOT NULL animal_id |
| prescriptions | prescriptions_consultation_id_fkey | FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE SET NULL |
| prescriptions | prescriptions_created_at_not_null | NOT NULL created_at |
| prescriptions | prescriptions_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) |
| prescriptions | prescriptions_id_not_null | NOT NULL id |
| prescriptions | prescriptions_pkey | PRIMARY KEY (id) |
| prescriptions | prescriptions_prescribed_on_not_null | NOT NULL prescribed_on |
| prescriptions | prescriptions_validated_not_null | NOT NULL validated |
| settings | settings_key_not_null | NOT NULL key |
| settings | settings_pkey | PRIMARY KEY (key) |
| invoices | invoices_animal_id_fkey | FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE SET NULL |
| invoices | invoices_client_id_fkey | FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL |
| invoices | invoices_consultation_id_fkey | FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE SET NULL |
| invoices | invoices_contract_type_not_null | NOT NULL contract_type |
| invoices | invoices_converted_to_fkey | FOREIGN KEY (converted_to) REFERENCES invoices(id) ON DELETE SET NULL |
| invoices | invoices_created_at_not_null | NOT NULL created_at |
| invoices | invoices_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL |
| invoices | invoices_id_not_null | NOT NULL id |
| invoices | invoices_issue_date_not_null | NOT NULL issue_date |
| invoices | invoices_kind_not_null | NOT NULL kind |
| invoices | invoices_number_key | UNIQUE (number) |
| invoices | invoices_pkey | PRIMARY KEY (id) |
| invoices | invoices_status_not_null | NOT NULL status |
| invoices | invoices_total_xaf_not_null | NOT NULL total_xaf |
| invoice_items | invoice_items_created_at_not_null | NOT NULL created_at |
| invoice_items | invoice_items_id_not_null | NOT NULL id |
| invoice_items | invoice_items_invoice_id_fkey | FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE |
| invoice_items | invoice_items_invoice_id_not_null | NOT NULL invoice_id |
| invoice_items | invoice_items_label_not_null | NOT NULL label |
| invoice_items | invoice_items_pkey | PRIMARY KEY (id) |
| invoice_items | invoice_items_quantity_not_null | NOT NULL quantity |
| invoice_items | invoice_items_unit_price_xaf_not_null | NOT NULL unit_price_xaf |
| cash_entries | cash_entries_amount_in_xaf_not_null | NOT NULL amount_in_xaf |
| cash_entries | cash_entries_amount_out_xaf_not_null | NOT NULL amount_out_xaf |
| cash_entries | cash_entries_created_at_not_null | NOT NULL created_at |
| cash_entries | cash_entries_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL |
| cash_entries | cash_entries_entry_date_not_null | NOT NULL entry_date |
| cash_entries | cash_entries_id_not_null | NOT NULL id |
| cash_entries | cash_entries_invoice_id_fkey | FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL |
| cash_entries | cash_entries_label_not_null | NOT NULL label |
| cash_entries | cash_entries_number_key | UNIQUE (number) |
| cash_entries | cash_entries_payment_id_fkey | FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL |
| cash_entries | cash_entries_pkey | PRIMARY KEY (id) |
| cash_entries | cash_entries_purchase_order_id_fkey | FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE SET NULL |
| products | products_created_at_not_null | NOT NULL created_at |
| products | products_id_not_null | NOT NULL id |
| products | products_name_not_null | NOT NULL name |
| products | products_pkey | PRIMARY KEY (id) |
| products | products_product_no_key | UNIQUE (product_no) |
| products | products_purchase_price_xaf_not_null | NOT NULL purchase_price_xaf |
| products | products_quantity_not_null | NOT NULL quantity |
| products | products_sale_price_xaf_not_null | NOT NULL sale_price_xaf |
| products | products_supplier_id_fkey | FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL |
| products | products_threshold_not_null | NOT NULL threshold |
| products | products_unit_not_null | NOT NULL unit |
| stock_movements | stock_movements_consultation_id_fkey | FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE SET NULL |
| stock_movements | stock_movements_created_at_not_null | NOT NULL created_at |
| stock_movements | stock_movements_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL |
| stock_movements | stock_movements_id_not_null | NOT NULL id |
| stock_movements | stock_movements_kind_not_null | NOT NULL kind |
| stock_movements | stock_movements_pkey | PRIMARY KEY (id) |
| stock_movements | stock_movements_product_id_fkey | FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE |
| stock_movements | stock_movements_product_id_not_null | NOT NULL product_id |
| stock_movements | stock_movements_quantity_not_null | NOT NULL quantity |
| purchase_orders | purchase_orders_created_at_not_null | NOT NULL created_at |
| purchase_orders | purchase_orders_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL |
| purchase_orders | purchase_orders_id_not_null | NOT NULL id |
| purchase_orders | purchase_orders_number_key | UNIQUE (number) |
| purchase_orders | purchase_orders_order_date_not_null | NOT NULL order_date |
| purchase_orders | purchase_orders_pkey | PRIMARY KEY (id) |
| purchase_orders | purchase_orders_status_not_null | NOT NULL status |
| purchase_orders | purchase_orders_supplier_id_fkey | FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL |
| purchase_orders | purchase_orders_supplier_not_null | NOT NULL supplier |
| purchase_orders | purchase_orders_total_xaf_not_null | NOT NULL total_xaf |
| purchase_order_items | purchase_order_items_created_at_not_null | NOT NULL created_at |
| purchase_order_items | purchase_order_items_id_not_null | NOT NULL id |
| purchase_order_items | purchase_order_items_label_not_null | NOT NULL label |
| purchase_order_items | purchase_order_items_pkey | PRIMARY KEY (id) |
| purchase_order_items | purchase_order_items_product_id_fkey | FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL |
| purchase_order_items | purchase_order_items_purchase_order_id_fkey | FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE |
| purchase_order_items | purchase_order_items_purchase_order_id_not_null | NOT NULL purchase_order_id |
| purchase_order_items | purchase_order_items_quantity_not_null | NOT NULL quantity |
| purchase_order_items | purchase_order_items_unit_price_xaf_not_null | NOT NULL unit_price_xaf |
| suppliers | suppliers_created_at_not_null | NOT NULL created_at |
| suppliers | suppliers_id_not_null | NOT NULL id |
| suppliers | suppliers_name_key | UNIQUE (name) |
| suppliers | suppliers_name_not_null | NOT NULL name |
| suppliers | suppliers_pkey | PRIMARY KEY (id) |
| suppliers | suppliers_updated_at_not_null | NOT NULL updated_at |
| audit_logs | audit_logs_action_not_null | NOT NULL action |
| audit_logs | audit_logs_created_at_not_null | NOT NULL created_at |
| audit_logs | audit_logs_id_not_null | NOT NULL id |
| audit_logs | audit_logs_pkey | PRIMARY KEY (id) |
| audit_logs | audit_logs_summary_not_null | NOT NULL summary |
| audit_logs | audit_logs_table_name_not_null | NOT NULL table_name |
| prescription_items | prescription_items_created_at_not_null | NOT NULL created_at |
| prescription_items | prescription_items_id_not_null | NOT NULL id |
| prescription_items | prescription_items_medication_not_null | NOT NULL medication |
| prescription_items | prescription_items_pkey | PRIMARY KEY (id) |
| prescription_items | prescription_items_prescription_id_fkey | FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE |
| prescription_items | prescription_items_prescription_id_not_null | NOT NULL prescription_id |
| prescription_items | prescription_items_product_id_fkey | FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL |
| prescription_items | prescription_items_quantity_not_null | NOT NULL quantity |
| opening_hours | opening_hours_capacity_check | CHECK ((capacity > 0)) |
| opening_hours | opening_hours_capacity_not_null | NOT NULL capacity |
| opening_hours | opening_hours_closes_at_not_null | NOT NULL closes_at |
| opening_hours | opening_hours_created_at_not_null | NOT NULL created_at |
| opening_hours | opening_hours_id_not_null | NOT NULL id |
| opening_hours | opening_hours_is_open_not_null | NOT NULL is_open |
| opening_hours | opening_hours_opens_at_not_null | NOT NULL opens_at |
| opening_hours | opening_hours_pkey | PRIMARY KEY (id) |
| opening_hours | opening_hours_slot_minutes_check | CHECK (((slot_minutes >= 5) AND (slot_minutes <= 240))) |
| opening_hours | opening_hours_slot_minutes_not_null | NOT NULL slot_minutes |
| opening_hours | opening_hours_updated_at_not_null | NOT NULL updated_at |
| opening_hours | opening_hours_weekday_check | CHECK (((weekday >= 0) AND (weekday <= 6))) |
| opening_hours | opening_hours_weekday_not_null | NOT NULL weekday |
| opening_hours | opening_hours_weekday_opens_at_key | UNIQUE (weekday, opens_at) |
| schedule_exceptions | schedule_exceptions_created_at_not_null | NOT NULL created_at |
| schedule_exceptions | schedule_exceptions_date_key | UNIQUE (date) |
| schedule_exceptions | schedule_exceptions_date_not_null | NOT NULL date |
| schedule_exceptions | schedule_exceptions_id_not_null | NOT NULL id |
| schedule_exceptions | schedule_exceptions_is_closed_not_null | NOT NULL is_closed |
| schedule_exceptions | schedule_exceptions_pkey | PRIMARY KEY (id) |
| schedule_exceptions | schedule_exceptions_updated_at_not_null | NOT NULL updated_at |
| payments | payments_amount_xaf_check | CHECK ((amount_xaf > 0)) |
| payments | payments_amount_xaf_not_null | NOT NULL amount_xaf |
| payments | payments_created_at_not_null | NOT NULL created_at |
| payments | payments_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) |
| payments | payments_id_not_null | NOT NULL id |
| payments | payments_invoice_id_fkey | FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE |
| payments | payments_invoice_id_not_null | NOT NULL invoice_id |
| payments | payments_paid_on_not_null | NOT NULL paid_on |
| payments | payments_pkey | PRIMARY KEY (id) |
| employees | employees_created_at_not_null | NOT NULL created_at |
| employees | employees_first_name_not_null | NOT NULL first_name |
| employees | employees_id_not_null | NOT NULL id |
| employees | employees_last_name_not_null | NOT NULL last_name |
| employees | employees_matricule_key | UNIQUE (matricule) |
| employees | employees_pkey | PRIMARY KEY (id) |
| employees | employees_profile_id_fkey | FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE SET NULL |
| employees | employees_status_not_null | NOT NULL status |
| employee_contracts | employee_contracts_contract_type_not_null | NOT NULL contract_type |
| employee_contracts | employee_contracts_created_at_not_null | NOT NULL created_at |
| employee_contracts | employee_contracts_created_by_fkey | FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL |
| employee_contracts | employee_contracts_employee_id_fkey | FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE |
| employee_contracts | employee_contracts_employee_id_not_null | NOT NULL employee_id |
| employee_contracts | employee_contracts_id_not_null | NOT NULL id |
| employee_contracts | employee_contracts_pkey | PRIMARY KEY (id) |
| employee_contracts | employee_contracts_salary_xaf_not_null | NOT NULL salary_xaf |
| employee_contracts | employee_contracts_start_date_not_null | NOT NULL start_date |
| section_reads | section_reads_last_seen_at_not_null | NOT NULL last_seen_at |
| section_reads | section_reads_pkey | PRIMARY KEY (user_id, section) |
| section_reads | section_reads_section_not_null | NOT NULL section |
| section_reads | section_reads_user_id_fkey | FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE |
| section_reads | section_reads_user_id_not_null | NOT NULL user_id |
| clinic_private.contract_files | contract_files_content_check | CHECK (((octet_length(content) >= 1) AND (octet_length(content) <= 10485760))) |
| clinic_private.contract_files | contract_files_content_not_null | NOT NULL content |
| clinic_private.contract_files | contract_files_mime_check | CHECK ((mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text]))) |
| clinic_private.contract_files | contract_files_mime_not_null | NOT NULL mime |
| clinic_private.contract_files | contract_files_path_not_null | NOT NULL path |
| clinic_private.contract_files | contract_files_pkey | PRIMARY KEY (path) |

### Index

| schemaname | tablename | indexname | indexdef |
| --- | --- | --- | --- |
| clinic_private | bootstrap_admin | bootstrap_admin_pkey | CREATE UNIQUE INDEX bootstrap_admin_pkey ON clinic_private.bootstrap_admin USING btree (email) |
| clinic_private | contract_files | contract_files_pkey | CREATE UNIQUE INDEX contract_files_pkey ON clinic_private.contract_files USING btree (path) |
| clinic_private | identities | identities_pkey | CREATE UNIQUE INDEX identities_pkey ON clinic_private.identities USING btree (id) |
| public | animals | animals_pkey | CREATE UNIQUE INDEX animals_pkey ON public.animals USING btree (id) |
| public | animals | animals_record_no_key | CREATE UNIQUE INDEX animals_record_no_key ON public.animals USING btree (record_no) |
| public | appointments | appointments_pkey | CREATE UNIQUE INDEX appointments_pkey ON public.appointments USING btree (id) |
| public | audit_logs | audit_logs_action_idx | CREATE INDEX audit_logs_action_idx ON public.audit_logs USING btree (action) |
| public | audit_logs | audit_logs_created_at_idx | CREATE INDEX audit_logs_created_at_idx ON public.audit_logs USING btree (created_at DESC) |
| public | audit_logs | audit_logs_pkey | CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id) |
| public | cash_entries | cash_entries_number_key | CREATE UNIQUE INDEX cash_entries_number_key ON public.cash_entries USING btree (number) |
| public | cash_entries | cash_entries_pkey | CREATE UNIQUE INDEX cash_entries_pkey ON public.cash_entries USING btree (id) |
| public | cash_entries | uq_cash_entries_invoice_regul | CREATE UNIQUE INDEX uq_cash_entries_invoice_regul ON public.cash_entries USING btree (invoice_id, kind_tag) WHERE ((invoice_id IS NOT NULL) AND (kind_tag <> 'encaissement'::text)) |
| public | cash_entries | uq_cash_entries_payment | CREATE UNIQUE INDEX uq_cash_entries_payment ON public.cash_entries USING btree (payment_id) WHERE (payment_id IS NOT NULL) |
| public | clients | clients_phone_idx | CREATE INDEX clients_phone_idx ON public.clients USING btree (phone) |
| public | clients | clients_pkey | CREATE UNIQUE INDEX clients_pkey ON public.clients USING btree (id) |
| public | consultations | consultations_pkey | CREATE UNIQUE INDEX consultations_pkey ON public.consultations USING btree (id) |
| public | contract_requests | contract_requests_pkey | CREATE UNIQUE INDEX contract_requests_pkey ON public.contract_requests USING btree (id) |
| public | contract_requests | contract_requests_request_no_key | CREATE UNIQUE INDEX contract_requests_request_no_key ON public.contract_requests USING btree (request_no) |
| public | counters | counters_pkey | CREATE UNIQUE INDEX counters_pkey ON public.counters USING btree (scope) |
| public | employee_contracts | employee_contracts_pkey | CREATE UNIQUE INDEX employee_contracts_pkey ON public.employee_contracts USING btree (id) |
| public | employee_contracts | idx_employee_contracts_employee | CREATE INDEX idx_employee_contracts_employee ON public.employee_contracts USING btree (employee_id, start_date DESC) |
| public | employees | employees_matricule_key | CREATE UNIQUE INDEX employees_matricule_key ON public.employees USING btree (matricule) |
| public | employees | employees_pkey | CREATE UNIQUE INDEX employees_pkey ON public.employees USING btree (id) |
| public | invoice_items | invoice_items_pkey | CREATE UNIQUE INDEX invoice_items_pkey ON public.invoice_items USING btree (id) |
| public | invoices | idx_invoices_consultation | CREATE INDEX idx_invoices_consultation ON public.invoices USING btree (consultation_id) |
| public | invoices | invoices_number_key | CREATE UNIQUE INDEX invoices_number_key ON public.invoices USING btree (number) |
| public | invoices | invoices_pkey | CREATE UNIQUE INDEX invoices_pkey ON public.invoices USING btree (id) |
| public | opening_hours | opening_hours_pkey | CREATE UNIQUE INDEX opening_hours_pkey ON public.opening_hours USING btree (id) |
| public | opening_hours | opening_hours_weekday_opens_at_key | CREATE UNIQUE INDEX opening_hours_weekday_opens_at_key ON public.opening_hours USING btree (weekday, opens_at) |
| public | payments | idx_payments_invoice | CREATE INDEX idx_payments_invoice ON public.payments USING btree (invoice_id) |
| public | payments | payments_pkey | CREATE UNIQUE INDEX payments_pkey ON public.payments USING btree (id) |
| public | prescription_items | prescription_items_pkey | CREATE UNIQUE INDEX prescription_items_pkey ON public.prescription_items USING btree (id) |
| public | prescriptions | prescriptions_pkey | CREATE UNIQUE INDEX prescriptions_pkey ON public.prescriptions USING btree (id) |
| public | products | products_pkey | CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id) |
| public | products | products_product_no_key | CREATE UNIQUE INDEX products_product_no_key ON public.products USING btree (product_no) |
| public | profiles | profiles_pkey | CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id) |
| public | purchase_order_items | purchase_order_items_pkey | CREATE UNIQUE INDEX purchase_order_items_pkey ON public.purchase_order_items USING btree (id) |
| public | purchase_orders | purchase_orders_number_key | CREATE UNIQUE INDEX purchase_orders_number_key ON public.purchase_orders USING btree (number) |
| public | purchase_orders | purchase_orders_pkey | CREATE UNIQUE INDEX purchase_orders_pkey ON public.purchase_orders USING btree (id) |
| public | schedule_exceptions | schedule_exceptions_date_key | CREATE UNIQUE INDEX schedule_exceptions_date_key ON public.schedule_exceptions USING btree (date) |
| public | schedule_exceptions | schedule_exceptions_pkey | CREATE UNIQUE INDEX schedule_exceptions_pkey ON public.schedule_exceptions USING btree (id) |
| public | section_reads | section_reads_pkey | CREATE UNIQUE INDEX section_reads_pkey ON public.section_reads USING btree (user_id, section) |
| public | settings | settings_pkey | CREATE UNIQUE INDEX settings_pkey ON public.settings USING btree (key) |
| public | stock_movements | idx_stock_movements_consultation | CREATE INDEX idx_stock_movements_consultation ON public.stock_movements USING btree (consultation_id) |
| public | stock_movements | stock_movements_pkey | CREATE UNIQUE INDEX stock_movements_pkey ON public.stock_movements USING btree (id) |
| public | suppliers | suppliers_name_key | CREATE UNIQUE INDEX suppliers_name_key ON public.suppliers USING btree (name) |
| public | suppliers | suppliers_pkey | CREATE UNIQUE INDEX suppliers_pkey ON public.suppliers USING btree (id) |
| public | user_roles | user_roles_pkey | CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (id) |
| public | user_roles | user_roles_user_id_role_key | CREATE UNIQUE INDEX user_roles_user_id_role_key ON public.user_roles USING btree (user_id, role) |
| public | vaccinations | idx_vaccinations_consultation | CREATE INDEX idx_vaccinations_consultation ON public.vaccinations USING btree (consultation_id) |
| public | vaccinations | vaccinations_pkey | CREATE UNIQUE INDEX vaccinations_pkey ON public.vaccinations USING btree (id) |

### Vues

| schemaname | viewname | definition |
| --- | --- | --- |
| public | client_consultations | SELECT c.id, c.animal_id, c.consult_date, c.weight_kg, c.temperature_c, c.diet, c.client_summary FROM ((consultations c JOIN animals a ON ((a.id = c.animal_id))) JOIN clients cl ON ((cl.id = a.client_id))) WHERE ((cl.profile_id = (auth.user_id())::uuid) OR is_staff()); |

### Politiques par ligne

| schemaname | tablename | policyname | roles | cmd | qual | with_check |
| --- | --- | --- | --- | --- | --- | --- |
| public | animals | animals_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM clients c WHERE ((c.id = animals.client_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | animals | animals_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | appointments | appt_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM clients c WHERE ((c.id = appointments.client_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | appointments | appt_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | appointments | pages_count_requests | {ciel_pages} | SELECT | true | — |
| public | audit_logs | audit_admin_select | {authenticated} | SELECT | is_admin() | — |
| public | cash_entries | cash_admin_delete | {authenticated} | DELETE | is_admin() | — |
| public | cash_entries | cash_staff_insert | {authenticated} | INSERT | — | is_staff() |
| public | cash_entries | cash_staff_select | {authenticated} | SELECT | is_staff() | — |
| public | cash_entries | cash_staff_update | {authenticated} | UPDATE | is_staff() | is_staff() |
| public | clients | clients_admin_delete | {authenticated} | DELETE | is_admin() | — |
| public | clients | clients_own_select | {authenticated} | SELECT | (profile_id = (auth.user_id())::uuid) | — |
| public | clients | clients_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | consultations | consult_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM (animals a JOIN clients c ON ((c.id = a.client_id))) WHERE ((a.id = consultations.animal_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | consultations | consult_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | contract_requests | cr_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | contract_requests | pages_count_contracts | {ciel_pages} | SELECT | true | — |
| public | contract_requests | pages_submit_contracts | {ciel_pages} | INSERT | — | true |
| public | counters | counters_staff_select | {authenticated} | SELECT | is_staff() | — |
| public | employee_contracts | Staff manage employee contracts | {authenticated} | ALL | is_staff() | is_staff() |
| public | employees | Staff manage employees | {authenticated} | ALL | is_staff() | is_staff() |
| public | invoice_items | invitem_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM (invoices i JOIN clients c ON ((c.id = i.client_id))) WHERE ((i.id = invoice_items.invoice_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | invoice_items | invitem_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | invoices | inv_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM clients c WHERE ((c.id = invoices.client_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | invoices | inv_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | opening_hours | Horaires lisibles publiquement | {public} | SELECT | true | — |
| public | opening_hours | Personnel gere les horaires | {authenticated} | ALL | is_staff() | is_staff() |
| public | payments | Admin delete payments | {authenticated} | DELETE | is_admin() | — |
| public | payments | Staff insert payments | {authenticated} | INSERT | — | is_staff() |
| public | payments | Staff read payments | {authenticated} | SELECT | is_staff() | — |
| public | payments | payments_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM (invoices i JOIN clients c ON ((c.id = i.client_id))) WHERE ((i.id = payments.invoice_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | prescription_items | presc_item_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM ((prescriptions pr JOIN animals a ON ((a.id = pr.animal_id))) JOIN clients c ON ((c.id = a.client_id))) WHERE ((pr.id = prescription_items.prescription_id) AND pr.validated AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | prescription_items | presc_item_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | prescriptions | presc_own_select | {authenticated} | SELECT | (validated AND (EXISTS ( SELECT 1 FROM (animals a JOIN clients c ON ((c.id = a.client_id))) WHERE ((a.id = prescriptions.animal_id) AND (c.profile_id = (auth.user_id())::uuid))))) | — |
| public | prescriptions | presc_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | products | prod_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | profiles | profiles_self_insert | {authenticated} | INSERT | — | (id = (auth.user_id())::uuid) |
| public | profiles | profiles_self_or_staff_select | {authenticated} | SELECT | ((id = (auth.user_id())::uuid) OR is_staff()) | — |
| public | profiles | profiles_self_update | {authenticated} | UPDATE | ((id = (auth.user_id())::uuid) OR is_admin()) | ((id = (auth.user_id())::uuid) OR is_admin()) |
| public | purchase_order_items | poitem_admin_all | {authenticated} | ALL | is_admin() | is_admin() |
| public | purchase_order_items | poitem_staff_select | {authenticated} | SELECT | is_staff() | — |
| public | purchase_orders | po_admin_all | {authenticated} | ALL | is_admin() | is_admin() |
| public | purchase_orders | po_staff_select | {authenticated} | SELECT | is_staff() | — |
| public | schedule_exceptions | Exceptions lisibles par le personnel | {authenticated} | SELECT | is_staff() | — |
| public | schedule_exceptions | Personnel gere les exceptions | {authenticated} | ALL | is_staff() | is_staff() |
| public | section_reads | own_section_reads_delete | {authenticated} | DELETE | (user_id = (auth.user_id())::uuid) | — |
| public | section_reads | own_section_reads_insert | {authenticated} | INSERT | — | (user_id = (auth.user_id())::uuid) |
| public | section_reads | own_section_reads_select | {authenticated} | SELECT | (user_id = (auth.user_id())::uuid) | — |
| public | section_reads | own_section_reads_update | {authenticated} | UPDATE | (user_id = (auth.user_id())::uuid) | (user_id = (auth.user_id())::uuid) |
| public | settings | settings_admin_write | {authenticated} | ALL | is_admin() | is_admin() |
| public | settings | settings_read_public_clinic | {anonymous,authenticated} | SELECT | (key ~~ 'clinic\_%'::text) | — |
| public | settings | settings_read_staff | {authenticated} | SELECT | is_staff() | — |
| public | stock_movements | mov_staff_all | {authenticated} | ALL | is_staff() | is_staff() |
| public | suppliers | suppliers_admin_delete | {authenticated} | DELETE | is_admin() | — |
| public | suppliers | suppliers_admin_insert | {authenticated} | INSERT | — | is_admin() |
| public | suppliers | suppliers_admin_update | {authenticated} | UPDATE | is_admin() | is_admin() |
| public | suppliers | suppliers_staff_select | {authenticated} | SELECT | is_staff() | — |
| public | user_roles | roles_admin_delete | {authenticated} | DELETE | is_admin() | — |
| public | user_roles | roles_admin_insert | {authenticated} | INSERT | — | is_admin() |
| public | user_roles | roles_admin_update | {authenticated} | UPDATE | is_admin() | is_admin() |
| public | user_roles | roles_self_or_staff_select | {authenticated} | SELECT | ((user_id = (auth.user_id())::uuid) OR is_staff()) | — |
| public | vaccinations | vacc_own_select | {authenticated} | SELECT | (EXISTS ( SELECT 1 FROM (animals a JOIN clients c ON ((c.id = a.client_id))) WHERE ((a.id = vaccinations.animal_id) AND (c.profile_id = (auth.user_id())::uuid)))) | — |
| public | vaccinations | vacc_staff_all | {authenticated} | ALL | is_staff() | is_staff() |

### Droits SQL des rôles applicatifs

| table_schema | table_name | grantee | droits |
| --- | --- | --- | --- |
| clinic_private | contract_files | ciel_pages | DELETE, INSERT, SELECT, UPDATE |
| public | animals | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | appointments | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | audit_logs | authenticated | SELECT |
| public | cash_entries | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | client_consultations | authenticated | SELECT |
| public | clients | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | consultations | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | contract_requests | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | counters | authenticated | SELECT |
| public | employee_contracts | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | employees | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | invoice_items | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | invoices | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | opening_hours | anonymous | SELECT |
| public | opening_hours | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | payments | authenticated | DELETE, INSERT, SELECT |
| public | prescription_items | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | prescriptions | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | products | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | profiles | authenticated | INSERT, SELECT, UPDATE |
| public | purchase_order_items | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | purchase_orders | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | schedule_exceptions | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | section_reads | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | settings | anonymous | SELECT |
| public | settings | authenticated | SELECT |
| public | stock_movements | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | suppliers | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | user_roles | authenticated | DELETE, INSERT, SELECT, UPDATE |
| public | vaccinations | authenticated | DELETE, INSERT, SELECT, UPDATE |

### Droits par colonne

| table_schema | table_name | grantee | privilege_type | colonnes |
| --- | --- | --- | --- | --- |
| clinic_private | contract_files | ciel_pages | INSERT | content, mime, path |
| clinic_private | contract_files | ciel_pages | SELECT | content, mime, path |
| clinic_private | contract_files | ciel_pages | UPDATE | content, mime, path |
| public | animals | authenticated | INSERT | allergies, birth_date, breed, client_id, created_at, diet, id, name, origin, record_no, sex, species, weight_kg |
| public | animals | authenticated | SELECT | allergies, birth_date, breed, client_id, created_at, diet, id, name, origin, record_no, sex, species, weight_kg |
| public | animals | authenticated | UPDATE | allergies, birth_date, breed, client_id, created_at, diet, id, name, origin, record_no, sex, species, weight_kg |
| public | appointments | authenticated | INSERT | animal_id, animal_name, assigned_to, client_id, contact_name, contact_phone, created_at, id, is_emergency, notes, quartier, reason, scheduled_date, scheduled_time, source, species, status |
| public | appointments | authenticated | SELECT | animal_id, animal_name, assigned_to, client_id, contact_name, contact_phone, created_at, id, is_emergency, notes, quartier, reason, scheduled_date, scheduled_time, source, species, status |
| public | appointments | authenticated | UPDATE | animal_id, animal_name, assigned_to, client_id, contact_name, contact_phone, created_at, id, is_emergency, notes, quartier, reason, scheduled_date, scheduled_time, source, species, status |
| public | appointments | ciel_pages | SELECT | contact_phone, created_at |
| public | audit_logs | authenticated | SELECT | action, actor_email, actor_id, created_at, id, record_id, summary, table_name |
| public | cash_entries | authenticated | INSERT | amount_in_xaf, amount_out_xaf, created_at, created_by, entry_date, id, invoice_id, kind_tag, label, notes, number, payment_id, payment_method, purchase_order_id |
| public | cash_entries | authenticated | SELECT | amount_in_xaf, amount_out_xaf, created_at, created_by, entry_date, id, invoice_id, kind_tag, label, notes, number, payment_id, payment_method, purchase_order_id |
| public | cash_entries | authenticated | UPDATE | amount_in_xaf, amount_out_xaf, created_at, created_by, entry_date, id, invoice_id, kind_tag, label, notes, number, payment_id, payment_method, purchase_order_id |
| public | client_consultations | authenticated | SELECT | animal_id, client_summary, consult_date, diet, id, temperature_c, weight_kg |
| public | clients | authenticated | INSERT | address, contract_type, created_at, email, full_name, id, is_demo, notes, phone, profile_id, quartier |
| public | clients | authenticated | SELECT | address, contract_type, created_at, email, full_name, id, is_demo, notes, phone, profile_id, quartier |
| public | clients | authenticated | UPDATE | address, contract_type, created_at, email, full_name, id, is_demo, notes, phone, profile_id, quartier |
| public | consultations | authenticated | INSERT | animal_id, appointment_id, client_id, client_summary, consult_date, created_at, created_by, diagnosis, diet, id, internal_note, temperature_c, treatment, weight_kg |
| public | consultations | authenticated | SELECT | animal_id, appointment_id, client_id, client_summary, consult_date, created_at, created_by, diagnosis, diet, id, internal_note, temperature_c, treatment, weight_kg |
| public | consultations | authenticated | UPDATE | animal_id, appointment_id, client_id, client_summary, consult_date, created_at, created_by, diagnosis, diet, id, internal_note, temperature_c, treatment, weight_kg |
| public | contract_requests | authenticated | INSERT | client_id, contract_type, created_at, full_name, id, message, phone, quartier, request_no, status |
| public | contract_requests | authenticated | SELECT | client_id, contract_type, created_at, full_name, id, message, phone, quartier, request_no, status |
| public | contract_requests | authenticated | UPDATE | client_id, contract_type, created_at, full_name, id, message, phone, quartier, request_no, status |
| public | contract_requests | ciel_pages | INSERT | contract_type, full_name, message, phone, quartier |
| public | contract_requests | ciel_pages | SELECT | created_at, id, phone |
| public | counters | authenticated | SELECT | current_value, scope |
| public | employee_contracts | authenticated | INSERT | contract_type, created_at, created_by, employee_id, end_date, file_path, id, notes, salary_xaf, start_date |
| public | employee_contracts | authenticated | SELECT | contract_type, created_at, created_by, employee_id, end_date, file_path, id, notes, salary_xaf, start_date |
| public | employee_contracts | authenticated | UPDATE | contract_type, created_at, created_by, employee_id, end_date, file_path, id, notes, salary_xaf, start_date |
| public | employees | authenticated | INSERT | address, created_at, email, first_name, hired_on, id, job_title, last_name, matricule, notes, phone, profile_id, quartier, status |
| public | employees | authenticated | SELECT | address, created_at, email, first_name, hired_on, id, job_title, last_name, matricule, notes, phone, profile_id, quartier, status |
| public | employees | authenticated | UPDATE | address, created_at, email, first_name, hired_on, id, job_title, last_name, matricule, notes, phone, profile_id, quartier, status |
| public | invoice_items | authenticated | INSERT | created_at, id, invoice_id, label, quantity, unit_price_xaf |
| public | invoice_items | authenticated | SELECT | created_at, id, invoice_id, label, quantity, unit_price_xaf |
| public | invoice_items | authenticated | UPDATE | created_at, id, invoice_id, label, quantity, unit_price_xaf |
| public | invoices | authenticated | INSERT | animal_id, client_id, client_label, client_phone, consultation_id, contract_type, converted_to, created_at, created_by, id, issue_date, kind, notes, number, paid_at, payment_method, status, total_xaf |
| public | invoices | authenticated | SELECT | animal_id, client_id, client_label, client_phone, consultation_id, contract_type, converted_to, created_at, created_by, id, issue_date, kind, notes, number, paid_at, payment_method, status, total_xaf |
| public | invoices | authenticated | UPDATE | animal_id, client_id, client_label, client_phone, consultation_id, contract_type, converted_to, created_at, created_by, id, issue_date, kind, notes, number, paid_at, payment_method, status, total_xaf |
| public | opening_hours | anonymous | SELECT | capacity, closes_at, created_at, id, is_open, opens_at, slot_minutes, updated_at, weekday |
| public | opening_hours | authenticated | INSERT | capacity, closes_at, created_at, id, is_open, opens_at, slot_minutes, updated_at, weekday |
| public | opening_hours | authenticated | SELECT | capacity, closes_at, created_at, id, is_open, opens_at, slot_minutes, updated_at, weekday |
| public | opening_hours | authenticated | UPDATE | capacity, closes_at, created_at, id, is_open, opens_at, slot_minutes, updated_at, weekday |
| public | payments | authenticated | INSERT | amount_xaf, created_at, created_by, id, invoice_id, notes, paid_on |
| public | payments | authenticated | SELECT | amount_xaf, created_at, created_by, id, invoice_id, notes, paid_on |
| public | prescription_items | authenticated | INSERT | created_at, dosage, duration, id, medication, notes, prescription_id, product_id, quantity |
| public | prescription_items | authenticated | SELECT | created_at, dosage, duration, id, medication, notes, prescription_id, product_id, quantity |
| public | prescription_items | authenticated | UPDATE | created_at, dosage, duration, id, medication, notes, prescription_id, product_id, quantity |
| public | prescriptions | authenticated | INSERT | animal_id, consultation_id, content, created_at, created_by, id, prescribed_on, validated |
| public | prescriptions | authenticated | SELECT | animal_id, consultation_id, content, created_at, created_by, id, prescribed_on, validated |
| public | prescriptions | authenticated | UPDATE | animal_id, consultation_id, content, created_at, created_by, id, prescribed_on, validated |
| public | products | authenticated | INSERT | created_at, expiry_date, id, laboratory, molecule, name, product_no, purchase_price_xaf, quantity, sale_price_xaf, supplier, supplier_id, threshold, type, unit |
| public | products | authenticated | SELECT | created_at, expiry_date, id, laboratory, molecule, name, product_no, purchase_price_xaf, quantity, sale_price_xaf, supplier, supplier_id, threshold, type, unit |
| public | products | authenticated | UPDATE | created_at, expiry_date, id, laboratory, molecule, name, product_no, purchase_price_xaf, quantity, sale_price_xaf, supplier, supplier_id, threshold, type, unit |
| public | profiles | authenticated | INSERT | created_at, email, full_name, id, is_active, phone |
| public | profiles | authenticated | SELECT | created_at, email, full_name, id, is_active, phone |
| public | profiles | authenticated | UPDATE | created_at, email, full_name, id, is_active, phone |
| public | purchase_order_items | authenticated | INSERT | created_at, id, label, product_id, purchase_order_id, quantity, unit_price_xaf |
| public | purchase_order_items | authenticated | SELECT | created_at, id, label, product_id, purchase_order_id, quantity, unit_price_xaf |
| public | purchase_order_items | authenticated | UPDATE | created_at, id, label, product_id, purchase_order_id, quantity, unit_price_xaf |
| public | purchase_orders | authenticated | INSERT | created_at, created_by, id, notes, number, order_date, received_at, status, supplier, supplier_id, total_xaf |
| public | purchase_orders | authenticated | SELECT | created_at, created_by, id, notes, number, order_date, received_at, status, supplier, supplier_id, total_xaf |
| public | purchase_orders | authenticated | UPDATE | created_at, created_by, id, notes, number, order_date, received_at, status, supplier, supplier_id, total_xaf |
| public | schedule_exceptions | authenticated | INSERT | closes_at, created_at, date, id, is_closed, opens_at, reason, updated_at |
| public | schedule_exceptions | authenticated | SELECT | closes_at, created_at, date, id, is_closed, opens_at, reason, updated_at |
| public | schedule_exceptions | authenticated | UPDATE | closes_at, created_at, date, id, is_closed, opens_at, reason, updated_at |
| public | section_reads | authenticated | INSERT | last_seen_at, section, user_id |
| public | section_reads | authenticated | SELECT | last_seen_at, section, user_id |
| public | section_reads | authenticated | UPDATE | last_seen_at, section, user_id |
| public | settings | anonymous | SELECT | key, value |
| public | settings | authenticated | INSERT | key, value |
| public | settings | authenticated | SELECT | key, value |
| public | settings | authenticated | UPDATE | key, value |
| public | stock_movements | authenticated | INSERT | consultation_id, created_at, created_by, id, kind, product_id, purchase_order_id, quantity, reason |
| public | stock_movements | authenticated | SELECT | consultation_id, created_at, created_by, id, kind, product_id, purchase_order_id, quantity, reason |
| public | stock_movements | authenticated | UPDATE | consultation_id, created_at, created_by, id, kind, product_id, purchase_order_id, quantity, reason |
| public | suppliers | authenticated | INSERT | address, contact_name, created_at, email, id, name, notes, phone, updated_at |
| public | suppliers | authenticated | SELECT | address, contact_name, created_at, email, id, name, notes, phone, updated_at |
| public | suppliers | authenticated | UPDATE | address, contact_name, created_at, email, id, name, notes, phone, updated_at |
| public | user_roles | authenticated | INSERT | created_at, id, role, user_id |
| public | user_roles | authenticated | SELECT | created_at, id, role, user_id |
| public | user_roles | authenticated | UPDATE | created_at, id, role, user_id |
| public | vaccinations | authenticated | INSERT | animal_id, consultation_id, created_at, given_on, id, next_due, notes, vaccine |
| public | vaccinations | authenticated | SELECT | animal_id, consultation_id, created_at, given_on, id, next_due, notes, vaccine |
| public | vaccinations | authenticated | UPDATE | animal_id, consultation_id, created_at, given_on, id, next_due, notes, vaccine |

### Déclencheurs applicatifs

| relation | tgname | declencheur |
| --- | --- | --- |
| clinic_private.identities | on_auth_user_created | CREATE TRIGGER on_auth_user_created AFTER INSERT ON clinic_private.identities FOR EACH ROW EXECUTE FUNCTION handle_new_user() |
| profiles | trg_guard_last_admin_profile | CREATE TRIGGER trg_guard_last_admin_profile BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_last_admin_profile() |
| user_roles | trg_audit_roles | CREATE TRIGGER trg_audit_roles AFTER INSERT OR DELETE OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION audit_user_roles() |
| user_roles | trg_guard_last_admin | CREATE TRIGGER trg_guard_last_admin BEFORE DELETE OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION guard_last_admin() |
| clients | trg_audit_client_update | CREATE TRIGGER trg_audit_client_update AFTER UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION audit_client_updates() |
| animals | trg_animal_no | CREATE TRIGGER trg_animal_no BEFORE INSERT ON public.animals FOR EACH ROW EXECUTE FUNCTION set_animal_no() |
| animals | trg_audit_animal_update | CREATE TRIGGER trg_audit_animal_update AFTER UPDATE ON public.animals FOR EACH ROW EXECUTE FUNCTION audit_animal_updates() |
| contract_requests | trg_contract_no | CREATE TRIGGER trg_contract_no BEFORE INSERT ON public.contract_requests FOR EACH ROW EXECUTE FUNCTION set_contract_no() |
| consultations | trg_audit_consultation_update | CREATE TRIGGER trg_audit_consultation_update AFTER UPDATE ON public.consultations FOR EACH ROW EXECUTE FUNCTION audit_consultation_updates() |
| consultations | trg_sync_constants | CREATE TRIGGER trg_sync_constants AFTER INSERT OR UPDATE ON public.consultations FOR EACH ROW EXECUTE FUNCTION sync_animal_constants() |
| invoices | trg_audit_invoices | CREATE TRIGGER trg_audit_invoices AFTER UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION audit_invoices() |
| invoices | trg_guard_proforma | CREATE TRIGGER trg_guard_proforma BEFORE INSERT OR UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION guard_proforma_payment() |
| invoices | trg_invoice_cash | CREATE TRIGGER trg_invoice_cash AFTER UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION invoice_cash_sync() |
| invoices | trg_invoice_client_snapshot | CREATE TRIGGER trg_invoice_client_snapshot BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION set_invoice_client_snapshot() |
| invoices | trg_invoice_number | CREATE TRIGGER trg_invoice_number BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION set_invoice_number() |
| invoice_items | trg_invoice_total | CREATE TRIGGER trg_invoice_total AFTER INSERT OR DELETE OR UPDATE ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION recalc_invoice_total() |
| cash_entries | trg_audit_cash | CREATE TRIGGER trg_audit_cash AFTER INSERT OR DELETE OR UPDATE ON public.cash_entries FOR EACH ROW EXECUTE FUNCTION audit_cash_entries() |
| cash_entries | trg_cash_number | CREATE TRIGGER trg_cash_number BEFORE INSERT ON public.cash_entries FOR EACH ROW EXECUTE FUNCTION set_cash_number() |
| products | trg_audit_product_delete | CREATE TRIGGER trg_audit_product_delete AFTER DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION audit_deletions() |
| products | trg_product_no | CREATE TRIGGER trg_product_no BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION set_product_no() |
| stock_movements | trg_apply_movement | CREATE TRIGGER trg_apply_movement AFTER INSERT ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION apply_stock_movement() |
| purchase_orders | trg_audit_po | CREATE TRIGGER trg_audit_po AFTER UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION audit_purchase_orders() |
| purchase_orders | trg_po_number | CREATE TRIGGER trg_po_number BEFORE INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION set_po_number() |
| purchase_order_items | trg_po_total | CREATE TRIGGER trg_po_total AFTER INSERT OR DELETE OR UPDATE ON public.purchase_order_items FOR EACH ROW EXECUTE FUNCTION recalc_po_total() |
| suppliers | trg_suppliers_updated_at | CREATE TRIGGER trg_suppliers_updated_at BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION update_updated_at_column() |
| opening_hours | trg_opening_hours_updated_at | CREATE TRIGGER trg_opening_hours_updated_at BEFORE UPDATE ON public.opening_hours FOR EACH ROW EXECUTE FUNCTION update_updated_at_column() |
| schedule_exceptions | trg_schedule_exceptions_updated_at | CREATE TRIGGER trg_schedule_exceptions_updated_at BEFORE UPDATE ON public.schedule_exceptions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column() |
| payments | trg_guard_payment_total | CREATE TRIGGER trg_guard_payment_total BEFORE INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION guard_payment_total() |
| payments | trg_sync_invoice_payments | CREATE TRIGGER trg_sync_invoice_payments AFTER INSERT OR DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION sync_invoice_from_payments() |
| employees | trg_audit_employees | CREATE TRIGGER trg_audit_employees AFTER INSERT OR DELETE OR UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION audit_employees() |
| employees | trg_employee_matricule | CREATE TRIGGER trg_employee_matricule BEFORE INSERT ON public.employees FOR EACH ROW EXECUTE FUNCTION set_employee_matricule() |
| employee_contracts | trg_audit_employee_contracts | CREATE TRIGGER trg_audit_employee_contracts AFTER INSERT OR UPDATE ON public.employee_contracts FOR EACH ROW EXECUTE FUNCTION audit_employee_contracts() |

### Signatures des fonctions

| nspname | proname | arguments | retour | security_definer |
| --- | --- | --- | --- | --- |
| clinic_private | cancel_client_appointment | _user_id uuid, _appointment_id uuid | boolean | true |
| clinic_private | claim_client_link | _user_id uuid, _client_id uuid, _full_name text, _phone text | void | true |
| clinic_private | client_link_allowed | _client_id uuid | boolean | true |
| clinic_private | create_staff | uid uuid, full_name text, email text, phone text, role app_role, hash text | void | true |
| clinic_private | get_appointment_client_id | _appointment_id uuid | uuid | true |
| clinic_private | has_clinic_account | _email text, _phone text | boolean | true |
| clinic_private | set_password | uid uuid, hash text | void | true |
| public | apply_stock_movement |  | trigger | true |
| public | audit_animal_updates |  | trigger | true |
| public | audit_cash_entries |  | trigger | true |
| public | audit_client_updates |  | trigger | true |
| public | audit_consultation_updates |  | trigger | true |
| public | audit_deletions |  | trigger | true |
| public | audit_employee_contracts |  | trigger | true |
| public | audit_employees |  | trigger | true |
| public | audit_invoices |  | trigger | true |
| public | audit_purchase_orders |  | trigger | true |
| public | audit_user_roles |  | trigger | true |
| public | book_public_appointment | _full_name text, _phone text, _quartier text, _animal_name text, _species text, _reason text, _date date, _time time without time zone, _is_emergency boolean, _email text DEFAULT NULL::text | uuid | true |
| public | create_invoice_document | _kind invoice_kind, _client_id uuid, _issue_date date, _items jsonb, _payment_amount bigint DEFAULT 0 | jsonb | false |
| public | create_staff_appointment | _client_id uuid, _client jsonb, _animal_id uuid, _animal jsonb, _scheduled_date date, _scheduled_time time without time zone, _reason text, _is_emergency boolean DEFAULT false, _vaccination jsonb DEFAULT NULL::jsonb | jsonb | false |
| public | current_clinic_user_id |  | uuid | true |
| public | delete_animal | _id uuid, _reason text | jsonb | true |
| public | delete_client | _id uuid, _reason text | jsonb | true |
| public | delete_employee | _id uuid, _reason text | jsonb | true |
| public | deletion_impact | _kind text, _id uuid | jsonb | true |
| public | ensure_clinic_profile |  | void | true |
| public | get_availability_range | _from date, _to date | TABLE(day date, is_open boolean, total_slots integer, free_slots integer) | true |
| public | get_available_slots | _date date | TABLE(slot_time time without time zone, remaining integer) | true |
| public | guard_last_admin |  | trigger | true |
| public | guard_last_admin_profile |  | trigger | true |
| public | guard_payment_total |  | trigger | true |
| public | guard_proforma_payment |  | trigger | false |
| public | handle_new_user |  | trigger | true |
| public | has_role | _user_id uuid, _role app_role | boolean | true |
| public | invoice_cash_sync |  | trigger | true |
| public | is_admin |  | boolean | true |
| public | is_staff |  | boolean | true |
| public | mark_section_seen | _section text | void | true |
| public | next_counter | _scope text | bigint | true |
| public | norm_phone | _v text | text | false |
| public | norm_text | _v text | text | false |
| public | purge_demo_data |  | void | true |
| public | recalc_invoice_total |  | trigger | true |
| public | recalc_po_total |  | trigger | true |
| public | receive_purchase_order | _po_id uuid | purchase_orders | true |
| public | reset_all_data | _reason text | jsonb | true |
| public | reset_cash_book | _reason text | jsonb | true |
| public | set_animal_no |  | trigger | true |
| public | set_cash_number |  | trigger | true |
| public | set_contract_no |  | trigger | true |
| public | set_employee_matricule |  | trigger | true |
| public | set_invoice_client_snapshot |  | trigger | true |
| public | set_invoice_number |  | trigger | true |
| public | set_po_number |  | trigger | true |
| public | set_product_no |  | trigger | true |
| public | sync_animal_constants |  | trigger | true |
| public | sync_invoice_from_payments |  | trigger | true |
| public | unseen_counts |  | jsonb | true |
| public | update_updated_at_column |  | trigger | false |
| public | write_audit | _action text, _table text, _record uuid, _summary jsonb | void | true |

## Empreintes des sources de référence

- drizzle/migrations/0000_secure_client_linking_and_lookup.sql — SHA-256 97ADA717165DDF24F1211C8BEEA4A6D2002EE5CEFAEEEBEF7C28ADA1B7985AB3
- drizzle/migrations/0001_restrict_settings_read.sql — SHA-256 B8731F263C380FA0F1DA73D8DB6674A2C551AD0A3829CBC4EC06C351499A57C2
- drizzle/migrations/0002_restrict_schedule_exceptions_read.sql — SHA-256 AD35DB3CAA8402A5338DCC1FE53F620F749C625FDB538D915CCE4B6F32F2E825
- drizzle/migrations/0003_allow_admin_settings_upsert.sql — SHA-256 CDF86CBE4B89B0FD32AA949AA2DC1FDE2BB3F647BB1AE80FD09C5DEF9DDBA53A
- drizzle/migrations/0003_client_portal_linking_and_cancel.sql — SHA-256 2546D9565FD354D2FAF9CA40B87FC1F78CA7C415E4C540ADB8768EB2361897FD
- drizzle/migrations/0004_check_account_exists.sql — SHA-256 EA4B97ACE85BA52AEE370E2949E2BBBF35B07BE14EE5896E2C30406BE20C20D9
- drizzle/migrations/meta/_journal.json — SHA-256 69FD59821D5BC21691CA5B07A254172F8CE7A9AFEF7F6353BA2F1B7604B30883
- drizzle/migrations/meta/0000_snapshot.json — SHA-256 1944B67210E8AE9A204DC79A53B17942B5CAABB37E267503F86F06470913B321
- drizzle/migrations/meta/0001_snapshot.json — SHA-256 B11328ABBD8BC0EEE1F0CBA2D2B392C6C83194C66C747E2B0EBB8664036A28BC
- drizzle/migrations/meta/0002_snapshot.json — SHA-256 7F9AA9E2512E29CA7DC7A615B7A37A513FDB4AD08F2B2180FCE664A8CC720FA9
- public/favicon.png — SHA-256 9D6633FAEA3D9263BD252CA883EFDCED9DB2EF4E408DB37453FB6F721E793157
- public/robots.txt — SHA-256 A3D27B3CA5CE32341FA9F96F01169B521B1657C05D1860C45D1E53A6258E9E8B
- scripts/init-neon.mjs — SHA-256 3D072DADB1FE1E092A5F99030084D4E21F1FA76BD25F56F28725435778460985
- scripts/neon-clinic.sql — SHA-256 8CD8FB0CE213ED18A99FA274FE1D5DB1199633510DC0D29AED7E5D0A12BC2B18
- src/assets/hero-clinic.jpg — SHA-256 DE34E7CAC89D5E8F66E0585C82ABA4F9550A281E7EBB7C50DAFD133F98232505
- src/assets/logo-ciel.png — SHA-256 9D6633FAEA3D9263BD252CA883EFDCED9DB2EF4E408DB37453FB6F721E793157
- src/components/app/AgendaViews.tsx — SHA-256 B7A2E3B00389FE0D48DABAF7A86118AD47A1739C139EBD9498AC118F483C5215
- src/components/app/AppShell.tsx — SHA-256 A2D677725B393B34336E145D65B9B939F9A6CF735AA4CB7B06663F9E4300996E
- src/components/app/ClientPicker.tsx — SHA-256 A3DE4D948E6F1DF01B6152B16813D4CE0344CFD3DDB8FE6B66E4B1341A9506F0
- src/components/app/DataList.tsx — SHA-256 9F1D73163F315CC21C2CF4FD45ED71A43D6986AF82E4AEF27FB22D7633169A6C
- src/components/app/DeleteRecordDialog.tsx — SHA-256 5A201490D0B97B4719DF773FB68C7108CAC21DE720B043455398169091D37A86
- src/components/app/MonthSchedule.tsx — SHA-256 8ACBBE1B8EAE70BDB683CC6F6B05304F46816196AB0DA5657949E64CE9ACB524
- src/components/app/PaymentBlock.tsx — SHA-256 E6C5D22C84A02C0EF6C944629AE9CF78B0DEFF6B3A872405B83C6CD74214292B
- src/components/app/ReminderPicker.tsx — SHA-256 AD62FD1A745E1245477B2895AE17A8A018EE333F6C759DDC8E26170119CEA772
- src/components/app/VaccineAlerts.tsx — SHA-256 586E8321C6E3F9CB1898DBDF5FCA3B2798D3BCEA31571B30B35E512F030232C3
- src/components/brand/BrandLogo.tsx — SHA-256 1083E2030A3594342D5A2F3C5F8F998147D2A13E099DB4C64677895A7CC88659
- src/components/site/AppointmentForm.tsx — SHA-256 3864280E11E946221D895714DB5B263B3CE709ABA4EAD158F4B57088D13C0D45
- src/components/site/ContractCards.tsx — SHA-256 B2D20A56D6FE1CBA49454E4BB50DAC7A5E0EAF8D3CAEA4B389B594C7BC7B27B7
- src/components/site/SiteLayout.tsx — SHA-256 EC035FA46785D090BB5C687E01DF96C42AD9827D4CC75D88787E011A920CE815
- src/components/tour/tour-preferences.ts — SHA-256 2BB9D19F2311C8D32A0B1917900C923EF19AD1F73EEE2C035CD984ECC3DB4B5D
- src/components/tour/tour-steps.ts — SHA-256 BBF7FBC82F395E5340A48B396081C5306FB629AFD9CE499887224E050E7E4B23
- src/components/tour/TourButton.tsx — SHA-256 051A5EDD40E5CCD64A47763AA279D6B330CEBA1ECA680220FA72B36631D3E85C
- src/components/tour/TourMenu.tsx — SHA-256 5255D6C82D16042317CFB983DFCD2EBFF300041069B8C069780BAB219B19D625
- src/components/tour/TourOverlay.tsx — SHA-256 0CE67AF1A5EBDA67D31893259A1E8EF0ADE611B04409F52A63147E971A4427F4
- src/components/tour/TourProvider.tsx — SHA-256 D4CCEFE6E88547BF17982310B9FC2E6356320C628BE0829D99BFE7E11940EA95
- src/components/ui/accordion.tsx — SHA-256 0903EFCD7B746EEF0A10C954A541B0DFA7AA1172F3C380A1A88F4E19A317FDA3
- src/components/ui/alert-dialog.tsx — SHA-256 A2E68121D05A5180C5955A4033234428E5D723A5404604EE77D262B7DBA4F1C7
- src/components/ui/alert.tsx — SHA-256 E7F4C2E6F78C59270905B4152B7D3EF4D5C6B9E3B2D370DAA7B301AA7CBD27B3
- src/components/ui/aspect-ratio.tsx — SHA-256 D72C73D629E37995A0A71647D851D68D6FDCD7EC120797F36AB83A8EE89F2CAB
- src/components/ui/avatar.tsx — SHA-256 0326C9041C5A0B1BA31FF29822C51950B6AEAC485CD0985E7DF714741A54E7F4
- src/components/ui/badge.tsx — SHA-256 4D6A5DD2541219AB7AF8B8AB55349795CAA9382D5903808E515E3D12EBA12441
- src/components/ui/breadcrumb.tsx — SHA-256 D5224E87344B3AC0F8B002E5DDA6A71FF8FEE296DB8A5FBE6B034D06BD5C2AE1
- src/components/ui/button.tsx — SHA-256 6B32245D09F3E0B5DDB82A74B0089665D19261081D24740EF565C91E4A496233
- src/components/ui/calendar.tsx — SHA-256 E883F2245873FDF360764F77FC8F391426BEF5776C6397537012C46970EBD6EE
- src/components/ui/card.tsx — SHA-256 8FA4928CFDDAA6F190C76BD5ABB411C27505E76A51F6BA26927204AA3188356A
- src/components/ui/carousel.tsx — SHA-256 568E00E8EDBFAB8AF67EE902CA9EF5CEB6D5ED6F3045E7F9B3C15B4F7EF9E974
- src/components/ui/chart.tsx — SHA-256 81B1F692F9334BA3030213FF37EEAF2DD762B644E5D96E51ADA7072109F07430
- src/components/ui/checkbox.tsx — SHA-256 C44D02535D5C9C92807576804407DD63D01E7189DBDE526E925B53885E645FD4
- src/components/ui/collapsible.tsx — SHA-256 5F0A45D8F6CA72D37ED10BF0A85306158B67D7CBC386319186CE013EAD9BC0A6
- src/components/ui/command.tsx — SHA-256 BA8C0F8B23044CE9A5066E66D7AB7BE3A3C79BFC4A0AB7DFAE6FFAFE439145A3
- src/components/ui/context-menu.tsx — SHA-256 B299F50A0A7840B136DB5670F2B2E7EEC6FC62B3C06BC2AD0015800959CC381B
- src/components/ui/dialog.tsx — SHA-256 718380CE8BF60FBD95466D032FAE76B8454778F696BAC3BE30BAECCC1903C6E8
- src/components/ui/drawer.tsx — SHA-256 8B606B7BF1AF078A803C75B1E1A4FDCBB30EFE1EF3F65CEA260DEF409671CA4C
- src/components/ui/dropdown-menu.tsx — SHA-256 A6B87C89F5A806225B7F3A81F13A6577289C67E5787C2A56B5A22BD1EDEA02CE
- src/components/ui/form.tsx — SHA-256 1ED53D4AB564A64708938643DE590F2BEF3718B0B2A309C1019C57E9C1FDE23F
- src/components/ui/hover-card.tsx — SHA-256 69DC172ECE56AC77BF3A044A1CD60ED601B0041945D16B5DA4C6CC4F42116988
- src/components/ui/input-otp.tsx — SHA-256 45B7C4FD518616F76DD611B9DA13BC60BECE1352E050878BF943E1CC6A4ED678
- src/components/ui/input.tsx — SHA-256 B9247441D02096CFF2ECC5CD71A9C93EFAB09F14D28D9D3FDB1771188F88DDD9
- src/components/ui/label.tsx — SHA-256 9F72E2ECF16206593AA9E3C4FBC14CD8E81AA8488D57D92D4A950B30935A9FA9
- src/components/ui/menubar.tsx — SHA-256 5BD157C3A446EA1E451867E63724B2E87AD6BBA6251C8B5F1B267D1DF7BD4E0E
- src/components/ui/navigation-menu.tsx — SHA-256 755AECC77B7911AB61159C9FBB9B25254009EB4C32C95B1430B6B5B7D37ED8F0
- src/components/ui/pagination.tsx — SHA-256 CBE8559C578EE2D34C7DAEF5EE75DC3AFEB795851E294B111DEC375BA44A9A2D
- src/components/ui/popover.tsx — SHA-256 861C18577EA5988C6F5CA00D1C677200319FD427CF8B424E59A5CCA6FF24F830
- src/components/ui/progress.tsx — SHA-256 418F612946A520D1380B7A0D058185BB6A6D09846846DD6D6904A0016152DD4A
- src/components/ui/radio-group.tsx — SHA-256 8C55AA0496B00A27FC4F609CA8B43A7E82C6802F6BF613998438B7632899FA96
- src/components/ui/resizable.tsx — SHA-256 F0399FEC7BC334F06433B41B6EBF34255942CE4916B99173898893FA7FCC8281
- src/components/ui/scroll-area.tsx — SHA-256 B607F562455152A079D70A22538C95072B0267E0D59A1A1CF16A905A2E373A6F
- src/components/ui/select.tsx — SHA-256 7B5697EA6D6C091502A0806A32033A3CC1838C2B88D32DE6E500461C9E24E9A7
- src/components/ui/separator.tsx — SHA-256 BF5838B692E5F74FDE7083280B99492DD402BCE6966E912E79F5E23F14BC98EB
- src/components/ui/sheet.tsx — SHA-256 44A50CFCDB1A86027E6152A6361DBF1D881A8E0B198D5A4436D8E1ABF98EF5FB
- src/components/ui/sidebar.tsx — SHA-256 9F44F4523271F965ADEC608AE1C3B8A2F350F2F45BA1401A2C7EE33BC5EDA238
- src/components/ui/skeleton.tsx — SHA-256 F4C42257D73925B0B856A3500E2CBDD918FE6744FCD6BE87EF28BB88E7EB7366
- src/components/ui/slider.tsx — SHA-256 D307CF3FF05B54BE4A04389EF4379F9E8B4DC49720197937991CE843A8D4B5EC
- src/components/ui/sonner.tsx — SHA-256 A0BBA810352B413AD62F9B01E192B3F5AABFF70BDE876A79999FE5B4D35CEE96
- src/components/ui/switch.tsx — SHA-256 C3C298DF4FFB56695E4A8F0FF3E37EEE08437DEC542A677153EC16BED0820107
- src/components/ui/table.tsx — SHA-256 F5774B8AD298CE7FCA72C97BDABE349B00979BDE6B26F06FB7DA82D7DB43AEFF
- src/components/ui/tabs.tsx — SHA-256 CAB928D63878B849E6A4209BA6336CB5E00770B7A148DA5EC2ECEDEB2CD60460
- src/components/ui/textarea.tsx — SHA-256 49D9E59486016369FD60E1EEF8751C0E207D1AE271358DDDEB62392A77BB30D4
- src/components/ui/toggle-group.tsx — SHA-256 D59CD3937C967A3E221FDFCFE4EA5CD57EB97CBE37E1AC98126664C9C7DB49C1
- src/components/ui/toggle.tsx — SHA-256 62E6E21993F1AB633B9F830CBBF0C181F3D161BAE3A7792DBF2D842D42A2F09C
- src/components/ui/tooltip.tsx — SHA-256 9682690FC3755D0F4B8684F2D7B1F77945876D41A45B723D0761B26804AD5010
- src/hooks/use-mobile.tsx — SHA-256 21EFF740F9E5C965C7F0782925A7E8F67DDFCDF0F58B6613550F99C3E1C454E9
- src/hooks/useAuth.ts — SHA-256 FC9660D48F6DFC58D8B681EE7E8F4F4643F221BF1DA781CE28DDEC30178730B6
- src/hooks/useSectionSeen.ts — SHA-256 BE1E248FFAEB90BF798006FF532E722946A2BC6E97B48F2E06A3F50E70C0DEE4
- src/integrations/neon/account.ts — SHA-256 070ADF7212C9DA8FD2E6EB8816FDFD2DBB9D7C2B0636E812E5D026C4BC7065ED
- src/integrations/neon/config.ts — SHA-256 EA57C96F661CA9E3BE0B71A63F381339081D1E3227342DF9AD10A4360B712E46
- src/integrations/neon/server.ts — SHA-256 910077900DD6158E844E47812C9D1DB7B6FB24DC73D40174E667458B56F57648
- src/integrations/supabase/auth-attacher.ts — SHA-256 24D0DBDF8DC0FD49B391A948BD04E1DB43B97A1D851ACC391DD3D1B13B9797FD
- src/integrations/supabase/auth-middleware.ts — SHA-256 97BDC4EDF2502845578B4071B33F492ABC2D525D4AFB26E53F0623EFEDDEE425
- src/integrations/supabase/client.ts — SHA-256 4F101EB438487F3433217710630383987AC8607C766D315CCD8DF82BC10E8EED
- src/integrations/supabase/types.ts — SHA-256 00F7020A97A22B8D87EBDEA763500BA40CA6E8FA966C70AA0DF52F31AA4FE1BB
- src/lib/admin.functions.ts — SHA-256 E7EF17BA0B33B40CFBAA1B6150AE5B770A1F372DF12FC2A4923A5CB663FE6FB7
- src/lib/agenda-view.ts — SHA-256 57B98F36EA70F4C271F4AB44392184149455CA091651B5DC283329BD8E8791D7
- src/lib/audit.ts — SHA-256 0F069E8444A58C26C31455D9B6352DC5807CC6A5B12AB1C63C2870F624E9F6AE
- src/lib/auth-query.ts — SHA-256 E2EB5A1B6A3486D17385F3DF035928678FD26BFA3FD2F0F5BEDD04EDF276EA2B
- src/lib/auth-session.test.ts — SHA-256 14CC7A26F21400D7CDC314C35F4470F11873BB1E74256C9EBB66A6379690C142
- src/lib/auth-session.ts — SHA-256 F1F21FB0F9E7B2B2D66DE2EBE7CDA3D026A8EE2E6B683F1E9D44BC7E3FC791C1
- src/lib/availability.ts — SHA-256 1B458EDF5DE2E4809A36C9C02900062E097D49D2C4F164EEBDC43CB7B9D67BC9
- src/lib/clinic.ts — SHA-256 36A5840598F8A65A988D969DE4F4FB160E038EB3EE852478B6E817C7C1A194BF
- src/lib/employees.ts — SHA-256 45DFFD431FF2CC31769ABE7E67FAE41835294865BE0F55B332A22F12E353ACF8
- src/lib/error-capture.ts — SHA-256 D6FA7756CBC4C399F4E891B174C2DCE8160E2354972C2AE68413DFD1DB843088
- src/lib/error-page.ts — SHA-256 0FE03AFD90C39297BD7B8425B531CDC0327D69ABD13710E4ABC678EA6A88EAF5
- src/lib/format.ts — SHA-256 9B9F3959D9DC89B1F204A8902B21C0995AF0F6BB4EF2B67DC6806BB79D580693
- src/lib/i18n.tsx — SHA-256 CF5ABE2289C5D3E1AAE2BD495F714217F4B5D11C6A8002025C9E929F0979BE9A
- src/lib/lovable-error-reporting.ts — SHA-256 0D6A91DAB0A099507A379B28EAA7D2825E76BCC0CE5A8444E07E3E28427E9B57
- src/lib/pending-link.ts — SHA-256 EAF91FC7F4FDC776C77AAD5490F143295DFA9B054FC25323B31FF01E066DD19A
- src/lib/public.functions.ts — SHA-256 82093176BB0E959A8246B92B3AFA187FE5F6D056E1EC06158B9CD15500DCE8F6
- src/lib/reports.ts — SHA-256 C54B28923C2655FDA1365F8BE198B2B8466687FC906E0535F0F09D5E18B68157
- src/lib/status.ts — SHA-256 B199DD291CA4BD6A5D99EADD826B983256E402ECD32506C6A3589E33523919F1
- src/lib/utils.ts — SHA-256 D1F1E0D62CB8D8D1E04C26E14DE842D8A151F75812D81B046C65B5D1FE8E4B27
- src/lib/vaccines.ts — SHA-256 015CD54D499466038AA8A45329CC00DD960B43F6D2F05111DD432FFD404AFB8F
- src/lib/validation.test.ts — SHA-256 E10D8521B3067CA3EED9F0765B03F4DEDD6E78097507C97C326A9D2989DC9026
- src/lib/validation.ts — SHA-256 586A97FFDA8671496A4CFF2FD7DD4C3F1408272E7802141BE1BF82B1EA40728E
- src/router.tsx — SHA-256 6607669C3B9938586CE7471CD57A8377E56965F4F7A3240482C327FE6ED3D30E
- src/routes/__root.tsx — SHA-256 4D485BBF3364A0E6138B46C2B7B52CA9DA481C67E818C81E18D6117C41CB58D4
- src/routes/_authenticated/achats.tsx — SHA-256 CEF194DF41A92403ABC89666BF65D2522CB58394F6676AF1BABF1682A4F67707
- src/routes/_authenticated/agenda.tsx — SHA-256 F077E7077BEA7D3041466B6140766227981DB33B49048EE29EF4190AC6CE2C5E
- src/routes/_authenticated/animaux/$id.tsx — SHA-256 DD8E2484CB3EC46B685FE4B434FA769159482AA241D5EC4E00455A4907A7F93B
- src/routes/_authenticated/animaux/index.tsx — SHA-256 973391872B1251031BCFF48A5FDEE9B66AA154A3F681D5D667AF5BCABF06F81F
- src/routes/_authenticated/caisse.tsx — SHA-256 62A07F7FBF71C58B40F5A006614C99FD8CCFFBF91598D65313B80BD2C98CC2AE
- src/routes/_authenticated/clients/$id.tsx — SHA-256 F4E5FED10C255F38FC11CF42562B626E6A97640C511B5BB4AA54E768C85807D0
- src/routes/_authenticated/clients/index.tsx — SHA-256 39193D59331CC8CDB3CF16C902077A93796C99BFE5E0DDFEF64E3F69381F69C5
- src/routes/_authenticated/compte.tsx — SHA-256 CB40307DD2E9C92E0DFDEF4AB5E3C2D69FB3A53E97E07A87B12D5D4368BE9EE0
- src/routes/_authenticated/contrats.tsx — SHA-256 27852D5BE821C1B8259237573ADDF2376CEF4440A8CD16A78DD5185FDFE433B2
- src/routes/_authenticated/disponibilites.tsx — SHA-256 C0A1D8604010764C6144828531C7159F8279AB3E505B409221DD39222977F246
- src/routes/_authenticated/employes/$id.tsx — SHA-256 201AD4A869E943148C17FB075D0CA89642292E3F067611BD6B842A509C4E428B
- src/routes/_authenticated/employes/index.tsx — SHA-256 6D55033F43CAE766FAF5CA2146DEA0AB78B65FD1D280FAF3AE598F20828448F8
- src/routes/_authenticated/equipe.tsx — SHA-256 1BFEBCD777FA5411E036ED7ADB88B3D737206A4C1FB27B4087075AB7CBF1318F
- src/routes/_authenticated/factures/$id.tsx — SHA-256 A0D7B2EEEF5ADBD8FEDDE7CDF49B3C8E5CE3807C8EE4B9BD659EF2CA93AF2A52
- src/routes/_authenticated/factures/index.tsx — SHA-256 CD37E786BE871DC69FD20299F98461294ECFB17A542AC06D2158DE372AECA619
- src/routes/_authenticated/journal.tsx — SHA-256 66EF1FA309C762A40DAE02A5369B93C7B8A9745A34C149955AE92CDFB22BE8F4
- src/routes/_authenticated/parametres.tsx — SHA-256 446B2ECCB4E469D41A8518768B38F183AC7F05F9C873307851FFDCC77420F070
- src/routes/_authenticated/portail.tsx — SHA-256 A633D601DE8FA2822B06B455FBF9999E40062318DE78CF69CBC2CA72451FB0EE
- src/routes/_authenticated/rapports.tsx — SHA-256 5893BEB1969C4AD7225436252A5E02A75BF8211C939EA343A068EB7FCC06ED35
- src/routes/_authenticated/route.tsx — SHA-256 487598EB1FDF91EB027756E346E43CC168F3BBDC05C96566F01447CB475108CA
- src/routes/_authenticated/stock.tsx — SHA-256 444002D95B3A36526CC91BE2193862FCB7A0758C3EB4067FC5267D38399FCBE0
- src/routes/_authenticated/tableau-de-bord.tsx — SHA-256 F19D52F76EB60C9B7855B08CD7C796DBAD8237E0BDE9160292FF8D14F64A89DE
- src/routes/_authenticated/vaccins.tsx — SHA-256 DD4ABEEC25B8D1BF3866B26B1D45D9BFDB00AA3B9C34BC78BC9D3F5324BA03EF
- src/routes/a-propos.tsx — SHA-256 9F151AFBB5EACD29AEDAB086378B9E72E56F16C2E9B41313ED8EE717C8B5D2BA
- src/routes/api/contracts.ts — SHA-256 72EBB6B772D1CBBC2504515A263C68D3E338D8C1F966EB33AC1169A8935930DD
- src/routes/auth.tsx — SHA-256 A158025F2CB0D37C50ED3491F92B9A7F02F8CAADF23E7DFC6DF61875CB0BF580
- src/routes/contact.tsx — SHA-256 06F2D5D06BE76DB52DA24C8857375E626C857B86E8C29709D9AC8C1033E0EC1E
- src/routes/contrats-suivi.tsx — SHA-256 473067DE3DE2F8DD41F0C8ADD89A1E94EF2E7FBCD29538ADD885FD636D0EFF63
- src/routes/index.tsx — SHA-256 64B665832E18C1CDFD2C9A515F01AAC5B6052F612EE7F447A138EF95BB83063C
- src/routes/mentions-legales.tsx — SHA-256 37783B3911D13C11990DC6CF413522B7BDD4BF4F2AA6E722D5346AA1A4AE67F0
- src/routes/README.md — SHA-256 5C8187DBE79DAC7A3C494F2600585508F5D15E75F04F21EA364D0DE14DE10575
- src/routes/reinitialiser-mot-de-passe.tsx — SHA-256 F3003D90BEEA082B4598D5C7B1E5843FE786BB0568A79D36A5B45E49E76DC3A9
- src/routes/rendez-vous.tsx — SHA-256 C00CC7063822E53E3F6795899B2FA1666625F1F8022F94C4D748DA001A7089C0
- src/routes/services.tsx — SHA-256 A1F64A730A2E9FBC8C6F2F27A5D45AB8C55E3BD20AB81106624C18A8AFF63C49
- src/routes/verifier-email.tsx — SHA-256 FED672AFBF922BE6DC7D30F0094E9805AEC8E25CD4E83D60640D25D713CEEE62
- src/routeTree.gen.ts — SHA-256 2DD8DB0C20E72E18783F652CDBC451CF7D995081D6F32715A638FBA8C3198A18
- src/server.ts — SHA-256 0DBB0E446876BAE1DFFEAF126DF1F7928C41D47277DFE28F56D3ECB61BA735FA
- src/start.ts — SHA-256 F3F07F1F6AFE27708DD41BB992E3C7C470892D44A75C32EEBE57ABB6327FF28F
- src/styles.css — SHA-256 0BE25FFB683CC34FEADE6F91DC900591BD7B0050187DD6917918F9618700446C
- src/theme.css — SHA-256 66704D39742B9BFCB71BAF1E9FDEAA6729D5844939A880E6ABCF4CD2D9FF870B
- supabase/migrations/20260808224056_76a2f5c2-ad65-4c5c-951a-7c29420e0fed.sql — SHA-256 5176B8E14ADB05C2B525F04E01997616482B2A5DAEDF068AF6B9D862D00E0D9F
- supabase/migrations/20260808224212_dce6a2ee-06c8-466d-bcc5-da9b8a8844d6.sql — SHA-256 966611A51F3AF138EEB8C8CCCEFA19BB6383DE8B817E73C2E1D80A384824B554
- supabase/migrations/20260808231715_03a1d9d7-3e25-4f9c-b511-dd324620dd56.sql — SHA-256 3CAA7AC046B4548FD921E658AD699F4CA3C7BBD3DC5CC5AC2A94EE679FEF7EAC
- supabase/migrations/20260808231900_ea08e856-e43d-46ec-a05b-371c31027041.sql — SHA-256 170A70DD95AA7BFA3E4009BF772E3C038AC5D6317B90E40357A3175574069747
- supabase/migrations/20260808232026_4c724a8d-11e2-4995-836b-fe680ca9189e.sql — SHA-256 A8AF0AEEADDDC9587B0F1A59B97EA8121F32153400825ED41ADBB5ED2209F3C3
- supabase/migrations/20260809022056_d5a90d33-af4a-4de2-8b11-56d3fcdcbf52.sql — SHA-256 9B606144A8C541DF01A197368D42A2E3CD04ABB9233ECD3F8D99DDBBE92CF9AD
- supabase/migrations/20260809022125_cb5e3b90-230a-4144-a196-4aa053f0adf0.sql — SHA-256 8B831564DE9C7A45D9938A4325BE63D076690BE2A24A2D37ED9C29B768B9C808
- supabase/migrations/20260809032254_e35b6324-d9a0-4b09-b437-85c5c9267ee2.sql — SHA-256 6477C4B9BE6C70EEA691BD0BC1170F9A7B4DC073A8B449CF26361D426CDE87E0
- supabase/migrations/20260809081513_3e476d4e-7181-4996-a04b-713e3bec4dcf.sql — SHA-256 EBD9503FE40FB9A1FDCDC47A19F5B41AB13792AE9839F24DFFA59CEE5B21FC4F
- supabase/migrations/20260809083938_28223a00-ad7c-43bd-bbf7-449d12d67479.sql — SHA-256 4C9637A686690B37036F6C36D38606DC9795185AE0DA1AB0EBA04A604517A44A
- supabase/migrations/20260809092939_2e260e6b-7d4b-4892-b515-bf94c9fe154c.sql — SHA-256 5925E190E9EF03307B89620AE547D019CB3A027CD904DAF7E0F1D5EC5C2841DA
- supabase/migrations/20260809101517_2a0c5bf7-0fb0-425c-944f-834cda9718fe.sql — SHA-256 557E0D2B0622E7501105055FB8AF4062B1FB007D13D0F2B29ED1474193F76304
- supabase/migrations/20260809101609_2110f32f-9dce-4467-ade5-af74b9ae341f.sql — SHA-256 AE89731DC70D047520C01E068D6A6E5518001FFF83715F49806C6EBD90CF2CE2
- supabase/migrations/20260809102030_905e9262-fca2-4257-87e7-084b3b31eca0.sql — SHA-256 5660AC6C5343CE6206CEA7D2DF3DE701E0672BE27505BCD427450AE2085F43DC
- supabase/migrations/20260809102114_ab3cd94d-3b1b-4372-b4f3-eac019503c95.sql — SHA-256 1E1545595F28B46BA6A4445A69636727B9F96FDF7BE24724A57FAD17EC9A94B5
- supabase/migrations/20260809102735_d5747088-b4f2-41f6-841e-d3a6f1682948.sql — SHA-256 868A0AD863D06C15207B297A33FAFBBAB0AEBF660DF927EAFC1942B1923D15D3
- supabase/migrations/20260809115840_93a3683e-2166-4c3d-902e-70e4ea17adb5.sql — SHA-256 A57130BBB70FEB7B2DC2E36C65A12F6E800990CF5AB30B1E646A32C12A1B8889
- supabase/migrations/20260812103251_ea92de64-897c-41d7-81cb-1bccdc515c51.sql — SHA-256 0EC1BC4109D97721516D9862E9B07E9B34DDE092E5F3694EA269371312CEFCD3
- supabase/migrations/20260826232043_f3b2ff1c-254b-45bc-9191-7f7342789066.sql — SHA-256 D5DACFC06156FD89B0FE7635B74D47CEA2DF35865D471FA7A9CCF5A24E4ECEDA
- supabase/migrations/20260826235005_dbade677-45e7-488d-b0ef-c322c662d57f.sql — SHA-256 5688E97D12AF365375B8E6939A8F8B9DC15453E8ADECFD85FF323BA71F1457A8
- supabase/migrations/20260827000435_39fd08ce-305b-4de0-8656-80e5c4e6ae41.sql — SHA-256 056446FCB07AB3CD58557C71ED1646FAAD409E84416259DE0CD1DB9237AAB9BA
- supabase/migrations/20260827000834_00e25b4c-156e-4bb1-bb16-7de36b4e62f4.sql — SHA-256 E6E3C1ED282706C0F3ADAE18019BE48057B3A0AC88A124ED61B7E34121B0DE3E
- supabase/migrations/20260827002319_38f605ae-4112-4de4-9c7f-5d0a1d9615d5.sql — SHA-256 93EA1E5B25F890C6AC918F56ACE9B715521EA38DFD25055DEF5CFDD059FE01B8
- supabase/migrations/20260827005300_bc944024-a531-4a56-af78-3790244ef2d3.sql — SHA-256 3BA98BF432D9253FA8CC17A52D5B34B5703685AD348C49CD1DA3AB698FC3F86D
- supabase/migrations/20260827013016_1de48770-cce1-4271-b292-cfb9bb909cea.sql — SHA-256 D43FE26CC64BCCE3CDFB7F815D3181AE12AF00E42B7D4D662974989195D1CEFE
- supabase/migrations/20260827013049_3a3badd1-79ab-4705-b593-101e249e9719.sql — SHA-256 D93B85E72BFBAB70C6B4C1A687A41FC565D7695C43502AC4CC8A1738988BE934
- supabase/migrations/20260827014847_6ec13670-44e0-42d3-aecf-004331302b5e.sql — SHA-256 F1CF6906D9D37CC2D458E902A323C4B406DAFA53E210C3DCA375B0A140F629BC
- supabase/migrations/20260906231515_21806a85-69c3-47eb-ab5c-1cc2d1997077.sql — SHA-256 17200F7D0B39C13378094E3CF3AD9A2F87430E4D43C23B70FEDB88E8851C7040
- supabase/migrations/20261203120000_settings_write_grants.sql — SHA-256 65B169AD4E6F2DE7C3632B0C4189004C56412D3619A0A4324F9F71126828FA80
- supabase/migrations/20261203121000_client_link_allowed.sql — SHA-256 AA2FC5B62C4E0647AD1AB34379D6E1BF4AEE719D5B9D4CB3767E6057E81E12C7
