import mysql from 'mysql2/promise';
import 'dotenv/config';

const useSSL = process.env.DB_SSL === 'true';

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    ...(useSSL && {
        ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: false
        }
    })
});

export async function testConnection() {
    const connection = await pool.getConnection();
    console.log(`Conectado ao MySQL (${process.env.DB_NAME}) com sucesso!`);
    connection.release();
}

export default pool;