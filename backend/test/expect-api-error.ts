import { ApiException } from '../src/common/api.exception';

export async function expectCode(run: Promise<unknown>, status: number, code: string) {
  try {
    await run;
    throw new Error(`expected ${code}`);
  } catch (error) {
    if (error instanceof Error && error.message === `expected ${code}`) throw error;
    expect(error).toBeInstanceOf(ApiException);
    const api = error as ApiException;
    expect(api.getStatus()).toBe(status);
    expect(api.getResponse()).toMatchObject({ code });
  }
}
