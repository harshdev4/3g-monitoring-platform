import pool from "../config/db.config.js";
import { hashPassword } from "../lib/password.js";

async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.ADMIN_NAME?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !name || !password) {
    throw new Error("Set ADMIN_EMAIL, ADMIN_NAME, and ADMIN_PASSWORD before bootstrapping.");
  }
  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT unique_id, role
       FROM public.users
       WHERE LOWER(mail_id) = LOWER($1)
       FOR UPDATE`,
      [email]
    );

    const passwordHash = await hashPassword(password);
    if (existing.rowCount) {
      if (existing.rows[0].role !== "admin") {
        throw new Error("ADMIN_EMAIL already belongs to a non-admin account. Choose a new email.");
      }
      await client.query(
        `UPDATE public.users
         SET name = $2, password = $3, is_active = TRUE
         WHERE unique_id = $1`,
        [existing.rows[0].unique_id, name, passwordHash]
      );
    } else {
      await client.query(
        `INSERT INTO public.users (role, mail_id, name, password)
         VALUES ('admin', $1, $2, $3)`,
        [email, name, passwordHash]
      );
    }

    await client.query("COMMIT");
    console.log(`Administrator account is ready for ${email}.`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

bootstrapAdmin()
  .catch((error) => {
    console.error("Admin bootstrap failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
