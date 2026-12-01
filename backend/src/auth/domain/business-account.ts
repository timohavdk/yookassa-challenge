export class BusinessAccount {
  readonly id: string;
  readonly userId: string;

  private constructor(id: string, userId: string) {
    this.id = id;
    this.userId = userId;
  }

  static open(id: string, userId: string): BusinessAccount {
    if (!userId) {
      throw new Error('Business requires a user');
    }
    return new BusinessAccount(id, userId);
  }
}
