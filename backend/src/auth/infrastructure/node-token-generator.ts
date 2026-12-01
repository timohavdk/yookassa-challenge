import { Injectable } from '@nestjs/common';
import { randomToken, sha256 } from '../../common/crypto.util';
import { TokenGenerator } from '../application/ports';

@Injectable()
export class NodeTokenGenerator implements TokenGenerator {
  random(): string {
    return randomToken();
  }

  hash(value: string): string {
    return sha256(value);
  }
}
