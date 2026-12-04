// Senha do cliente no site: entrar, criar no primeiro acesso, esqueci e trocar.
// Esqueci/trocar (e o primeiro acesso de quem já era cliente) pedem um código de 6 números
// que chega pelo WhatsApp dos lembretes. Se o WhatsApp estiver fora do ar, o barbeiro gera
// o código na ficha do cliente e passa para ele.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./db');
const repo = require('./repo');
const wa = require('./whatsapp');
const { signClient } = require('./auth');
const { Agenda, fail, today } = require('./util');

const SECRET = process.env.JWT_SECRET;
const COD_MIN = 10;          // código do WhatsApp vale 10 minutos
const BARB_MIN = 30;         // código gerado pelo barbeiro vale 30 minutos
const REENVIO_S = 60;        // espera para pedir outro código
const ENVIOS_HORA = 5;       // códigos por cliente em 1 hora
const MAX_ERROS_SENHA = 5;   // senhas erradas antes de travar
const TRAVA_MIN = 15;
const MAX_ERROS_COD = 5;
const CHAVE_MIN = 15;        // depois do código certo, tempo para criar a senha
const MOTIVOS = ['primeiro', 'esqueci', 'trocar'];

const embaralha = (v) => crypto.createHmac('sha256', SECRET).update(String(v)).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const zapOn = () => wa.state() === 'on';

// Freio por conexão (memória): quem fica testando números ou senhas é parado
const freios = new Map();
function freio(req, tipo, max, minutos) {
  const k = tipo + ':' + (req.ip || '');
  const agora = Date.now();
  const f = freios.get(k);
  if (!f || f.ate < agora) { freios.set(k, { n: 1, ate: agora + minutos * 6e4 }); return; }
  f.n++;
  if (f.n > max) fail(429, 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.');
}
setInterval(() => { const a = Date.now(); for (const [k, f] of freios) if (f.ate < a) freios.delete(k); }, 10 * 6e4).unref();

/** Nome curto ("Lucas A."): quem só sabe o número não vê o nome todo. */
function nomeCurto(n) {
  const p = String(n || '').trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0];
}
/** O que o site mostra quando acha o WhatsApp (sem dar acesso). */
function achado(row) {
  return {
    nome: nomeCurto(row.name),
    ini: String(row.name || '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase(),
    senha: !!row.senha_hash, zap: Agenda.zapOculto(row.phone), codigo: zapOn(),
  };
}
const acesso = (row) => { const client = repo.mapClient(row); return { client, token: signClient(client.id, client.ver) }; };

async function porFone(phone) {
  const { rows } = await db.query('SELECT * FROM clients WHERE phone = $1', [phone]);
  return rows[0] || null;
}

/** Entrar com WhatsApp e senha. */
async function entrar(req, phone, senha) {
  freio(req, 'entrar', 30, 10);
  const c = await porFone(phone);
  if (!c) fail(404, 'Não achamos esse número.');
  if (c.senha_trava && new Date(c.senha_trava) > new Date()) {
    const min = Math.max(1, Math.ceil((new Date(c.senha_trava) - Date.now()) / 6e4));
    fail(429, `Você errou a senha muitas vezes. Espere ${min} minuto${min > 1 ? 's' : ''} ou toque em "Esqueci minha senha".`);
  }
  if (!c.senha_hash) fail(400, 'Você ainda não criou sua senha.', 'sem_senha', achado(c));
  const ok = await bcrypt.compare(String(senha || '').slice(0, 72), c.senha_hash);
  if (!ok) {
    const n = (c.senha_erros || 0) + 1;
    if (n >= MAX_ERROS_SENHA) {
      await db.query(`UPDATE clients SET senha_erros = 0, senha_trava = now() + interval '${TRAVA_MIN} minutes' WHERE id = $1`, [c.id]);
      fail(429, `Você errou a senha ${MAX_ERROS_SENHA} vezes. Por segurança, espere ${TRAVA_MIN} minutos ou toque em "Esqueci minha senha".`);
    }
    await db.query('UPDATE clients SET senha_erros = $2 WHERE id = $1', [c.id, n]);
    const r = MAX_ERROS_SENHA - n;
    fail(401, r <= 3 ? `Senha errada. Você ainda tem ${r} tentativa${r > 1 ? 's' : ''}.` : 'Senha errada. Confira e tente de novo.', 'senha_errada', { restam: r });
  }
  if (c.senha_erros || c.senha_trava) await db.query('UPDATE clients SET senha_erros = 0, senha_trava = NULL WHERE id = $1', [c.id]);
  return acesso(c);
}

/** Manda o código pelo WhatsApp dos lembretes. */
async function mandarCodigo(req, c, motivo, settings) {
  freio(req, 'codigo', 12, 60);
  if (!MOTIVOS.includes(motivo)) motivo = 'esqueci';
  if (motivo === 'primeiro' && c.senha_hash) motivo = 'esqueci';
  if (!zapOn()) fail(409, 'O WhatsApp da barbearia está fora do ar agora.', 'sem_zap');
  const { rows } = await db.query('SELECT * FROM client_codes WHERE client_id = $1', [c.id]);
  const ant = rows[0];
  let envios = 1, janela = new Date();
  if (ant && ant.origem === 'zap') {
    const passou = (Date.now() - new Date(ant.enviado_em)) / 1000;
    if (passou < REENVIO_S) fail(429, 'O código já foi enviado. Confira o WhatsApp.', 'espere', { reenviar: Math.ceil(REENVIO_S - passou) });
    if (Date.now() - new Date(ant.janela) < 36e5) {
      envios = ant.envios + 1; janela = ant.janela;
      if (envios > ENVIOS_HORA) fail(429, 'Você já pediu muitos códigos. Espere 1 hora ou fale com a barbearia.');
    }
  }
  const codigo = String(crypto.randomInt(100000, 1000000));
  await db.query(
    `INSERT INTO client_codes (client_id, code_hash, motivo, origem, expira, erros, enviado_em, envios, janela, chave_hash, chave_ate)
     VALUES ($1, $2, $3, 'zap', now() + interval '${COD_MIN} minutes', 0, now(), $4, $5, NULL, NULL)
     ON CONFLICT (client_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, motivo = EXCLUDED.motivo, origem = 'zap', expira = EXCLUDED.expira,
       erros = 0, enviado_em = now(), envios = EXCLUDED.envios, janela = EXCLUDED.janela, chave_hash = NULL, chave_ate = NULL`,
    [c.id, embaralha(c.id + ':' + codigo), motivo, envios, janela]);
  try {
    await wa.send(c.phone, Agenda.codigoText({ barbearia: settings.shopName, codigo, motivo, min: COD_MIN }), { rapido: true });
  } catch (err) {
    await db.query('DELETE FROM client_codes WHERE client_id = $1', [c.id]);
    if (zapOn()) fail(400, `Não conseguimos mandar o código: ${err.message} Fale com a barbearia.`);
    fail(409, 'O WhatsApp da barbearia está fora do ar agora.', 'sem_zap');
  }
  return { zap: Agenda.zapOculto(c.phone), min: COD_MIN, reenviar: REENVIO_S };
}

/** Código gerado pelo barbeiro na ficha do cliente (quando o WhatsApp falha). */
async function codigoDoBarbeiro(clientId) {
  const codigo = String(crypto.randomInt(100000, 1000000));
  const { rows } = await db.query(
    `INSERT INTO client_codes (client_id, code_hash, motivo, origem, expira, erros, enviado_em, envios, janela, chave_hash, chave_ate)
     VALUES ($1, $2, 'esqueci', 'barbeiro', now() + interval '${BARB_MIN} minutes', 0, now(), 1, now(), NULL, NULL)
     ON CONFLICT (client_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, motivo = 'esqueci', origem = 'barbeiro', expira = EXCLUDED.expira,
       erros = 0, enviado_em = now(), chave_hash = NULL, chave_ate = NULL
     RETURNING expira`,
    [clientId, embaralha(clientId + ':' + codigo)]);
  return { codigo, ate: rows[0].expira };
}

/** Confere o código. Certo: devolve uma "chave" que libera criar a senha por alguns minutos. */
async function conferir(req, c, codigo) {
  freio(req, 'conferir', 40, 30);
  const { rows } = await db.query('SELECT * FROM client_codes WHERE client_id = $1', [c.id]);
  const k = rows[0];
  if (!k || !k.code_hash) fail(400, 'Esse código não vale. Peça um código novo.');
  if (new Date(k.expira) < new Date()) fail(410, k.origem === 'barbeiro' ? 'Esse código venceu. Peça outro à barbearia.' : `Esse código venceu (vale ${COD_MIN} minutos). Toque em "Mandar de novo".`);
  const cod = String(codigo || '').replace(/\D/g, '');
  if (!igual(embaralha(c.id + ':' + cod), k.code_hash)) {
    const n = k.erros + 1;
    if (n >= MAX_ERROS_COD) {
      await db.query('UPDATE client_codes SET code_hash = NULL, erros = $2 WHERE client_id = $1', [c.id, n]);
      fail(429, `Código errado ${MAX_ERROS_COD} vezes. Por segurança, peça um código novo.`);
    }
    await db.query('UPDATE client_codes SET erros = $2 WHERE client_id = $1', [c.id, n]);
    fail(400, k.origem === 'barbeiro' ? 'Código errado. Confira os 6 números que a barbearia passou.' : 'Código errado. Confira os 6 números no WhatsApp.');
  }
  const chave = crypto.randomBytes(24).toString('hex');
  await db.query(`UPDATE client_codes SET code_hash = NULL, chave_hash = $2, chave_ate = now() + interval '${CHAVE_MIN} minutes' WHERE client_id = $1`, [c.id, embaralha(chave)]);
  return { chave };
}

/** Cria ou troca a senha. Precisa da chave do código certo; sem chave, só o primeiro acesso com o WhatsApp fora do ar. */
async function salvar(c, chave, senha, tokenClientId) {
  if (tokenClientId && Number(tokenClientId) !== Number(c.id)) fail(403, 'Essa conta não é a sua.');
  let liberado = false;
  if (chave) {
    const { rows } = await db.query('SELECT * FROM client_codes WHERE client_id = $1', [c.id]);
    const k = rows[0];
    liberado = !!(k && k.chave_hash && new Date(k.chave_ate) > new Date() && igual(embaralha(String(chave)), k.chave_hash));
    if (!liberado) fail(400, 'Confirme o código de novo: o tempo para criar a senha acabou.');
  } else if (!c.senha_hash && !zapOn()) {
    liberado = true; // primeiro acesso e o WhatsApp da barbearia está fora: cria direto (igual ao que era antes da senha)
  }
  if (!liberado) fail(400, 'Confirme o código que chegou no seu WhatsApp para criar a senha.');
  const se = Agenda.senhaError(senha, c.phone);
  if (se) fail(400, se);
  const hash = await bcrypt.hash(String(senha).slice(0, 72), 10);
  const { rows } = await db.query(
    `UPDATE clients SET senha_hash = $2, senha_em = $3, senha_ver = senha_ver + 1, senha_erros = 0, senha_trava = NULL WHERE id = $1 RETURNING *`,
    [c.id, hash, today()]);
  await db.query('DELETE FROM client_codes WHERE client_id = $1', [c.id]);
  return acesso(rows[0]);
}

/** Senha do cadastro novo (já conferida pelas regras). */
async function hashNovo(senha, phone) {
  const se = Agenda.senhaError(senha, phone);
  if (se) fail(400, se);
  return bcrypt.hash(String(senha).slice(0, 72), 10);
}

module.exports = { achado, porFone, entrar, mandarCodigo, codigoDoBarbeiro, conferir, salvar, hashNovo, freio };
