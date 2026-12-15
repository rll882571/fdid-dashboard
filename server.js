import express from 'express';
import { fileURLToPath } from 'url';
import path from 'path';
import 'dotenv/config';
import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import flash from './src/middleware/flash.js';
import { testConnection } from './src/models/db.js';
import router from './src/routes.js';

const NODE_ENV = process.env.NODE_ENV?.toLowerCase() || 'development';
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'fdid-secret-key';
const useSSL = process.env.DB_SSL === 'true';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1); // Necessário para sessões/cookies atrás do proxy HTTPS do Render

// Configuração da sessão persistente no MySQL
const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    createDatabaseTable: true,
    ...(useSSL && { ssl: { rejectUnauthorized: false } })
});

app.use(session({
    key: 'fdid_session',
    secret: SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 60 * 60 * 1000 } // Expira após 1 hora de inatividade
}));

// Middleware de Flash Messages
app.use(flash);

// Views e arquivos estáticos
app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src/views'));

// Parsers para receber dados JSON (edição via Fetch API) e formulários
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logging e variáveis globais para todos os templates EJS
app.use((req, res, next) => {
    if (NODE_ENV === 'development') {
        console.log(`${req.method} ${req.url}`);
    }
    res.locals.isLoggedIn = Boolean(req.session && req.session.user);
    res.locals.user = req.session?.user || null;
    res.locals.NODE_ENV = NODE_ENV;
    next();
});

// Rotas
app.use(router);

// 404 - Página não encontrada
app.use((req, res, next) => {
    const err = new Error('Página não encontrada');
    err.status = 404;
    next(err);
});

// 500 - Tratamento global de erros
app.use((err, req, res, next) => {
    console.error('Erro:', err.message);
    const status = err.status || 500;
    res.status(status).render(`errors/${status === 404 ? '404' : '500'}`, {
        title: status === 404 ? 'Página Não Encontrada' : 'Erro Interno',
        error: err.message,
        stack: NODE_ENV === 'development' ? err.stack : ''
    });
});

app.listen(PORT, async () => {
    try {
        await testConnection();
        console.log(`Servidor FDID rodando em http://127.0.0.1:${PORT}`);
    } catch (error) {
        console.error('Falha ao conectar no MySQL:', error.message);
    }
});