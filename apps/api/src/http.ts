import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type CanActivate,
  createParamDecorator,
  type ExceptionFilter,
  type ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  Logger,
  type PipeTransform,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { AuthService } from './auth.service.ts';
import { SESSION_COOKIE } from './config.ts';
import type { User } from './generated/client.ts';

export class ZodPipe<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new BadRequestException(result.error.issues[0]?.message ?? 'Dados inválidos');
  }
}

export function sessionToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === SESSION_COOKIE && value) return value;
  }
  return null;
}

type AuthenticatedRequest = Request & { user?: User };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.auth.userOf(sessionToken(req));
    if (!user) throw new UnauthorizedException('Entre na sua conta');
    req.user = user;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<AuthenticatedRequest>().user!,
);

/** One error shape for the page. Unexpected errors are logged and never described to the client. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  readonly #logger = new Logger('Http');

  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const status = error.getStatus();
      res
        .status(status)
        .json({ message: status === 429 ? 'Muitas tentativas. Espere um minuto.' : error.message });
      return;
    }
    this.#logger.error(error instanceof Error ? (error.stack ?? error.message) : error);
    res.status(503).json({ message: 'Serviço de contas indisponível' });
  }
}
