import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../app/auth-context';

interface PageCount {
  total?: number;
  items?: unknown[];
}

interface RolePanel {
  code: string;
  title: string;
  description: string;
  href: string;
  action: string;
  metrics: Array<{ label: string; value: number }>;
}

async function pageTotal(path: string): Promise<number> {
  const response = await api.request<PageCount>(path);
  return typeof response.total === 'number' ? response.total : response.items?.length ?? 0;
}

export function RoleDashboard() {
  const { profile } = useAuth();
  const roles = new Set(profile?.roles.map((role) => role.code) ?? []);
  const [panels, setPanels] = useState<RolePanel[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      const results: RolePanel[] = [];
      const jobs: Array<Promise<void>> = [];

      if (roles.has('AGENT_QUALIFICATION')) {
        jobs.push((async () => {
          const total = await pageTotal('/qualification/queue?page=1&pageSize=1');
          results.push({
            code: 'AGENT_QUALIFICATION',
            title: 'Qualification des signalements',
            description: 'Examine les nouveaux signalements, vérifie les informations et traite les demandes de complément.',
            href: '/qualification',
            action: 'Ouvrir la file de qualification',
            metrics: [{ label: 'Signalements dans la file', value: total }],
          });
        })().catch(() => {
          results.push({ code: 'AGENT_QUALIFICATION', title: 'Qualification des signalements', description: 'Examinez les nouveaux signalements, vérifiez les informations et traitez les demandes de complément.', href: '/qualification', action: 'Ouvrir la file de qualification', metrics: [{ label: 'Indicateur indisponible', value: -1 }] });
        }));
      }

      if (roles.has('RESPONSABLE_TRAITEMENT')) {
        jobs.push((async () => {
          const [cases, qualified] = await Promise.all([
            pageTotal('/cases?page=1&pageSize=1'),
            pageTotal('/cases/qualified-reports?page=1&pageSize=1'),
          ]);
          results.push({
            code: 'RESPONSABLE_TRAITEMENT',
            title: 'Traitement des dossiers',
            description: 'Suit les dossiers ouverts et prépare les dossiers à partir des signalements qualifiés.',
            href: '/dossiers',
            action: 'Ouvrir les dossiers',
            metrics: [
              { label: 'Dossiers enregistrés', value: cases },
              { label: 'Signalements à traiter', value: qualified },
            ],
          });
        })().catch(() => {
          results.push({ code: 'RESPONSABLE_TRAITEMENT', title: 'Traitement des dossiers', description: 'Suivez les dossiers ouverts et préparez les dossiers à partir des signalements qualifiés.', href: '/dossiers', action: 'Ouvrir les dossiers', metrics: [{ label: 'Indicateurs temporairement indisponibles', value: -1 }] });
        }));
      }

      if (roles.has('RESPONSABLE_AFFECTATION')) {
        jobs.push((async () => {
          const [assignments, pending] = await Promise.all([
            pageTotal('/assignments?page=1&pageSize=1'),
            pageTotal('/assignments/pending-contents?page=1&pageSize=1'),
          ]);
          results.push({
            code: 'RESPONSABLE_AFFECTATION',
            title: 'Affectation des équipes',
            description: 'Repère les contenus sans équipe affectée et suit les affectations existantes.',
            href: '/affectations',
            action: 'Gérer les affectations',
            metrics: [
              { label: 'Affectations existantes', value: assignments },
              { label: 'Contenus à affecter', value: pending },
            ],
          });
        })().catch(() => {
          results.push({ code: 'RESPONSABLE_AFFECTATION', title: 'Affectation des équipes', description: 'Repérez les contenus sans équipe affectée et suivez les affectations existantes.', href: '/affectations', action: 'Gérer les affectations', metrics: [{ label: 'Indicateurs temporairement indisponibles', value: -1 }] });
        }));
      }

      if (roles.has('AGENT_TERRAIN')) {
        jobs.push((async () => {
          const teams = await api.request<Array<{ idEquipe: string }>>('/interventions/my-teams');
          results.push({
            code: 'AGENT_TERRAIN',
            title: 'Missions de terrain',
            description: 'Consultez les missions de vos équipes, documentez les interventions et transmettez les preuves.',
            href: '/interventions',
            action: 'Consulter les missions',
            metrics: [{ label: 'Équipes actives', value: Array.isArray(teams) ? teams.length : 0 }],
          });
        })().catch(() => {
          results.push({ code: 'AGENT_TERRAIN', title: 'Missions de terrain', description: 'Consultez les missions de vos équipes, documentez les interventions et transmettez les preuves.', href: '/interventions', action: 'Consulter les missions', metrics: [{ label: 'Équipes actives : données indisponibles', value: -1 }] });
        }));
      }

      if (roles.has('VERIFICATEUR_CLOTURE')) {
        jobs.push((async () => {
          const total = await pageTotal('/verification/pending?page=1&pageSize=1');
          results.push({
            code: 'VERIFICATEUR_CLOTURE',
            title: 'Vérification des interventions',
            description: 'Contrôle les comptes rendus et les preuves avant de valider ou demander une reprise.',
            href: '/verification',
            action: 'Ouvrir la file de vérification',
            metrics: [{ label: 'Comptes rendus en attente', value: total }],
          });
        })().catch(() => {
          results.push({ code: 'VERIFICATEUR_CLOTURE', title: 'Vérification des interventions', description: 'Contrôlez les comptes rendus et les preuves avant de valider ou demander une reprise.', href: '/verification', action: 'Ouvrir la file de vérification', metrics: [{ label: 'File temporairement indisponible', value: -1 }] });
        }));
      }

      if (roles.has('GESTIONNAIRE_REFERENTIEL')) {
        jobs.push((async () => {
          const [types, teams] = await Promise.all([
            api.request<Array<unknown>>('/referentials/waste-types?includeInactive=true'),
            api.request<Array<unknown>>('/referentials/teams'),
          ]);
          results.push({
            code: 'GESTIONNAIRE_REFERENTIEL',
            title: 'Gestion des référentiels',
            description: 'Gère les types de déchets, les équipes et leurs compétences. Aucune carte opérationnelle n’est nécessaire ici.',
            href: '/referentiels',
            action: 'Gérer les référentiels',
            metrics: [
              { label: 'Types de déchets', value: Array.isArray(types) ? types.length : 0 },
              { label: 'Équipes référencées', value: Array.isArray(teams) ? teams.length : 0 },
            ],
          });
        })().catch(() => {
          results.push({ code: 'GESTIONNAIRE_REFERENTIEL', title: 'Gestion des référentiels', description: 'Gérez les types de déchets, les équipes et leurs compétences. Aucune carte opérationnelle n’est nécessaire ici.', href: '/referentiels', action: 'Gérer les référentiels', metrics: [{ label: 'Référentiels temporairement indisponibles', value: -1 }] });
        }));
      }

      await Promise.all(jobs);
      if (active) {
        const order = [
          'AGENT_QUALIFICATION',
          'RESPONSABLE_TRAITEMENT',
          'RESPONSABLE_AFFECTATION',
          'AGENT_TERRAIN',
          'VERIFICATEUR_CLOTURE',
          'GESTIONNAIRE_REFERENTIEL',
        ];
        results.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));
        setPanels(results);
        setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [profile?.utilisateurId, profile?.roles]);

  const number = new Intl.NumberFormat('fr-FR');

  return (
    <div className="space-y-4">
      <header className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700">ISIECO · Espace métier</p>
        <h1 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">Tableau de bord</h1>
        <p className="mt-1 text-sm text-slate-500">
          Les informations et les actions affichées correspondent aux rôles actifs de ce compte.
        </p>
      </header>

      {loading ? (
        <div role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          Chargement des indicateurs de votre espace…
        </div>
      ) : panels.length ? (
        <div className="grid gap-3 xl:grid-cols-2">
          {panels.map((panel) => (
            <section key={panel.code} className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-slate-900">{panel.title}</h2>
              <p className="mt-1 min-h-10 text-sm leading-5 text-slate-500">{panel.description}</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {panel.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-lg bg-slate-50 px-3 py-3">
                    <p className="text-xl font-extrabold text-slate-900">{metric.value < 0 ? '—' : number.format(metric.value)}</p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">{metric.label}</p>
                  </div>
                ))}
              </div>
              <Link
                to={panel.href}
                className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
              >
                {panel.action}
              </Link>
            </section>
          ))}
        </div>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">Aucun espace métier disponible</h2>
          <p className="mt-1 text-sm text-slate-500">
            Aucun tableau de bord Web n’est associé aux rôles actifs de ce compte.
          </p>
        </section>
      )}
    </div>
  );
}
