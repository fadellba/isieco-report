import { useAuth } from '../../app/auth-context';
import { OperationalCommandCenter } from './OperationalCommandCenter';
import { RoleDashboard } from './RoleDashboard';

export function DashboardPage() {
  const { profile } = useAuth();
  const roles = new Set(profile?.roles.map((role) => role.code) ?? []);

  // ADMINISTRATEUR_COMPTES is the existing global-administration capability.
  // A profile may also carry operational roles; the global home remains the
  // consolidated view while its other role-specific workspaces stay available
  // through the navigation.
  if (roles.has('ADMINISTRATEUR_COMPTES')) {
    return <OperationalCommandCenter />;
  }

  return <RoleDashboard />;
}
