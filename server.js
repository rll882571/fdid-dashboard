import express from 'express';
import { fileURLToPath } from 'url';
import path from 'path';
import 'dotenv/config';
import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import flash from './src/middleware/flash.js';
import pool, { testConnection } from './src/models/db.js';
import router from './src/routes.js';

const NODE_ENV = process.env.NODE_ENV?.toLowerCase() || 'development';
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'fdid-secret-key';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1); // Necessário para sessões/cookies atrás do proxy HTTPS do Render

// Configuração da sessão persistente usando o mesmo pool MySQL (já com SSL/TLS)
const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore(
    {
        clearExpired: true,
        checkExpirationInterval: 900000,
        expiration: 60 * 60 * 1000,
        createDatabaseTable: true
    },
    pool
);

app.use(session({
    key: 'fdid_session',
    secret: SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true, // Renova o prazo do cookie a cada requisição ativa no sistema
    cookie: {
        httpOnly: true,
        secure: NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 8 * 60 * 60 * 1000 // Aumenta de 1 hora para 8 horas
    }
}));

// Middleware de Flash Messages
app.use(flash);

// Views e arquivos estáticos
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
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

// 500 - Tratamento global de erros (protegido contra ERR_HTTP_HEADERS_SENT)
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }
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
        console.log(`Servidor FDID rodando na porta ${PORT}`);
    } catch (error) {
        console.error('Falha ao conectar no MySQL:', error.message);
    }
});