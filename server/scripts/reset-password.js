// One-off script (npm run reset-password): sets a new password for an account,
// for when you're locked out. Run it on the computer that runs the server.
import 'dotenv/config';
import readline from 'node:readline/promises';
import { pool } from '../src/db.js';
import { hashPassword, normalizeEmail, validatePassword } from '../src/auth.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
try {
  const email = normalizeEmail(await rl.question('Account email: '));
  const { rows } = await pool.query('SELECT id FROM users WHERE lower(email) = $1', [email]);
  if (!rows.length) throw new Error(`No account with the email ${email}`);
  const password = await rl.question('New password (at least 10 characters): ');
  const bad = validatePassword(password);
  if (bad) throw new Error(bad);
  await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [rows[0].id, await hashPassword(password)]);
  // Sign out every browser that was using the old password.
  await pool.query('DELETE FROM sessions WHERE user_id = $1', [rows[0].id]);
  console.log('Password changed. Sign in again on each device.');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
