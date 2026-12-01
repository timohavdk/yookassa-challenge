export type SessionResult = {
  sessionToken: string;
  email: string;
  onboardingCompleted: boolean;
};

export function verificationLetter(frontendUrl: string, token: string): string {
  return [
    'Здравствуйте!',
    '',
    'Подтвердите адрес, перейдя по ссылке:',
    `${frontendUrl}/auth/verify?token=${token}`,
    '',
    'Ссылка действует 24 часа.',
  ].join('\n');
}

export function resetLetter(frontendUrl: string, token: string): string {
  return [
    'Здравствуйте!',
    '',
    'Задайте новый пароль по ссылке:',
    `${frontendUrl}/auth/reset?token=${token}`,
    '',
    'Ссылка действует 1 час. Если вы не запрашивали сброс, проигнорируйте это письмо.',
  ].join('\n');
}
