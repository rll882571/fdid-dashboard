import bcrypt from 'bcrypt';
import { body, validationResult } from 'express-validator';
import { createUser, authenticateUser, findUserByEmail } from '../models/usersModel.js';

const registerValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('O nome é obrigatório.')
    .isLength({ min: 3, max: 100 }).withMessage('O nome deve ter entre 3 e 100 caracteres.'),
  body('email')
    .trim()
    .normalizeEmail()
    .notEmpty().withMessage('O e-mail é obrigatório.')
    .isEmail().withMessage('Informe um endereço de e-mail válido.'),
  body('password')
    .notEmpty().withMessage('A senha é obrigatória.')
    .isLength({ min: 6 }).withMessage('A senha deve ter pelo menos 6 caracteres.')
];

const loginValidation = [
  body('email')
    .trim()
    .normalizeEmail()
    .notEmpty().withMessage('Informe seu e-mail.')
    .isEmail().withMessage('E-mail inválido.'),
  body('password')
    .notEmpty().withMessage('Informe sua senha.')
];

const showRegisterForm = (req, res) => {
  if (req.session?.user) {
    return res.redirect('/');
  }
  res.render('auth/register', { title: 'Cadastro - FDID MPCE' });
};

const processRegisterForm = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    errors.array().forEach(err => req.flash('error', err.msg));
    return res.redirect('/register');
  }

  const { name, email, password } = req.body;

  try {
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      req.flash('error', 'Este e-mail já está cadastrado.');
      return res.redirect('/register');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    await createUser(name, email, passwordHash);

    req.flash('success', 'Cadastro realizado com sucesso! Faça login para continuar.');
    req.session.save(() => {
      res.redirect('/login');
    });
  } catch (error) {
    console.error('Erro ao registrar usuário:', error);
    req.flash('error', 'Ocorreu um erro ao realizar o cadastro.');
    res.redirect('/register');
  }
};

const showLoginForm = (req, res) => {
  if (req.session?.user) {
    return res.redirect('/');
  }
  res.render('auth/login', { title: 'Login - FDID MPCE' });
};

const processLoginForm = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    errors.array().forEach(err => req.flash('error', err.msg));
    return res.redirect('/login');
  }

  const { email, password } = req.body;

  try {
    const user = await authenticateUser(email, password);
    if (!user) {
      req.flash('error', 'E-mail ou senha inválidos.');
      return res.redirect('/login');
    }

    req.session.user = user;
    req.flash('success', `Bem-vindo(a), ${user.name}!`);
    req.session.save((err) => {
      if (err) {
        console.error('Erro ao salvar sessão:', err);
        return res.redirect('/login');
      }
      res.redirect('/');
    });
  } catch (error) {
    console.error('Erro no login:', error);
    req.flash('error', 'Ocorreu um erro ao tentar entrar.');
    res.redirect('/login');
  }
};

const processLogout = (req, res) => {
  if (req.session?.user) {
    delete req.session.user;
  }
  req.flash('success', 'Você saiu do sistema.');
  req.session.save(() => {
    res.redirect('/login');
  });
};

const requireLogin = (req, res, next) => {
  if (!req.session || !req.session.user) {
    if (req.originalUrl.startsWith('/api/')) {
      return res.status(401).json({ ok: false, message: 'Sessão expirada. Faça login novamente.' });
    }
    req.flash('error', 'Você precisa estar logado para acessar esta página.');
    return res.redirect('/login');
  }
  next();
};

const requireRole = (role) => {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      if (req.originalUrl.startsWith('/api/')) {
        return res.status(401).json({ ok: false, message: 'Não autenticado.' });
      }
      req.flash('error', 'Você precisa estar logado para acessar esta página.');
      return res.redirect('/login');
    }

    if (req.session.user.role_name !== role) {
      if (req.originalUrl.startsWith('/api/')) {
        return res.status(403).json({ ok: false, message: 'Apenas administradores podem realizar esta alteração.' });
      }
      req.flash('error', 'Você não tem permissão para acessar esta página.');
      return res.redirect('/');
    }

    next();
  };
};

export {
  registerValidation,
  loginValidation,
  showRegisterForm,
  processRegisterForm,
  showLoginForm,
  processLoginForm,
  processLogout,
  requireLogin,
  requireRole
};