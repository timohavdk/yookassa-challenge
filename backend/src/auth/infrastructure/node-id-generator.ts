import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { IdGenerator } from '../application/ports';

@Injectable()
export class NodeIdGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
