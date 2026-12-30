import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { CustomerSessionService } from './customer-session.service';

export type CustomerIdentity = NonNullable<
  Awaited<ReturnType<CustomerSessionService['validate']>>
>;

export interface AuthenticatedCustomerRequest extends Request {
  customer?: CustomerIdentity;
  customerToken?: string;
}

@Injectable()
export class CustomerSessionGuard implements CanActivate {
  constructor(private readonly sessions: CustomerSessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedCustomerRequest>();

    const authorization = request.headers.authorization;
    const match = /^Bearer ([a-f0-9]{64})$/.exec(authorization ?? '');

    if (!match) {
      throw new UnauthorizedException('Invalid session');
    }

    const token = match[1];
    const identity = await this.sessions.validate(token);

    if (!identity) {
      throw new UnauthorizedException('Invalid session');
    }

    request.customer = identity;
    request.customerToken = token;

    return true;
  }
}
