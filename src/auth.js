const jwt = require('jsonwebtoken');
const { fail } = require('./util');

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 16) {
  console.error('\n  Defina JWT_SECRET no .env com pelo menos 16 caracteres (veja o README).\n');
  process.exit(1);
}
const ADMIN_COOKIE = 'painel_sessao';

// ----- Cliente: entra com WhatsApp e senha, recebe um "token" guardado no celular -----
// O token leva a versão da senha (v). Criar ou trocar a senha muda a versão no banco,
// e os tokens antigos (outros aparelhos) deixam de valer.
const signClient = (clientId, ver = 0) => jwt.sign({ cid: Number(clientId), t: 'c', v: Number(ver) || 0 }, SECRET, { expiresIn: '365d' });

function tokenOf(req) {
  const h = req.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try {
    const p = jwt.verify(token, SECRET);
    return p.t === 'c' ? p : null;
  } catch { return null; }
}
/** Id do cliente do token, se ainda vale (senha não foi trocada depois). Senão, null. */
async function readClient(req) {
  const p = tokenOf(req);
  if (!p) return null;
  const db = require('./db');
  const { rows } = await db.query('SELECT senha_ver FROM clients WHERE id = $1', [p.cid]);
  if (!rows[0] || (Number(rows[0].senha_ver) || 0) !== (Number(p.v) || 0)) return null;
  return p.cid;
}
function requireClient(req, res, next) {
  readClient(req).then((cid) => {
    if (!cid) return next(Object.assign(new Error('Entre de novo com seu WhatsApp e sua senha.'), { status: 401 }));
    req.clientId = cid;
    next();
  }, next);
}

// ----- Barbeiro: login com usuário e senha, sessão num cookie protegido -----
function setAdminCookie(res, barberId) {
  const token = jwt.sign({ bid: barberId, t: 'a' }, SECRET, { expiresIn: '30d' });
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 3600 * 1000, path: '/',
  });
}
function clearAdminCookie(res) { res.clearCookie(ADMIN_COOKIE, { path: '/' }); }

function requireAdmin(req, res, next) {
  const token = req.cookies && req.cookies[ADMIN_COOKIE];
  try {
    const p = token && jwt.verify(token, SECRET);
    if (!p || p.t !== 'a') fail(401, 'Faça login para continuar.');
    req.barberId = p.bid;
    next();
  } catch (e) {
    next(Object.assign(new Error('Sua sessão expirou. Faça login de novo.'), { status: 401 }));
  }
}

module.exports = { signClient, readClient, requireClient, setAdminCookie, clearAdminCookie, requireAdmin };
