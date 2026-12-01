const { execFileSync } = require('child_process');
const path = require('path');
const { Client } = require('pg');
const { ADMIN_URL } = require('./postgres');

const TEST_DB = 'yookassa_test';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probe() {
  const client = new Client({
    connectionString: ADMIN_URL,
    connectionTimeoutMillis: 2000,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    await client.end();
    return 'ok';
  } catch {
    try {
      await client.end();
    } catch {
      /* сервер ещё поднимается */
    }
    return 'down';
  }
}

async function waitUntilReady() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if ((await probe()) === 'ok') return;
    await sleep(1000);
  }
  throw new Error('Postgres не поднялся за 90 секунд. Проверьте docker compose.');
}

function dockerDaemonUp() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function ensureDockerDaemon() {
  if (dockerDaemonUp()) return;
  if (process.platform === 'win32') {
    const desktop = path.join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'Docker',
      'Docker',
      'Docker Desktop.exe',
    );
    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Start-Process -FilePath '${desktop}'`,
    ], { stdio: 'inherit' });
  }
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (dockerDaemonUp()) return;
    await sleep(2000);
  }
  throw new Error('Docker Desktop не запустился за 120 секунд.');
}

module.exports = async function globalSetup() {
  if ((await probe()) === 'down') {
    await ensureDockerDaemon();
    const root = path.resolve(__dirname, '../..');
    execFileSync('docker', ['compose', 'up', '-d'], {
      cwd: root,
      stdio: 'inherit',
    });
    await waitUntilReady();
  }

  const client = new Client({ connectionString: ADMIN_URL });
  await client.connect();
  try {
    const exists = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [TEST_DB],
    );
    if (exists.rowCount === 0) {
      await client.query(`CREATE DATABASE ${TEST_DB}`);
    }
  } finally {
    await client.end();
  }
};
