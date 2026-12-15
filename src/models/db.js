import mysql from 'mysql2/promise';
import 'dotenv/config';

const useSSL = process.env.DB_SSL === 'true';

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'fdid_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '-03:00',
  ...(useSSL && { ssl: { rejectUnauthorized: false } })
});

const testConnection = async () => {
  const [rows] = await pool.query('SELECT NOW() AS hora_atual');
  console.log('Conectado ao MySQL (fdid_db):', rows[0].hora_atual);
  return true;
};

export { pool as default, testConnection };