export type TourStep = {
    target?: string;
    title: string;
    body: string;
};

export type TourSection = {
    id: string;
    to: string;
    label: string;
    description: string;
    steps: TourStep[];
};

type T = (fr: string, en: string) => string;

const navTarget = (to: string) => `[data-tour="nav:${to}"]`;

export function buildTourSections(t: T, opts: { isStaff: boolean; isAdmin: boolean }): TourSection[] {
    const common = (to: string, label: string): TourStep[] => [
        {
            target: navTarget(to),
            title: label,
            body: t(
                'Cette entrée du menu ouvre la section. Une pastille rouge signale les nouveautés.',
                'This menu entry opens the section. A red badge signals new items.',
            ),
        },
        {
            target: '[data-tour="page-header"]',
            title: t('En-tête de la page', 'Page header'),
            body: t(
                "Le titre rappelle où vous êtes ; les boutons d'action principaux sont à droite.",
                'The title shows where you are; the main action buttons sit on the right.',
            ),
        },
    ];

    if (!opts.isStaff) {
        return [
            {
                id: 'portail',
                to: '/portail',
                label: t('Mon espace', 'My space'),
                description: t('Vos animaux, rendez-vous et factures', 'Your animals, appointments and invoices'),
                steps: [
                    ...common('/portail', t('Mon espace', 'My space')),
                    {
                        target: 'main .grid > div:nth-child(1)',
                        title: t('Mes animaux', 'My animals'),
                        body: t(
                            'Retrouvez ici les animaux rattachés à votre fiche client.',
                            'Here are the animals linked to your client record.',
                        ),
                    },
                    {
                        target: 'main .grid > div:nth-child(2)',
                        title: t('Mes rendez-vous', 'My appointments'),
                        body: t(
                            'Historique et prochains rendez-vous, avec leur statut.',
                            'Past and upcoming appointments, with their status.',
                        ),
                    },
                    {
                        target: 'main .grid > div:last-child',
                        title: t('Mes factures', 'My invoices'),
                        body: t(
                            'Cliquez sur un numéro pour ouvrir et imprimer la facture.',
                            'Click a number to open and print the invoice.',
                        ),
                    },
                ],
            },
        ];
    }

    const sections: TourSection[] = [
        {
            id: 'tableau-de-bord',
            to: '/tableau-de-bord',
            label: t('Tableau de bord', 'Dashboard'),
            description: t('Indicateurs du jour et tendances', "Today's indicators and trends"),
            steps: [
                {
                    title: t('Bienvenue dans la visite guidée', 'Welcome to the guided tour'),
                    body: t(
                        'Nous allons parcourir les sections principales. Utilisez Suivant, Précédent ou Quitter à tout moment.',
                        'We will walk through the main sections. Use Next, Back or Exit at any time.',
                    ),
                },
                {
                    target: '[data-tour="dash-kpis"]',
                    title: t('Indicateurs clés', 'Key indicators'),
                    body: t(
                        'Chaque carte est cliquable et ouvre la page concernée : urgences, vaccins, impayés, stocks, contrats.',
                        'Each card is clickable and opens the related page: emergencies, vaccines, unpaid invoices, stock, contracts.',
                    ),
                },
                {
                    target: '[data-tour="dash-vaccines"]',
                    title: t('Alertes vaccins', 'Vaccine alerts'),
                    body: t(
                        'Les rappels en retard ou proches sont remontés ici en priorité.',
                        'Overdue or upcoming reminders are surfaced here first.',
                    ),
                },
                {
                    target: '[data-tour="dash-charts"]',
                    title: t('Graphiques', 'Charts'),
                    body: t(
                        'Rendez-vous par jour, statuts, chiffre encaissé et mouvements de caisse sur 12 mois.',
                        'Appointments per day, statuses, revenue collected and cash movements over 12 months.',
                    ),
                },
                {
                    target: '[data-tour="dash-today"]',
                    title: t('Rendez-vous du jour', "Today's appointments"),
                    body: t(
                        'La liste opérationnelle de la journée, avec les urgences signalées.',
                        "The day's working list, with emergencies flagged.",
                    ),
                },
                {
                    target: '[data-tour="tour-button"]',
                    title: t('Relancer la visite', 'Restart the tour'),
                    body: t(
                        'Ce bouton reste disponible sur toutes les pages pour relancer les explications.',
                        'This button stays available on every page to replay the explanations.',
                    ),
                },
            ],
        },
        {
            id: 'agenda',
            to: '/agenda',
            label: t('Agenda', 'Schedule'),
            description: t('Rendez-vous, vues et statuts', 'Appointments, views and statuses'),
            steps: [
                ...common('/agenda', t('Agenda', 'Schedule')),
                {
                    target: '[data-tour="page-actions"]',
                    title: t('Nouveau rendez-vous', 'New appointment'),
                    body: t(
                        'Créez un rendez-vous : vous pouvez y créer une nouvelle fiche client si besoin.',
                        'Create an appointment: you can create a new client record on the fly.',
                    ),
                },
                {
                    target: 'main [role="tablist"]',
                    title: t('Vues Liste / Jour / Semaine / Mois', 'List / Day / Week / Month views'),
                    body: t(
                        'Changez de vue selon votre besoin ; la date et les filtres suivent.',
                        'Switch views as needed; the date and filters follow.',
                    ),
                },
                {
                    target: 'main table, main ul',
                    title: t('Créneaux et statuts', 'Slots and statuses'),
                    body: t(
                        'Confirmez, terminez ou annulez un rendez-vous directement depuis la liste.',
                        'Confirm, complete or cancel an appointment straight from the list.',
                    ),
                },
            ],
        },
        {
            id: 'disponibilites',
            to: '/disponibilites',
            label: t('Disponibilités', 'Availability'),
            description: t('Horaires du cabinet et exceptions', 'Clinic hours and exceptions'),
            steps: [
                ...common('/disponibilites', t('Disponibilités', 'Availability')),
                {
                    target: 'main .grid > div:nth-child(1), main > div > div:nth-child(1)',
                    title: t('Horaires hebdomadaires', 'Weekly hours'),
                    body: t(
                        'Définissez les créneaux récurrents par jour ; vous pouvez copier un jour sur les autres.',
                        'Set recurring slots per weekday; you can copy one day onto the others.',
                    ),
                },
                {
                    target: 'main .grid > div:last-child',
                    title: t('Exceptions', 'Exceptions'),
                    body: t(
                        'Fermetures ponctuelles ou horaires spéciaux pour une date précise.',
                        'One-off closures or special hours for a given date.',
                    ),
                },
            ],
        },
        {
            id: 'clients',
            to: '/clients',
            label: t('Clients', 'Clients'),
            description: t('Fiches propriétaires et comptes', 'Owner records and accounts'),
            steps: [
                ...common('/clients', t('Clients', 'Clients')),
                {
                    target: 'main input',
                    title: t('Recherche', 'Search'),
                    body: t(
                        'Recherchez un client par nom, téléphone ou quartier.',
                        'Find a client by name, phone or district.',
                    ),
                },
                {
                    target: 'main table',
                    title: t('Liste cliquable', 'Clickable list'),
                    body: t(
                        "Ouvrez une fiche pour corriger les informations, relier un compte ou consulter l'historique.",
                        'Open a record to correct details, link an account or review history.',
                    ),
                },
            ],
        },
        {
            id: 'animaux',
            to: '/animaux',
            label: t('Animaux', 'Animals'),
            description: t('Dossiers médicaux', 'Medical records'),
            steps: [
                ...common('/animaux', t('Animaux', 'Animals')),
                {
                    target: 'main table',
                    title: t("Dossier de l'animal", 'Animal record'),
                    body: t(
                        'Chaque fiche regroupe consultations (poids, température), vaccins et factures liées.',
                        'Each record gathers consultations (weight, temperature), vaccines and related invoices.',
                    ),
                },
            ],
        },
        {
            id: 'vaccins',
            to: '/vaccins',
            label: t('Rappels de vaccins', 'Vaccine reminders'),
            description: t('Rappels à honorer', 'Reminders to honour'),
            steps: [
                ...common('/vaccins', t('Rappels de vaccins', 'Vaccine reminders')),
                {
                    target: 'main .flex.flex-wrap',
                    title: t('Filtres de rappel', 'Reminder filters'),
                    body: t(
                        'Retards, 7 jours (par défaut), 30 jours : cliquez pour filtrer.',
                        'Overdue, 7 days (default), 30 days: click to filter.',
                    ),
                },
                {
                    target: 'main input',
                    title: t('Recherche globale', 'Global search'),
                    body: t('Animal, propriétaire, téléphone ou vaccin.', 'Animal, owner, phone or vaccine.'),
                },
                {
                    target: 'main table, main ul',
                    title: t('Actions Vacciné / Prendre RDV', 'Vaccinated / Book actions'),
                    body: t(
                        "« Vacciné » enregistre l'injection et le prochain rappel ; « Prendre RDV » ouvre l'agenda pré-rempli.",
                        '"Vaccinated" records the shot and next reminder; "Book" opens a pre-filled appointment.',
                    ),
                },
            ],
        },
        {
            id: 'contrats',
            to: '/contrats',
            label: t('Contrats', 'Contracts'),
            description: t('Demandes de suivi', 'Follow-up requests'),
            steps: [
                ...common('/contrats', t('Contrats', 'Contracts')),
                {
                    target: 'main table, main ul',
                    title: t('Traitement des demandes', 'Handling requests'),
                    body: t(
                        'Créez la fiche client depuis la demande ou reliez-la à un client existant.',
                        'Create the client record from a request or link it to an existing client.',
                    ),
                },
            ],
        },
        {
            id: 'factures',
            to: '/factures',
            label: t('Facturation', 'Invoicing'),
            description: t('Proformas, factures et encaissements', 'Proformas, invoices and payments'),
            steps: [
                ...common('/factures', t('Facturation', 'Invoicing')),
                {
                    target: '[data-tour="page-actions"]',
                    title: t('Nouvelle facture', 'New invoice'),
                    body: t(
                        'Créez une proforma ou une facture ; la numérotation est automatique.',
                        'Create a proforma or an invoice; numbering is automatic.',
                    ),
                },
                {
                    target: 'main table, main ul',
                    title: t('Suivi des règlements', 'Payment tracking'),
                    body: t(
                        'Ouvrez une facture pour encaisser en espèces (paiements partiels acceptés) et imprimer en A4.',
                        'Open an invoice to record cash payments (partial payments allowed) and print in A4.',
                    ),
                },
            ],
        },
        {
            id: 'caisse',
            to: '/caisse',
            label: t('Caisse', 'Cash book'),
            description: t('Entrées, sorties et solde', 'In, out and balance'),
            steps: [
                ...common('/caisse', t('Caisse', 'Cash book')),
                {
                    target: '[data-tour="page-actions"]',
                    title: t('Entrée / Sortie', 'Cash in / out'),
                    body: t(
                        "Saisissez une écriture manuelle ; l'administrateur dispose en plus de l'ajustement et de la remise à zéro.",
                        'Add a manual entry; admins also get adjustment and reset tools.',
                    ),
                },
                {
                    target: 'main table',
                    title: t('Journal de caisse', 'Cash journal'),
                    body: t(
                        'Chaque ligne affiche le solde cumulé, avec filtres par période.',
                        'Each line shows the running balance, with period filters.',
                    ),
                },
            ],
        },
        {
            id: 'stock',
            to: '/stock',
            label: t('Stock', 'Stock'),
            description: t('Produits, seuils, péremptions', 'Products, thresholds, expiry'),
            steps: [
                ...common('/stock', t('Stock', 'Stock')),
                {
                    target: 'main button',
                    title: t('Nouveau produit', 'New product'),
                    body: t(
                        "Créez un produit avec seuil d'alerte et date de péremption.",
                        'Create a product with an alert threshold and expiry date.',
                    ),
                },
                {
                    target: 'main table',
                    title: t('Mouvements de stock', 'Stock movements'),
                    body: t(
                        'Entrées et sorties sont tracées ; les seuils bas remontent au tableau de bord.',
                        'Ins and outs are tracked; low thresholds surface on the dashboard.',
                    ),
                },
            ],
        },
        {
            id: 'achats',
            to: '/achats',
            label: t('Achats', 'Purchases'),
            description: t('Bons de commande et fournisseurs', 'Purchase orders and suppliers'),
            steps: [
                ...common('/achats', t('Achats', 'Purchases')),
                {
                    target: 'main [role="tablist"]',
                    title: t('Commandes / Fournisseurs', 'Orders / Suppliers'),
                    body: t(
                        'Basculez entre les bons de commande et le carnet fournisseurs.',
                        'Switch between purchase orders and the supplier list.',
                    ),
                },
                {
                    target: 'main table, main ul',
                    title: t("Réception d'une commande", 'Receiving an order'),
                    body: t(
                        'À la réception, les quantités alimentent automatiquement le stock.',
                        'On receipt, quantities feed the stock automatically.',
                    ),
                },
            ],
        },
        {
            id: 'rapports',
            to: '/rapports',
            label: t('Rapports', 'Reports'),
            description: t('Synthèse par période', 'Period summary'),
            steps: [
                ...common('/rapports', t('Rapports', 'Reports')),
                {
                    target: 'main .mb-4',
                    title: t('Période', 'Period'),
                    body: t(
                        "Choisissez les dates ou un raccourci : aujourd'hui, 7 jours, ce mois, cette année.",
                        'Pick dates or a shortcut: today, 7 days, this month, this year.',
                    ),
                },
                {
                    target: '[data-tour="page-actions"]',
                    title: t('Export CSV et impression', 'CSV export and printing'),
                    body: t(
                        'Exportez les indicateurs ou imprimez la synthèse en PDF.',
                        'Export the indicators or print the summary as PDF.',
                    ),
                },
            ],
        },
        {
            id: 'employes',
            to: '/employes',
            label: t('Employés', 'Employees'),
            description: t('Dossiers RH et contrats', 'HR records and contracts'),
            steps: [
                ...common('/employes', t('Employés', 'Employees')),
                {
                    target: 'main table, main ul',
                    title: t('Contrats et échéances', 'Contracts and deadlines'),
                    body: t(
                        'Les contrats arrivant à échéance sont signalés ; la fiche individuelle est imprimable.',
                        'Contracts nearing their end are flagged; the individual record is printable.',
                    ),
                },
            ],
        },
    ];

    if (opts.isAdmin) {
        sections.push(
            {
                id: 'equipe',
                to: '/equipe',
                label: t('Équipe', 'Team'),
                description: t('Comptes du personnel et rôles', 'Staff accounts and roles'),
                steps: [
                    ...common('/equipe', t('Équipe', 'Team')),
                    {
                        target: '[data-tour="page-actions"]',
                        title: t('Créer un membre', 'Create a member'),
                        body: t(
                            'Ajoutez un compte administrateur ou secrétaire.',
                            'Add an administrator or secretary account.',
                        ),
                    },
                    {
                        target: 'main table, main ul',
                        title: t('Rôles et activation', 'Roles and activation'),
                        body: t(
                            'Changez le rôle, désactivez un compte ou définissez un mot de passe.',
                            'Change the role, deactivate an account or set a password.',
                        ),
                    },
                ],
            },
            {
                id: 'journal',
                to: '/journal',
                label: t('Journal', 'Audit log'),
                description: t('Traçabilité des modifications', 'Change traceability'),
                steps: [
                    ...common('/journal', t('Journal', 'Audit log')),
                    {
                        target: 'main table, main ul',
                        title: t('Lecture des modifications', 'Reading changes'),
                        body: t(
                            'Chaque ligne indique qui a modifié quoi, avec le détail avant / après.',
                            'Each line shows who changed what, with the before / after detail.',
                        ),
                    },
                ],
            },
            {
                id: 'parametres',
                to: '/parametres',
                label: t('Paramètres', 'Settings'),
                description: t('Cabinet, logo et zone dangereuse', 'Clinic, logo and danger zone'),
                steps: [
                    ...common('/parametres', t('Paramètres', 'Settings')),
                    {
                        target: 'main form, main .grid > div:first-child',
                        title: t('Informations du cabinet', 'Clinic information'),
                        body: t(
                            'Coordonnées, logo et mentions reprises sur les documents imprimés.',
                            'Contact details, logo and wording used on printed documents.',
                        ),
                    },
                    {
                        target: 'main .border-destructive, main .grid > div:last-child',
                        title: t('Zone dangereuse', 'Danger zone'),
                        body: t(
                            "Remise à zéro complète des données : action irréversible, réservée à l'administrateur.",
                            'Full data reset: irreversible, admin only.',
                        ),
                    },
                ],
            },
        );
    }

    return sections;
}
