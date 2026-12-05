const { spawnSync } = require('child_process')
const { createDecipheriv } = require('crypto')
const { Client } = require('pg')

function openSecret(payload, hexKey) {
  const [version, iv, tag, data] = payload.split('.')
  if (version !== 'v1') throw new Error('bad secret')
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(hexKey, 'hex'), Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8')
}

async function main() {
  const client = new Client({ connectionString: 'postgres://postgres:postgres@localhost:5432/yookassa' })
  await client.connect()
  const row = await client.query('SELECT "secretCiphertext" FROM yookassa_connections LIMIT 1')
  await client.end()
  const token = openSecret(row.rows[0].secretCiphertext, '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef')
  const run = spawnSync('python', ['tmp_mcp_probe.py'], {
    cwd: 'c:\\Users\\timoh\\yookassa-chalenge\\agent',
    env: { ...process.env, MCP_TOKEN: token, PYTHONPATH: 'c:\\Users\\timoh\\yookassa-chalenge' },
    encoding: 'utf8',
  })
  const hidden = token ? (text) => text.split(token).join('****') : (text) => text
  process.stdout.write(hidden(run.stdout || ''))
  process.stderr.write(hidden(run.stderr || ''))
  process.exit(run.status ?? 1)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
