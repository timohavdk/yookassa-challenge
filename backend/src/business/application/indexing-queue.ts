import { Injectable } from '@nestjs/common';
import { IndexContext } from './index-context';
import { IndexingJobs } from './context-repository';

@Injectable()
export class IndexingQueue implements IndexingJobs {
  constructor(private readonly indexContext: IndexContext) {}

  enqueue(versionId: string): void {
    setImmediate(() => {
      void this.indexContext.execute(versionId).catch((error: unknown) => {
        console.error('context indexing failed', error);
      });
    });
  }
}
