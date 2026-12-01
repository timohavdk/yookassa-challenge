#!/usr/bin/env node
// Проверка SMTP-сервера Gmail (порт 465, SMTPS) без внешних зависимостей.
//
// Использование:
//   node check-smtp.js                          — проверка сети, TLS и ответа сервера
//   node check-smtp.js you@gmail.com APP_PASS   — плюс проверка авторизации
// Или через переменные окружения: SMTP_USER, SMTP_PASS, SMTP_HOST, SMTP_PORT

const tls = require('tls');
const dns = require('dns').promises;

const HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
const PORT = Number(process.env.SMTP_PORT || 465);
const USER = process.argv[2] || process.env.SMTP_USER;
const PASS = process.argv[3] || process.env.SMTP_PASS;
const TIMEOUT_MS = 10000;

const ok = (msg) => console.log(`✔ ${msg}`);
const info = (msg) => console.log(`  ${msg}`);
const fail = (msg) => { console.error(`✘ ${msg}`); process.exitCode = 1; };

// Читает ответы SMTP (в том числе многострочные: "250-...", "250 ...")
function createReader(socket) {
  let buffer = '';
  const waiters = [];
  const replies = [];

  const tryParse = () => {
    while (true) {
      const lines = buffer.split('\r\n');
      const endIdx = lines.findIndex((l) => /^\d{3} /.test(l));
      if (endIdx === -1) return;
      const replyLines = lines.slice(0, endIdx + 1);
      buffer = lines.slice(endIdx + 1).join('\r\n');
      const reply = {
        code: Number(replyLines[endIdx].slice(0, 3)),
        lines: replyLines.map((l) => l.slice(4)),
        raw: replyLines.join('\n'),
      };
      if (waiters.length) waiters.shift().resolve(reply);
      else replies.push(reply);
    }
  };

  socket.on('data', (chunk) => { buffer += chunk.toString('utf8'); tryParse(); });
  socket.on('error', (err) => waiters.splice(0).forEach((w) => w.reject(err)));
  socket.on('close', () => waiters.splice(0).forEach((w) => w.reject(new Error('Соединение закрыто сервером'))));

  return () => new Promise((resolve, reject) => {
    if (replies.length) return resolve(replies.shift());
    const timer = setTimeout(() => reject(new Error('Таймаут ожидания ответа')), TIMEOUT_MS);
    waiters.push({
      resolve: (r) => { clearTimeout(timer); resolve(r); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
  });
}

function connectTls() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const socket = tls.connect({ host: HOST, port: PORT, servername: HOST });
    socket.setTimeout(TIMEOUT_MS, () => {
      socket.destroy();
      reject(new Error(`Таймаут подключения (${TIMEOUT_MS / 1000} с) — порт ${PORT}, вероятно, заблокирован`));
    });
    socket.once('secureConnect', () => { socket.setTimeout(0); resolve({ socket, ms: Date.now() - started }); });
    socket.once('error', reject);
  });
}

async function main() {
  console.log(`Проверка ${HOST}:${PORT}\n`);

  // 1. DNS
  try {
    const addrs = await dns.lookup(HOST, { all: true });
    ok(`DNS: ${addrs.map((a) => a.address).join(', ')}`);
  } catch (e) {
    return fail(`DNS не разрешается: ${e.message}`);
  }

  // 2. TCP + TLS
  let socket;
  try {
    const res = await connectTls();
    socket = res.socket;
    const cert = socket.getPeerCertificate();
    ok(`TLS-соединение установлено за ${res.ms} мс (${socket.getProtocol()}, ${socket.getCipher().name})`);
    info(`Сертификат: ${cert.subject?.CN}, выдан ${cert.issuer?.O || cert.issuer?.CN}, действует до ${cert.valid_to}`);
  } catch (e) {
    fail(`Не удалось подключиться: ${e.code || ''} ${e.message}`);
    if (e.code === 'ECONNREFUSED') info('Соединение отклонено — порт закрыт.');
    if (/certificate|self.signed|CERT/i.test(e.message)) info('Проблема с сертификатом — возможно, антивирус перехватывает TLS или неверное системное время.');
    return;
  }

  const read = createReader(socket);
  const send = (cmd, shown = cmd) => { info(`> ${shown}`); socket.write(cmd + '\r\n'); };

  try {
    // 3. Приветствие
    const greeting = await read();
    if (greeting.code !== 220) throw new Error(`Неожиданное приветствие: ${greeting.raw}`);
    ok(`Сервер ответил: ${greeting.lines[0]}`);

    // 4. EHLO
    send('EHLO localhost');
    const ehlo = await read();
    if (ehlo.code !== 250) throw new Error(`EHLO отклонён: ${ehlo.raw}`);
    ok('EHLO принят. Возможности сервера:');
    ehlo.lines.slice(1).forEach((l) => info(`  ${l}`));

    // 5. Авторизация (если указаны логин и пароль)
    if (USER && PASS) {
      send('AUTH LOGIN');
      let r = await read();
      if (r.code !== 334) throw new Error(`AUTH LOGIN не поддерживается: ${r.raw}`);
      send(Buffer.from(USER).toString('base64'), '<логин в base64>');
      r = await read();
      if (r.code !== 334) throw new Error(`Логин отклонён: ${r.raw}`);
      send(Buffer.from(PASS.replace(/\s+/g, '')).toString('base64'), '<пароль скрыт>');
      r = await read();
      if (r.code === 235) {
        ok(`Авторизация успешна (${USER})`);
      } else {
        fail(`Авторизация не прошла: ${r.raw}`);
        if (r.code === 535) info('Нужен пароль приложения (App Password), а не обычный пароль аккаунта.');
      }
    } else {
      info('\nЛогин/пароль не указаны — проверка авторизации пропущена.');
      info('Запустите: node check-smtp.js you@gmail.com ПАРОЛЬ_ПРИЛОЖЕНИЯ');
    }

    send('QUIT');
    await read().catch(() => {});
  } catch (e) {
    fail(e.message);
  } finally {
    socket.end();
  }

  if (!process.exitCode) console.log('\nГотово: сервер доступен.');
}

main();