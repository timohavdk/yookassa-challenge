import { Injectable } from '@nestjs/common';
import { embedText } from './embed-text';

@Injectable()
export class DeterministicEmbedder {
  embed(text: string): number[] {
    return embedText(text);
  }
}
