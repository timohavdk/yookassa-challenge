export class MailDeliveryFailed extends Error {
  constructor() {
    super('Не удалось отправить письмо');
    this.name = 'MailDeliveryFailed';
  }
}
