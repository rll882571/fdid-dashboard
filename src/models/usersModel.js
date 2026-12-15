import bcrypt from 'bcrypt';
import db from './db.js';

const createUser = async (name, email, passwordHash) => {
  const defaultRole = 'user';
  const query = `
    INSERT INTO users (name, email, password_hash, role_id)
    VALUES (?, ?, ?, (SELECT role_id FROM roles WHERE role_name = ?));
  `;

  const [result] = await db.query(query, [name, email, passwordHash, defaultRole]);

  if (!result.insertId) {
    throw new Error('Falha ao criar usuário.');
  }

  return result.insertId;
};

const findUserByEmail = async (email) => {
  const query = `
    SELECT u.user_id, u.name, u.email, u.password_hash, r.role_name
    FROM users u
    JOIN roles r ON u.role_id = r.role_id
    WHERE u.email = ?
    LIMIT 1;
  `;

  const [rows] = await db.query(query, [email]);
  return rows[0] || null;
};

const verifyPassword = async (password, passwordHash) => {
  return bcrypt.compare(password, passwordHash);
};

const authenticateUser = async (email, password) => {
  const user = await findUserByEmail(email);
  if (!user) return null;

  const isMatch = await verifyPassword(password, user.password_hash);
  if (!isMatch) return null;

  delete user.password_hash;
  return user;
};

const getAllUsers = async () => {
  const query = `
    SELECT u.user_id, u.name, u.email, r.role_name, u.created_at
    FROM users u
    JOIN roles r ON u.role_id = r.role_id
    ORDER BY u.name ASC;
  `;

  const [rows] = await db.query(query);
  return rows;
};

export {
  createUser,
  findUserByEmail,
  authenticateUser,
  getAllUsers
};