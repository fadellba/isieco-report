import { ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type User } from '@supabase/supabase-js';

/**
 * Le serveur valide chaque access token auprès de Supabase Auth avec la clé publique.
 * Une éventuelle clé secrète reste réservée aux services serveur qui en ont besoin
 * (par exemple Storage) et ne doit jamais être exposée aux clients.
 */
@Injectable()
export class SupabaseAuthService {
  private readonly client: ReturnType<typeof createClient>;
  private readonly adminClient: ReturnType<typeof createClient> | null;

  constructor(config: ConfigService) {
    const supabaseUrl = config.get<string>('SUPABASE_URL');
    const supabaseKey = config.get<string>('SUPABASE_ANON_KEY');
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('SUPABASE_URL et SUPABASE_ANON_KEY doivent être configurés.');
    }
    this.client = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const adminKey = config.get<string>('SUPABASE_SECRET_KEY');
    this.adminClient = adminKey
      ? createClient(supabaseUrl, adminKey, {
          auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
        })
      : null;
  }

  async createManagedUser(input: {
    email: string;
    password: string;
    userMetadata: Record<string, string>;
  }): Promise<User> {
    const admin = this.requireAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: input.userMetadata,
    });
    if (error) {
      if (error.code === 'email_exists' || /already registered|already exists/i.test(error.message)) {
        throw new ConflictException('Un compte utilise déjà cette adresse e-mail.');
      }
      throw new ServiceUnavailableException('La création du compte Auth a échoué.');
    }
    if (!data.user) throw new ServiceUnavailableException('Supabase Auth n’a pas retourné le compte créé.');
    return data.user;
  }

  async deleteManagedUser(userId: string): Promise<void> {
    const { error } = await this.requireAdminClient().auth.admin.deleteUser(userId);
    if (error) throw new ServiceUnavailableException('Le nettoyage du compte Auth temporaire a échoué.');
  }

  async setManagedUserBanned(userId: string, banned: boolean): Promise<void> {
    const { error } = await this.requireAdminClient().auth.admin.updateUserById(userId, {
      ban_duration: banned ? '876000h' : 'none',
    });
    if (error) throw new ServiceUnavailableException('La mise à jour de l’accès au compte Auth a échoué.');
  }

  private requireAdminClient(): ReturnType<typeof createClient> {
    if (!this.adminClient) {
      throw new ServiceUnavailableException(
        'La gestion administrative des comptes nécessite SUPABASE_SECRET_KEY côté API.',
      );
    }
    return this.adminClient;
  }

  async validateAccessToken(accessToken: string): Promise<User> {
    const { data, error } = await this.client.auth.getUser(accessToken);
    if (error || !data.user) throw new UnauthorizedException('Session invalide ou expirée.');
    return data.user;
  }
}
