import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';

/**
 * O ThrottlerGuard padrão conta por IP. Como o frontend (Next) chama a API pelo
 * servidor, o backend enxerga o MESMO IP para todos os usuários: o limite de
 * 100 req/min (e de 5 logins/min) acabava dividido entre a empresa inteira.
 *
 * Aqui a contagem é por usuário (JWT válido); sem token, cai para o IP. No
 * login, a chave é IP + nome de usuário, o que mantém a proteção contra força
 * bruta sem bloquear outras pessoas.
 */
@Injectable()
export class SigoThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwtService: JwtService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    const path: string = (req.originalUrl ?? req.url ?? '').split('?')[0];

    if (path.endsWith('/auth/login')) {
      const username = String(req.body?.user ?? '').toLowerCase();
      return `login:${req.ip}:${username}`;
    }

    const header: string | undefined = req.headers?.authorization;
    if (header?.startsWith('Bearer ')) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sub?: number }>(
          header.slice(7),
        );
        if (payload?.sub != null) return `user:${payload.sub}`;
      } catch {
        // token inválido: o AuthGuard responde 401; aqui só cai para o IP
      }
    }

    return req.ip;
  }
}
