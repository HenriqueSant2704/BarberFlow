// Painel do barbeiro (computador e celular), no visual do protótipo aprovado.
(function () {
  const A = window.Agenda;
  const { alerta, marcar, ic, esc, money, money0, digits, maskPhone, MESES, DOW, DOWL, longDate, shortDate, cap, initials, PRESETS, svcIcon, applyTheme, carregaFontes, toast, api } = window.U;
  const $ = (s) => document.querySelector(s);

  let S = null; // tudo que veio de /api/admin/dados
  let TODAY = A.todayIn(), TOMORROW, NOW = A.parse(TODAY);
  const nowMin = () => A.nowMinIn();

  const V = {
    logged: false, sec: 'inicio', menu: false, sino: false, nClearAsk: false, live: false, saving: false, pg: {},
    ab: 'hoje', agDia: null, vista: 'lista', calMonth: null, cancel: null,
    cliF: 'todos', cliQ: '', cliOrd: 'nome', rk: 'gasto', rkPer: 'tudo', svcOrd: 'vezes', fecha: null, ladoPrev: null,
    per: 'mes', de: null, ate: null, despForm: false, despAsk: null,
    nv: null, lado: null, ladoAsk: null, draft: null, loginUser: '',
  };
  const TITULOS = { inicio: 'Início', agenda: 'Agenda', cli: 'Clientes', fin: 'Financeiro', cfg: 'Configurações', perfil: 'Meu perfil' };

  // ----- regras da agenda -----
  const daySlots = (ds) => A.daySlots(S.settings, S.blocked, ds);
  const busy = (ds, ignore) => A.busySet(S.appts, ds, ignore);
  const isPast = (ds, t) => A.isPast(ds, t, TODAY, nowMin());
  const fits = (ds, t, dur) => A.fits(S.settings, S.blocked, S.appts, ds, t, dur);
  const freeCount = (ds) => { const b = busy(ds); return daySlots(ds).filter((t) => !b.has(t) && !isPast(ds, t)).length; };
  const blockedOf = (ds) => S.blocked.find((b) => b.date === ds);
  const cById = (id) => S.clients.find((c) => c.id === id) || { id: '0', name: 'Cliente removido', phone: '' };
  const sortAp = (l) => l.sort((p, q) => (p.date + p.time).localeCompare(q.date + q.time));
  const live = () => S.appts.filter((x) => x.status !== 'cancelado');
  // Agendar para a família: o barbeiro libera mais horários no mesmo dia só para alguns clientes
  const famDe = (c) => (c && c.perDay > 1 ? c.perDay : 0);
  const baseDia = () => S.settings.maxPerDay || 0;
  const ativosDe = (n) => { const st = S.settings; return st.maxActive ? Math.max(st.maxActive, Math.ceil(st.maxActive * n / Math.max(1, baseDia()))) : 0; };
  const paraQuem = (x) => (x.forName ? `<span class="para-quem">${ic('users', 12)}para ${esc(x.forName)}</span>` : '');
  const endOf = (t, dur) => A.fromMin(A.toMin(t) + dur);
  const first = (n) => String(n || '').split(' ')[0];
  const hasLunch = () => A.toMin(S.settings.lunchEnd) > A.toMin(S.settings.lunchStart);
  const tempo = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`);
  const logo = (size, st) => window.U.logo(st || S.settings, size);
  const avk = (c, size) => `<span class="av-k"${size ? ` style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.34)}px"` : ''}>${esc(initials(c.name))}</span>`;
  const diaTxt = (ds) => (ds === TODAY ? 'hoje' : ds === TOMORROW ? 'amanhã' : `${DOW[A.parse(ds).getDay()].toLowerCase()}, ${shortDate(ds)}`);
  const waLink = (phone, txt) => `https://wa.me/55${digits(phone)}${txt ? `?text=${encodeURIComponent(txt)}` : ''}`;
  const hm = (at) => new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const waOn = () => S.whats && S.whats.state === 'on';
  // Um atendimento pode ter vários serviços (o barbeiro ajusta na hora de fechar) e desconto.
  const itensDe = (x) => (x.items && x.items.length ? x.items : [{ serviceId: x.serviceId, name: x.service, price: x.price }]);
  const subDe = (x) => itensDe(x).reduce((s, it) => s + Number(it.price || 0), 0);
  /** Quanto daquele serviço entrou no caixa (o desconto é dividido entre os serviços). */
  const valorItem = (x, it) => { const sub = subDe(x); return sub ? (Number(it.price) * x.price) / sub : 0; };
  const pf = (v) => { const n = parseFloat(String(v ?? '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const num2 = (v) => Number(v || 0).toFixed(2).replace('.', ',');
  const diasDesde = (ds) => Math.round((NOW - A.parse(ds)) / 864e5);
  const haDias = (ds) => { const n = diasDesde(ds); return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; };
  /** Situação do lembrete no WhatsApp de um agendamento: [cor, texto, falhou?] ou null. */
  function lembrete(x) {
    const r = x.remind;
    if (r && r.status === 'enviado') return ['verde', `Lembrete enviado às ${hm(r.at)}`];
    if (r && r.status === 'enviando') return ['azul', 'Enviando lembrete…'];
    if (r && r.status === 'falhou') return ['vermelho', 'Lembrete não foi enviado', true];
    if (x.status !== 'agendado' || x.date !== TODAY || !S.settings.remindOn) return null;
    const ini = A.toMin(x.time); const quando = ini - S.settings.remindMin; const nm = nowMin();
    if (nm > ini - 10) return null;
    if (!waOn()) return ['laranja', 'Lembrete parado: WhatsApp desconectado', true];
    return nm >= quando ? ['azul', 'Enviando lembrete…'] : ['cinza', `Lembrete às ${A.fromMin(Math.max(quando, 0))}`];
  }
  const lembreteTag = (x) => { const l = lembrete(x); return l ? `<span class="lembra" data-k="${l[0]}">${ic('whats', 13)}${l[1]}</span>` : ''; };
  const waMsg = (x) => `Olá, ${first(cById(x.clientId).name)}! Aqui é da ${S.settings.shopName}. Passando para lembrar do seu horário ${diaTxt(x.date)} às ${x.time} (${x.service}).`;
  /** Por que um serviço de "dur" minutos não cabe começando em "t". */
  function whyNot(ds, t, dur) {
    const st = S.settings; const slots = new Set(daySlots(ds)); const bz = busy(ds);
    for (let i = 0; i < Math.ceil(dur / A.STEP); i++) {
      const m = A.toMin(t) + A.STEP * i; const s = A.fromMin(m);
      if (!slots.has(s)) return hasLunch() && m >= A.toMin(st.lunchStart) && m < A.toMin(st.lunchEnd) ? { m: 'almoco' } : { m: 'fecha' };
      if (i > 0 && bz.has(s)) return { m: 'ocupado', t: s };
    }
    return null;
  }

  // ----- paginação (16 por página) -----
  const PER = 16;
  function pagina(list, key, per = PER, rot = '') {
    const tot = Math.max(1, Math.ceil(list.length / per));
    const p = Math.min(Math.max(1, V.pg[key] || 1), tot); V.pg[key] = p;
    const ini = (p - 1) * per; const itens = list.slice(ini, ini + per);
    const nums = []; for (let i = 1; i <= tot; i++) if (i === 1 || i === tot || Math.abs(i - p) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
    const html = list.length > per ? `<div class="pag" data-k="${key}"><small>Mostrando ${ini + 1} a ${ini + itens.length} de ${list.length}${rot}</small><div class="pag-bts">
      <button type="button" data-a="pag" data-k="${key}" data-p="${p - 1}" ${p === 1 ? 'disabled' : ''} aria-label="Página anterior">${ic('left', 16)}</button>
      ${nums.map((n) => (n === '…' ? '<button type="button" disabled>…</button>' : `<button type="button" class="${n === p ? 'on' : ''}" data-a="pag" data-k="${key}" data-p="${n}" ${n === p ? 'aria-current="page"' : ''}>${n}</button>`)).join('')}
      <button type="button" data-a="pag" data-k="${key}" data-p="${p + 1}" ${p === tot ? 'disabled' : ''} aria-label="Próxima página">${ic('right', 16)}</button></div></div>` : '';
    return { itens, html };
  }

  // ----- dados -----
  async function reload() {
    S = await api('GET', '/api/admin/dados');
    TODAY = S.today; NOW = A.parse(TODAY); TOMORROW = A.iso(A.addDays(NOW, 1));
    if (!V.de) { V.de = A.iso(A.addDays(NOW, -13)); V.ate = TODAY; }
    updateTitle();
  }
  /** Faz a chamada, recarrega os dados e redesenha. Mostra o erro num aviso que chama atenção. */
  async function act(fn, onOk) {
    if (V.saving) return;
    V.saving = true;
    try {
      const r = await fn();
      await reload();
      if (onOk) onOk(r);
    } catch (e) {
      if (e.status === 401) { V.logged = false; S = null; }
      alerta(e.status === 409 ? 'aviso' : 'erro', e.status === 409 ? 'Não deu para fazer isso' : 'Não deu certo', e.message);
    } finally {
      V.saving = false;
      render();
    }
  }
  const unread = () => (S ? S.notifications.filter((n) => !n.read).length : 0);
  function updateTitle() {
    const n = unread();
    document.title = `${n ? `(${n}) ` : ''}Painel · ${S ? S.settings.shopName : 'Barbearia'}`;
  }

  // ----- avisos em tempo real -----
  let es = null, hadOpen = false;
  function connectLive() {
    if (es) es.close();
    es = new EventSource('/api/admin/avisos/stream');
    es.onopen = () => {
      V.live = true; paintLive();
      if (hadOpen) reload().then(render).catch(() => {}); // voltou a conexão: busca o que perdeu
      hadOpen = true;
    };
    es.onerror = () => { V.live = false; paintLive(); };
    es.addEventListener('whatsapp', (ev) => {
      const antes = S && S.whats && S.whats.state;
      if (!S) return;
      S.whats = JSON.parse(ev.data);
      if (antes !== 'on' && S.whats.state === 'on') alerta('ok', 'WhatsApp conectado!', 'Os lembretes já podem sair por esse número.');
      if (antes === 'on' && S.whats.state !== 'on' && S.whats.state !== 'conectando') alerta('aviso', 'O WhatsApp dos lembretes desconectou', S.whats.error || 'Conecte de novo em Configurações.');
      paintWa();
    });
    es.addEventListener('lembrete', (ev) => {
      const n = JSON.parse(ev.data); if (!S) return;
      const x = S.appts.find((y) => y.id === n.id); if (!x) return;
      x.remind = { status: n.status, at: n.at };
      if (!V.nv && !document.activeElement?.matches('input,select,textarea')) render();
    });
    es.addEventListener('agendamento', async (ev) => {
      const n = JSON.parse(ev.data);
      Som.play(n.type);
      const a = n.appointment;
      try { await reload(); } catch { /* ignora */ }
      render();
      if (n.type === 'novo') alerta('ok', 'Novo agendamento!', `${first(n.clientName)} marcou ${String(a.service || 'um horário').toLowerCase()} para ${diaTxt(a.date)} às ${a.time}.`, [{ r: 'Ver agendamento', fn: () => openLado('ap', a.id) }]);
      else if (n.type === 'remarcado') alerta('info', 'Cliente mudou o horário', `${first(n.clientName)} passou ${n.info && n.info.from ? `de ${diaTxt(n.info.from.date)} às ${n.info.from.time} ` : ''}para ${diaTxt(a.date)} às ${a.time}.`, [{ r: 'Ver agendamento', fn: () => openLado('ap', a.id) }]);
      else if (n.type === 'espera') alerta('ok', 'Vaga preenchida pela lista de espera', `${first(n.clientName)} estava na fila e ganhou ${diaTxt(a.date)} às ${a.time}. A mensagem saiu pelo WhatsApp.`, [{ r: 'Ver agendamento', fn: () => openLado('ap', a.id) }]);
      else alerta('aviso', 'Horário cancelado pelo cliente', `${first(n.clientName)} cancelou ${diaTxt(a.date)} às ${a.time}. A vaga ficou livre no site.`);
      const b = $('#sinoBtn'); if (b) { b.classList.remove('toca'); void b.offsetWidth; b.classList.add('toca'); }
    });
  }
  function paintLive() { const el = $('#aoVivo'); if (el) { el.classList.toggle('on', V.live); el.lastChild.textContent = V.live ? 'Ao vivo' : 'Reconectando…'; } }

  // ===== Tela =====
  let lastSec = null;
  // Troca de tela com movimento: a direção segue a ordem do menu e o marcador do menu desliza junto
  const SECS = ['inicio', 'agenda', 'cli', 'fin', 'cfg', 'perfil'];
  const MENU = '.p-menu .p-menu-in';
  function render() {
    const root = $('#root');
    if (!V.logged || !S) { root.innerHTML = vLogin(); $('#overlay').innerHTML = ''; lastSec = null; return; }
    applyTheme(V.sec === 'cfg' && V.draft ? V.draft : S.settings);
    const dir = lastSec == null ? 0 : Math.sign(SECS.indexOf(V.sec) - SECS.indexOf(lastSec));
    window.U.mov.marcaAntes(MENU);
    root.innerHTML = adminApp(lastSec !== V.sec, dir);
    lastSec = V.sec;
    window.U.mov.deslizaMarca(MENU);
    let cam = '';
    if (V.menu) cam += vGaveta();
    if (V.sino) cam += vSino();
    if (V.lado) cam += vLado();
    if (V.nv) cam += vNovo();
    if (V.fecha) cam += vFecha();
    $('#overlay').innerHTML = cam;
    updateTitle();
    paintSave();
    trocaIcone();
  }
  // Trocou a logo, o nome ou a cor em Configurações: o ícone da aba muda na hora
  let marcaVista = null;
  function trocaIcone() {
    const st = S.settings, lg = st.logo || '';
    const k = `${lg.length}|${lg.slice(-40)}|${st.shopName}|${st.color}|${st.custom}`;
    if (marcaVista && k !== marcaVista) { const l = document.querySelector('link[rel="icon"]'); if (l) { l.removeAttribute('type'); l.href = `/marca/icone?t=${Date.now()}`; } }
    marcaVista = k;
  }

  function vLogin() {
    return `<div class="login">
      <div class="login-arte"><div class="listra" aria-hidden="true"></div>
        <div class="p-logo"><span class="av logo" style="width:42px;height:42px;font-size:17px">${ic('scissors', 20)}</span><div><b>Painel do barbeiro</b><small>Área só do barbeiro</small></div></div>
        <div><h2>Sua barbearia organizada num só lugar.</h2><p>Agenda do dia, clientes, financeiro e configurações. Tudo no computador ou no celular.</p></div>
        <div class="login-cards"><span>${ic('cal', 17)}Agenda em tempo real</span><span>${ic('users', 17)}Clientes fiéis</span><span>${ic('wallet', 17)}Caixa do mês</span></div>
      </div>
      <div class="login-form"><form id="loginForm" novalidate autocomplete="on">
        <h3>Entrar no painel</h3><p class="sub">Use o usuário e a senha do barbeiro.</p>
        <div class="campo"><label for="l-user">Usuário</label><div class="entrada" id="e-luser">${ic('user', 18)}<input id="l-user" autocomplete="username" autocapitalize="none" value="${esc(V.loginUser)}"></div></div>
        <div class="campo"><label for="l-pass">Senha</label><div class="entrada" id="e-lpass">${ic('lock', 18)}<input id="l-pass" type="password" autocomplete="current-password"><button type="button" class="olho" data-a="olho" aria-label="Mostrar senha">${ic('eye', 18)}</button></div></div>
        <button type="submit" class="btn pri bloco">${ic('arrow', 18)}Entrar</button>
        <a class="link" href="/">${ic('left', 16)}Voltar para o site</a>
      </form></div></div>`;
  }

  function menuItens() {
    const aguard = S.appts.filter((x) => x.date === TODAY && x.status === 'agendado').length;
    const it = (k, i, r) => `<button type="button" class="p-item ${V.sec === k ? 'on' : ''}" data-a="sec" data-s="${k}" ${V.sec === k ? 'aria-current="page"' : ''}>${ic(i, 20)}<span>${r}</span>${k === 'agenda' && aguard ? `<span class="cont">${aguard}</span>` : ''}</button>`;
    return `<div class="listra" aria-hidden="true"></div><div class="p-logo">${logo(42)}<div><b>${esc(S.settings.shopName)}</b><small>Painel do barbeiro</small></div></div>
      <div class="p-sec">Principal</div>${it('inicio', 'grid', 'Início')}${it('agenda', 'cal', 'Agenda')}${it('cli', 'users', 'Clientes')}
      <div class="p-sec">Gestão</div>${it('fin', 'wallet', 'Financeiro')}${it('cfg', 'cog', 'Configurações')}
      <div class="p-sec">Conta</div>${it('perfil', 'user', 'Meu perfil')}
      <div class="rodape-menu"><a class="p-item" href="/" target="_blank" rel="noopener">${ic('phone', 20)}<span>Ver site do cliente</span></a><button type="button" class="p-item" data-a="logout">${ic('out', 20)}<span>Sair</span></button></div>`;
  }
  function adminApp(anim, dir) {
    const view = { inicio: vInicio, agenda: vAgenda, cli: vCli, fin: vFin, cfg: vCfg, perfil: vPerfil }[V.sec]();
    const n = unread();
    const needSound = Som.enabled() && !Som.ready();
    return `<div class="p-app">
      <nav class="p-menu" aria-label="Menu do painel"><div class="p-menu-in">${menuItens()}</div></nav>
      <div class="p-cont">
        <header class="p-topo">
          <button type="button" class="btn-icone menu-btn" data-a="menu" aria-label="Abrir menu">${ic('menu', 20)}</button>
          <h1>${TITULOS[V.sec]}</h1>
          <div class="direita">
            <span class="ao-vivo ${V.live ? 'on' : ''}" id="aoVivo" title="Avisos em tempo real"><i></i>${V.live ? 'Ao vivo' : 'Conectando…'}</span>
            ${window.U.tema.botao('btn-icone')}
            <button type="button" class="btn-icone" id="sinoBtn" data-a="sino" aria-label="Avisos${n ? `, ${n} novos` : ''}" aria-expanded="${V.sino}">${ic('bell', 20)}${n ? `<span class="bolinha">${n > 9 ? '9+' : n}</span>` : ''}</button>
            <button type="button" class="p-user" data-a="sec" data-s="perfil"><div><b>${esc(S.barber.name)}</b><small>Barbeiro</small></div><span class="av" style="width:34px;height:34px;font-size:13px">${esc(initials(S.barber.name))}</span></button>
          </div>
        </header>
        <main class="p-main ${anim ? 'vista' : ''}" data-dir="${dir > 0 ? 'vai' : dir < 0 ? 'volta' : 'fica'}">
          ${needSound ? `<div class="faixa fina" data-t="info"><span class="f-ico">${ic('sound', 16)}</span><div><strong>Som dos avisos desligado</strong><p>Ligue para ouvir a campainha quando um cliente marcar.</p></div><button type="button" class="btn p" data-a="som-on">Ativar som</button></div>` : ''}
          ${view}
        </main>
      </div></div>`;
  }
  function vGaveta() {
    return `<div class="overlay" data-a="menu"></div><nav class="gaveta" aria-label="Menu do painel"><div class="p-menu-in">${menuItens()}</div></nav>`;
  }
  function timeAgo(at) {
    const m = Math.round((Date.now() - new Date(at).getTime()) / 60000);
    if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`;
    const h = Math.round(m / 60); if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24); return `há ${d} dia${d > 1 ? 's' : ''}`;
  }
  // Tipos de aviso: [cor, ícone, título]
  const AVISO = { novo: ['verde', 'cal', 'Novo agendamento'], cancelado: ['vermelho', 'x', 'Horário cancelado'], remarcado: ['azul', 'repeat', 'Mudou o horário'], espera: ['ouro', 'bell', 'Vaga da lista de espera'] };
  function rAviso(n, del) {
    const [k, i, t] = AVISO[n.type] || AVISO.novo;
    const de = n.type === 'remarcado' && n.info && n.info.from ? `${diaTxt(n.info.from.date)} ${n.info.from.time} → ` : '';
    const item = `<button type="button" class="aviso-i ${n.read ? '' : 'novo'}" data-k="${k}" data-a="ap" data-id="${n.appointmentId}"><span class="ico-k p">${ic(i, 17)}</span><div style="min-width:0"><b>${t}</b><small>${esc(n.clientName)} · ${de}${diaTxt(n.date)} às ${n.time}</small></div><time>${timeAgo(n.at)}</time></button>`;
    return del ? `<div class="aviso-l">${item}<button type="button" class="aviso-del" data-a="n-del" data-id="${n.id}" aria-label="Apagar este aviso" title="Apagar aviso">${ic('trash', 16)}</button></div>` : item;
  }
  function vSino() {
    const l = S.notifications;
    // Avisos em páginas: 6 por vez no celular, 8 no computador
    const pg = pagina(l, 'avisos', matchMedia('(max-width:560px)').matches ? 6 : 8, ' avisos');
    return `<div class="overlay limpo" data-a="sino"></div><div class="sino-p" role="dialog" aria-label="Avisos">
      <div class="cartao-topo"><h3>Avisos</h3><div class="bts"><button type="button" class="link" data-a="som-toggle">${ic(Som.enabled() ? 'sound' : 'mute', 16)}${Som.enabled() ? 'Som ligado' : 'Som desligado'}</button>${l.length ? `<button type="button" class="link" data-a="n-clear-ask">${ic('trash', 15)}Limpar</button>` : ''}</div></div>
      ${V.nClearAsk ? `<div class="faixa" data-t="erro"><span class="f-ico">${ic('trash', 16)}</span><div><strong>Apagar todos os avisos?</strong><p>Os agendamentos continuam na agenda.</p><div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn p verm" data-a="n-clear">Apagar</button><button type="button" class="btn p" data-a="n-clear-no">Voltar</button></div></div></div>` : ''}
      <div class="avisos-l">${l.length ? pg.itens.map((x) => rAviso(x, true)).join('') : '<div class="vazio" style="padding:18px 8px"><p>Quando um cliente marcar, mudar ou cancelar pelo site, o aviso aparece aqui.</p></div>'}</div>${pg.html}</div>`;
  }

  // ===== Início (sem valores em dinheiro: a tela pode ficar à vista dos clientes) =====
  function greet() { const h = Math.floor(nowMin() / 60); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
  function vInicio() {
    const st = S.settings; const nm = nowMin();
    const hoje = sortAp(live().filter((x) => x.date === TODAY));
    const aguard = hoje.filter((x) => x.status === 'agendado');
    const at = hoje.filter((x) => x.status === 'realizado').length;
    const prox = aguard.find((x) => A.toMin(x.time) + x.dur > nm);
    const depois = !prox && sortAp(S.appts.filter((x) => x.date > TODAY && x.status === 'agendado'))[0];
    const ms = TODAY.slice(0, 8) + '01';
    const faltasMes = S.appts.filter((x) => x.status === 'faltou' && x.date >= ms && x.date <= TODAY).length;
    const aberto = daySlots(TODAY).length > 0; const hh = A.dayHours(st, NOW.getDay());
    const daysLeft = Math.round((A.parse(st.bookTo) - NOW) / 864e5);
    const kpi = (k, i, n, t, sub, alvo) => `<button type="button" class="kpi" data-k="${k}" data-a="ir-ag" data-v="${alvo}"><div class="kpi-topo"><span class="ico-k">${ic(i, 22)}</span>${ic('right', 18)}</div><b>${n}</b><p>${t}</p><span class="sub">${sub}</span></button>`;
    let proxCard = '';
    if (prox) {
      const c = cById(prox.clientId); const em = A.toMin(prox.time) - nm;
      proxCard = `<button type="button" class="prox" data-a="ap" data-id="${prox.id}"><small>Próximo cliente</small><div class="linha"><span class="av">${esc(initials(c.name))}</span><div><b>${esc(c.name)}</b><span>${prox.time} · ${esc(prox.service)}</span></div></div><span class="em">${ic('clock', 14)}${em > 0 ? `Começa em ${em >= 60 ? `${Math.floor(em / 60)}h${em % 60 ? String(em % 60).padStart(2, '0') : ''}` : `${em} min`}` : 'Em atendimento'}</span></button>`;
    } else if (depois) {
      const c = cById(depois.clientId); const dd = Math.round((A.parse(depois.date) - NOW) / 864e5);
      proxCard = `<button type="button" class="prox livre" data-a="ap" data-id="${depois.id}"><small>Próximo cliente</small><div class="linha"><span class="av">${esc(initials(c.name))}</span><div><b>${esc(c.name)}</b><span>${cap(diaTxt(depois.date))} às ${depois.time}</span></div></div><span class="em">${ic('cal', 14)}${dd === 1 ? 'Amanhã' : `Daqui a ${dd} dias`}</span></button>`;
    }
    // Na lista de hoje ficam só os que faltam atender; atendidos e faltas ficam guardados numa linha
    const feitos = hoje.filter((x) => x.status !== 'agendado');
    const mostra = V.verFeitos ? hoje : aguard;
    let agoraFeito = false;
    const tl = mostra.map((x) => {
      const c = cById(x.clientId); const k = x.status === 'realizado' ? 'verde' : x.status === 'faltou' ? 'vermelho' : x === prox ? 'accent' : 'laranja';
      let pre = '';
      if (!agoraFeito && A.toMin(x.time) >= nm) { agoraFeito = true; pre = '<div class="agora-linha"><span>Agora</span><i></i><hr></div>'; }
      const pil = x.status === 'realizado' ? '<span class="pilula" data-k="verde">Atendido</span>' : x.status === 'faltou' ? '<span class="pilula" data-k="vermelho">Não veio</span>' : '';
      return `${pre}<div class="tl-item ${x === prox ? 'agora' : ''} ${x.status !== 'agendado' ? 'feito' : ''}" data-k="${k}"><div class="tl-h">${x.time}<small>${endOf(x.time, x.dur)}</small></div><div class="tl-linha"><i></i></div>
        <div class="tl-card" role="button" tabindex="0" data-a="ap" data-id="${x.id}"><div><b>${esc(x.forName || c.name)}</b>${x.forName ? `<span class="por">${ic('users', 12)}pedido de ${esc(first(c.name))}</span>` : ''}<small>${ic('scissors', 12)}${esc(x.service)} · ${tempo(x.dur)}</small>${origemTag(x)}${lembreteTag(x)}</div>${pil || `<div class="acoes"><button type="button" class="btn ok-soft p" data-a="st" data-id="${x.id}" data-s="realizado">${ic('check', 15)}Atendido</button><button type="button" class="btn verm p" data-a="st" data-id="${x.id}" data-s="faltou">${ic('x', 15)}Não veio</button></div>`}</div></div>`;
    }).join('') + (mostra.length && !agoraFeito && aberto && nm < A.toMin(hh.close) ? '<div class="agora-linha"><span>Agora</span><i></i><hr></div>' : '');
    const nAt = feitos.filter((x) => x.status === 'realizado').length; const nFal = feitos.length - nAt;
    const linhaFeitos = feitos.length ? `<button type="button" class="tl-feitos" data-a="ver-feitos" aria-expanded="${!!V.verFeitos}"><span class="ico-k p" data-k="verde">${ic('check', 15)}</span><span>${nAt ? `<b>${nAt}</b> atendido${nAt > 1 ? 's' : ''}` : ''}${nAt && nFal ? ' · ' : ''}${nFal ? `<b>${nFal}</b> não ${nFal > 1 ? 'vieram' : 'veio'}` : ''}</span><span class="link">${V.verFeitos ? 'Esconder' : 'Mostrar'}</span></button>` : '';
    const resumo = hoje.length ? `Hoje você tem <b>${hoje.length} atendimento${hoje.length > 1 ? 's' : ''}</b>. ${aguard.length ? `Ainda falta${aguard.length > 1 ? 'm' : ''} <b>${aguard.length}</b>.` : 'Todos já foram atendidos.'}`
      : aberto ? 'Ninguém marcado para hoje ainda. Os horários livres já aparecem no site.' : `Hoje a barbearia está fechada${blockedOf(TODAY) ? ` (${esc(blockedOf(TODAY).why || 'folga')})` : ''}. Bom descanso!`;
    const waFaixa = st.remindOn && !waOn() && S.whats && S.whats.state !== 'conectando'
      ? `<div class="faixa" data-t="aviso"><span class="f-ico">${ic('whats', 18)}</span><div><strong>Os lembretes no WhatsApp estão parados</strong><p>O WhatsApp dos lembretes está desconectado. Conecte de novo para os clientes voltarem a receber o aviso.</p></div><button type="button" class="btn p" data-a="ir-wa">Conectar</button></div>` : '';
    return `${waFaixa}${daysLeft <= 10 ? `<div class="faixa" data-t="aviso"><span class="f-ico">${ic('alert', 18)}</span><div><strong>${daysLeft < 0 ? 'A agenda online está fechada' : `A agenda online fecha em ${shortDate(st.bookTo)}`}</strong><p>${daysLeft < 0 ? 'Nenhum cliente consegue marcar pelo site agora.' : 'Depois dessa data ninguém consegue marcar pelo site.'}</p></div><button type="button" class="btn p" data-a="ir-cfg">Abrir mais datas</button></div>` : ''}
    <section class="hero"><div><small>${cap(longDate(TODAY))}</small><h2>${greet()}, ${esc(first(S.barber.name))}.</h2><p>${resumo}</p>
      <div class="acoes-hero"><button type="button" class="btn-claro" data-a="novo">${ic('plus', 18)}<span class="so-pc">Novo agendamento</span><span class="so-cel">Agendar</span></button><button type="button" class="btn-vidro" data-a="ir-ag" data-v="hoje">${ic('cal', 18)}Ver agenda</button></div></div>${proxCard}</section>
    <div class="kpis">
      ${kpi('neutro', 'cal', hoje.length, 'Hoje', aberto ? `Entre ${hh.open} e ${hh.close}` : 'Hoje está fechado', 'hoje')}
      ${kpi('neutro', 'clock', aguard.length, 'Aguardando', prox ? `Próximo às ${prox.time}` : 'Ninguém na fila', 'hoje')}
      ${kpi('neutro', 'userok', at, 'Atendidos', 'Hoje, até agora', 'realizados')}
      ${kpi('vermelho', 'userx', faltasMes, 'Faltas no mês', 'Clientes que não vieram', 'faltas')}
    </div>
    <div class="duas-col">
      <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('list', 17)}</span>Agenda de hoje</h3><button type="button" class="link" data-a="ir-ag" data-v="hoje">Ver tudo${ic('right', 16)}</button></div>
        ${linhaFeitos}<div class="tl">${tl || (aguard.length === 0 && hoje.length ? `<div class="vazio" style="padding:18px 10px"><span class="ico-k" data-k="verde">${ic('check', 24)}</span><h4>Todos de hoje já foram atendidos</h4><p>${depois ? `O próximo é ${esc(first(cById(depois.clientId).name))}, ${diaTxt(depois.date)} às ${depois.time}.` : 'Bom trabalho!'}</p></div>` : '') || `<div class="vazio"><span class="ico-k" data-k="${aberto ? 'verde' : 'cinza'}">${ic(aberto ? 'cal' : 'coffee', 26)}</span><h4>${aberto ? 'Nenhum atendimento hoje' : 'Hoje é dia de folga'}</h4><p>${aberto ? 'Quando alguém marcar, aparece aqui na hora.' : depois ? `O próximo cliente é ${esc(first(cById(depois.clientId).name))}, ${diaTxt(depois.date)} às ${depois.time}.` : 'Nenhum cliente marcado nos próximos dias.'}</p></div>`}</div></section>
      <div class="col">
        <section class="cartao acoes-ini"><div class="cartao-topo"><h3><span class="ico-k p">${ic('spark', 17)}</span>Ações rápidas</h3></div>
          <div class="acoes-rapidas">
            <button type="button" class="acao-rapida" data-a="novo"><span class="ico-k">${ic('plus')}</span><span>Novo agendamento<small>Encaixe ou cliente de balcão</small></span></button>
            <button type="button" class="acao-rapida" data-a="ir-folga"><span class="ico-k">${ic('ban')}</span><span>Bloquear um dia<small>Folga ou feriado</small></span></button>
            <button type="button" class="acao-rapida" data-a="ir-desp"><span class="ico-k">${ic('receipt')}</span><span>Lançar despesa<small>Produtos, contas</small></span></button>
            <button type="button" class="acao-rapida" data-a="ir-sumidos"><span class="ico-k">${ic('users')}</span><span>Clientes sumidos<small>Chame de volta</small></span></button>
          </div></section>
        <section class="cartao avisos-ini"><div class="cartao-topo"><h3><span class="ico-k p">${ic('bell', 17)}</span>Avisos recentes</h3>${S.notifications.length > 3 ? '<button type="button" class="link" data-a="sino">Ver todos</button>' : ''}</div>
          <div class="avisos-l">${S.notifications.slice(0, 3).map((x) => rAviso(x)).join('') || '<div class="muted" style="font-size:13.5px">Quando um cliente marcar ou cancelar pelo site, o aviso aparece aqui.</div>'}</div></section>
      </div>
    </div>`;
  }

  // ----- Lista de espera -----
  const PER_TXT = { qualquer: 'Qualquer horário', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
  const esperaVivos = () => (S.espera || []).filter((e) => e.date >= TODAY).sort((p, q) => p.date.localeCompare(q.date) || new Date(p.at) - new Date(q.at));
  /** Selo pequeno no card: veio da lista de espera ou o cliente mudou o horário. */
  const origemTag = (x) => (x.status !== 'agendado' ? '' : x.origin === 'espera' ? `<span class="origem" data-k="ouro">${ic('bell', 12)}Da lista de espera</span>`
    : x.movedFrom ? `<span class="origem" data-k="azul">${ic('repeat', 12)}Mudou de ${x.movedFrom.slice(0, 10) === x.date ? '' : `${shortDate(x.movedFrom.slice(0, 10))} `}${x.movedFrom.slice(11, 16)}</span>` : '');
  function vEspera() {
    const l = esperaVivos();
    if (!l.length) return `<div class="cartao"><div class="vazio"><span class="ico-k" data-k="ouro">${ic('bell', 26)}</span><h4>Ninguém na lista de espera</h4><p>${S.settings.waitOn ? 'Quando um dia lotar, o cliente pode entrar na fila pelo site. Se alguém cancelar, o sistema marca o primeiro da fila e avisa no WhatsApp.' : 'A lista de espera está desligada. Ligue em Configurações.'}</p></div></div>`;
    const grupos = []; l.forEach((e) => { const g = grupos[grupos.length - 1]; if (g && g.date === e.date) g.l.push(e); else grupos.push({ date: e.date, l: [e] }); });
    const waOk = waOn();
    return `${!waOk ? `<div class="faixa" data-t="aviso"><span class="f-ico">${ic('whats', 18)}</span><div><strong>O WhatsApp dos lembretes está desconectado</strong><p>Sem ele a fila fica parada: ninguém ganha a vaga sozinho até você conectar de novo.</p></div><button type="button" class="btn p" data-a="ir-wa">Conectar</button></div>` : ''}
      <div class="esp-dias">${grupos.map((g) => { const d = A.parse(g.date); return `<section class="ag-col esp-col"><header class="ag-col-topo"><div class="ag-col-cal"><small>${DOW[d.getDay()]}</small><b>${d.getDate()}</b></div><div class="tx"><h4>${g.date === TODAY ? 'Hoje' : g.date === TOMORROW ? 'Amanhã' : cap(DOWL[d.getDay()])}</h4><p>${d.getDate()} de ${MESES[d.getMonth()]} · ${freeCount(g.date) ? `${freeCount(g.date)} vaga${freeCount(g.date) > 1 ? 's' : ''} livre${freeCount(g.date) > 1 ? 's' : ''}` : 'lotado'}</p></div><span class="qtd">${g.l.length} na fila</span></header>
        <div class="ag-col-corpo">${g.l.map((e, i) => { const c = cById(e.clientId); const it = e.items || []; return `<div class="esp-i"><span class="pos">${i + 1}º</span>
          <button type="button" class="quem" data-a="cli" data-id="${c.id}">${avk(c)}<div><b>${esc(c.name)}</b><small>${ic('clock', 12)}${PER_TXT[e.period] || 'Qualquer horário'} · entrou ${timeAgo(e.at)}</small></div></button>
          <div class="det"><span class="tag">${ic('scissors', 13)}${esc(it.map((x) => x.name).join(' + '))} · ${tempo(e.dur)}</span><b class="num">${money(it.reduce((s2, x) => s2 + Number(x.price || 0), 0))}</b></div>
          ${V.espDel === e.id ? `<div class="confirma"><span>Tirar ${esc(first(c.name))} da fila?</span><div><button type="button" class="btn p sim" data-a="esp-del" data-id="${e.id}">Tirar</button><button type="button" class="btn p" data-a="esp-del-no">Voltar</button></div></div>`
            : `<div class="acoes">${c.phone ? `<a class="btn p" href="${waLink(c.phone, `Olá, ${first(c.name)}! Aqui é da ${S.settings.shopName}. Vi que você está na lista de espera de ${diaTxt(e.date)}.`)}" target="_blank" rel="noopener">${ic('whats', 15)}WhatsApp</a>` : ''}<button type="button" class="btn p" data-a="esp-del-ask" data-id="${e.id}">${ic('x', 15)}Tirar da fila</button></div>`}</div>`; }).join('')}</div></section>`; }).join('')}</div>`;
  }
  function cartaoEspera(d) {
    const ok = waOn(); const st = S.settings; const ex = S.services[0] || { name: 'Corte', price: 40, dur: 30 };
    const txt = A.esperaText({ nome: S.barber.name || 'João Silva', dia: cap(longDate(TOMORROW)), hora: `15:00 às ${A.fromMin(900 + ex.dur)}`, servico: ex.name, valor: money(ex.price), barbearia: d.shopName || st.shopName });
    return `<section class="cartao" id="cartaoEspera"><div class="cartao-topo"><h3><span class="ico-k p">${ic('bell', 17)}</span>Lista de espera</h3><span class="pilula" data-k="${d.waitOn && ok ? 'verde' : d.waitOn ? 'laranja' : 'cinza'}">${d.waitOn ? (ok ? 'Ligada' : 'Parada: WhatsApp desconectado') : 'Desligada'}</span></div>
      <div class="form-g">
        <div class="wa-liga"><button type="button" class="chave ${d.waitOn ? 'on' : ''}" data-a="esp-liga" aria-pressed="${!!d.waitOn}" aria-label="Lista de espera no site"></button><div><b>Deixar o cliente entrar na fila</b><small>${d.waitOn ? 'Quando um dia lota, aparece "Entrar na lista de espera" no site.' : 'Desligada. Dia lotado só mostra outros dias com vaga.'}</small></div></div>
        ${d.waitOn ? `<div class="esp-passos"><div><span>1</span><p>Dia lotado: o cliente entra na fila pelo site, dizendo o período e os serviços.</p></div><div><span>2</span><p>Alguém cancela ou muda o horário: o sistema marca a vaga para o <b>primeiro da fila</b> em que o serviço cabe.</p></div><div><span>3</span><p>Ele recebe a mensagem abaixo pelo WhatsApp dos lembretes e você recebe um aviso no sino.</p></div></div>
        <div class="campo"><label for="cfg-espmin">Só passa a vaga se faltar pelo menos</label><div class="entrada"><select id="cfg-espmin" data-d="waitMin" data-num="1">${[[30, '30 minutos para o horário'], [60, '1 hora para o horário'], [120, '2 horas para o horário'], [180, '3 horas para o horário']].map(([v, l]) => `<option value="${v}" ${Number(d.waitMin) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><span class="ajuda">Se vagar mais em cima da hora, o horário fica livre no site para quem quiser pegar.</span></div>
        ${!ok ? `<div class="faixa fina" data-t="aviso"><span class="f-ico">${ic('whats', 15)}</span><div><strong>Precisa do WhatsApp dos lembretes conectado</strong><p>Sem ele ninguém ficaria sabendo do horário, então a fila não anda e o site esconde a lista de espera.</p></div></div>` : ''}
        <div class="campo"><span class="lab">Mensagem que o cliente recebe</span><div class="wa-balao"><p>${esc(txt)}</p><small>${A.fromMin(nowMin())} ✓✓</small></div></div>` : ''}
      </div></section>`;
  }

  // ===== Agenda =====
  function listaAgenda(ab) {
    if (ab === 'hoje') return sortAp(S.appts.filter((x) => x.date === TODAY && x.status === 'agendado'));
    if (ab === 'amanha') return sortAp(S.appts.filter((x) => x.date === TOMORROW && x.status === 'agendado'));
    if (ab === 'proximos') return sortAp(S.appts.filter((x) => x.date > TOMORROW && x.status === 'agendado'));
    if (ab === 'realizados') return sortAp(S.appts.filter((x) => x.status === 'realizado')).reverse();
    if (ab === 'faltas') return sortAp(S.appts.filter((x) => x.status === 'faltou')).reverse();
    if (ab === 'espera') return esperaVivos();
    return sortAp(live().filter((x) => x.date === V.agDia));
  }
  function vAgenda() {
    const abas = [['hoje', 'Hoje', 'azul'], ['amanha', 'Amanhã', 'roxo'], ['proximos', 'Próximos', 'ciano']];
    const filtros = [['realizados', 'Realizados', 'verde'], ['faltas', 'Não compareceu', 'vermelho'], ...(S.settings.waitOn || esperaVivos().length ? [['espera', 'Lista de espera', 'ouro']] : [])];
    const chip = ([k, r, c]) => `<button type="button" class="chip ${V.vista === 'lista' && V.ab === k ? 'on' : ''}" data-k="${c}" data-a="ag-ab" data-v="${k}">${r}<b>${listaAgenda(k).length}</b></button>`;
    let corpo;
    if (V.vista === 'mes') corpo = vMes();
    else if (V.ab === 'espera') corpo = vEspera();
    else {
      const lista = listaAgenda(V.ab); const porDia = !['hoje', 'amanha', 'dia'].includes(V.ab);
      const grupos = []; lista.forEach((x) => { const g = grupos[grupos.length - 1]; if (g && g.date === x.date) g.l.push(x); else grupos.push({ date: x.date, l: [x] }); });
      const pg = porDia ? pagina(grupos, 'ag', 7, ' dias') : pagina(lista, 'ag'); const html = pg.html;
      const itens = porDia ? pg.itens.flatMap((g) => g.l) : pg.itens;
      const nEsp = V.ab === 'dia' ? esperaVivos().filter((e) => e.date === V.agDia).length : 0;
      const titulo = V.ab === 'dia' ? `<div class="faixa" data-t="info"><span class="f-ico">${ic('cal', 18)}</span><div><strong>${cap(longDate(V.agDia))}</strong><p>${lista.length ? `${lista.length} atendimento${lista.length > 1 ? 's' : ''} neste dia.` : !daySlots(V.agDia).length ? 'A barbearia está fechada neste dia.' : 'Nenhum agendamento neste dia ainda.'}${nEsp ? ` <b>${nEsp} na lista de espera.</b>` : ''}</p></div>${nEsp ? `<button type="button" class="btn p" data-a="ag-ab" data-v="espera">${ic('bell', 15)}Ver fila</button>` : ''}<button type="button" class="btn p" data-a="vista" data-v="mes">${ic('left', 15)}Voltar ao mês</button></div>` : '';
      const col = (g, unico) => { const d = A.parse(g.date); const n = g.l.length; return `<section class="ag-col ${unico ? 'unico' : ''} ${g.date === TODAY ? 'hoje' : ''}"><header class="ag-col-topo"><div class="ag-col-cal"><small>${DOW[d.getDay()]}</small><b>${d.getDate()}</b></div><div class="tx"><h4>${g.date === TODAY ? 'Hoje' : g.date === TOMORROW ? 'Amanhã' : cap(DOWL[d.getDay()])}</h4><p>${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() !== A.parse(TODAY).getFullYear() ? ' de ' + d.getFullYear() : ''}</p></div><span class="qtd">${n} ${n === 1 ? 'horário' : 'horários'}</span></header><div class="ag-col-corpo">${g.l.map(agCard).join('')}</div></section>`; };
      const dias = porDia ? pg.itens : itens.length ? [{ date: itens[0].date, l: itens }] : [];
      const cards = !porDia ? dias.map((g) => col(g, true)).join('')
        : `<div class="ag-cols-topo"><small>${dias.length} ${dias.length === 1 ? 'dia' : 'dias'} com horário marcado<span class="ag-cols-dica">· arraste para o lado ${ic('right', 14)}</span></small><div class="ag-cols-setas"><button type="button" data-a="ag-rola" data-v="-1" aria-label="Dias anteriores">${ic('left', 18)}</button><button type="button" data-a="ag-rola" data-v="1" aria-label="Próximos dias">${ic('right', 18)}</button></div></div><div class="ag-cols" id="agCols">${dias.map((g) => col(g, false)).join('')}</div>`;
      const vazioTxt = V.ab === 'hoje' ? (daySlots(TODAY).length ? (S.appts.some((x) => x.date === TODAY && x.status === 'realizado') ? 'Todos os clientes de hoje já foram atendidos.' : 'Ninguém marcado para hoje ainda.') : 'Hoje a barbearia está fechada.')
        : V.ab === 'amanha' && !daySlots(TOMORROW).length ? 'Amanhã a barbearia está fechada.' : 'Nenhum agendamento nesta lista.';
      corpo = titulo + (itens.length ? `${cards}${html}` : V.ab === 'dia' ? '' : `<div class="cartao"><div class="vazio"><span class="ico-k" data-k="verde">${ic('check', 26)}</span><h4>Nada por aqui</h4><p>${vazioTxt}</p></div></div>`);
    }
    return `<div class="barra-filtros">
        <div class="esq"><div class="chips">${abas.map(chip).join('')}<span class="divisor-v"></span>${filtros.map(chip).join('')}</div></div>
        <div class="dir"><div class="seg"><button type="button" class="${V.vista === 'lista' ? 'on' : ''}" data-a="vista" data-v="lista">${ic('list', 16)}Lista</button><button type="button" class="${V.vista === 'mes' ? 'on' : ''}" data-a="vista" data-v="mes">${ic('cal', 16)}Mês</button></div>
        <button type="button" class="btn pri" data-a="novo">${ic('plus', 18)}Novo</button></div>
      </div>${corpo}`;
  }
  function agCard(x) {
    const c = cById(x.clientId);
    const pil = x.status === 'realizado' ? '<span class="pilula" data-k="verde">Atendido</span>' : x.status === 'faltou' ? '<span class="pilula" data-k="vermelho">Não veio</span>'
      : x.status === 'cancelado' ? '<span class="pilula" data-k="cinza">Cancelado</span>' : x.date <= TODAY ? '<span class="pilula viva" data-k="laranja">Aguardando</span>' : '<span class="pilula" data-k="azul">Confirmado</span>';
    let acoes = '';
    if (x.status === 'agendado') {
      if (V.cancel === x.id) acoes = `<div class="confirma"><span>${ic('alert', 18)}Cancelar o horário de ${esc(first(c.name))}? A vaga fica livre no site.</span><div><button type="button" class="btn p sim" data-a="st" data-id="${x.id}" data-s="cancelado">Sim, cancelar</button><button type="button" class="btn p" data-a="cancel-no">Voltar</button></div></div>`;
      else if (x.date <= TODAY) acoes = `<div class="acoes"><button type="button" class="btn ok-soft p" data-a="st" data-id="${x.id}" data-s="realizado">${ic('check', 15)}Atendido</button><button type="button" class="btn verm p" data-a="st" data-id="${x.id}" data-s="faltou">${ic('x', 15)}Não veio</button></div>`;
      else acoes = `<div class="acoes">${c.phone ? `<a class="btn p" href="${waLink(c.phone, waMsg(x))}" target="_blank" rel="noopener">${ic('whats', 15)}WhatsApp</a>` : ''}<button type="button" class="btn verm p" data-a="cancel-ask" data-id="${x.id}">${ic('x', 15)}Cancelar</button></div>`;
    }
    return `<div class="ag" role="button" tabindex="0" data-a="ap" data-id="${x.id}" aria-label="Ver detalhes do horário de ${esc(x.forName || c.name)} às ${x.time}"><div class="topo"><span class="hr">${ic('clock', 15)}${x.time} – ${endOf(x.time, x.dur)}</span>${pil}</div>
      <div class="quem">${x.forName ? `<span class="av-k">${esc(initials(x.forName))}</span>` : avk(c)}<div><b>${esc(x.forName || c.name)}</b><small>${x.forName ? `${ic('users', 13)}pedido de ${esc(first(c.name))}` : `${ic('whats', 13)}${maskPhone(c.phone) || 'sem telefone'}`}</small></div></div>
      <div class="det"><span class="tag">${svcIcon(x.service).replace('<svg', '<svg width="14" height="14"')}${esc(x.service)}</span><b class="num">${money(x.price)}</b></div>${origemTag(x)}${lembreteTag(x)}${acoes}</div>`;
  }
  function vMes() {
    if (!V.calMonth) V.calMonth = TODAY.slice(0, 8) + '01';
    const m = A.parse(V.calMonth); const prim = new Date(m.getFullYear(), m.getMonth(), 1); const nd = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    let cells = ''; for (let i = 0; i < prim.getDay(); i++) cells += '<div class="d vazio" aria-hidden="true"></div>';
    for (let d = 1; d <= nd; d++) {
      const ds = A.iso(new Date(m.getFullYear(), m.getMonth(), d)); const tot = daySlots(ds).length; const n = live().filter((x) => x.date === ds).length;
      if (!tot) { const b = blockedOf(ds); cells += `<button type="button" class="d fech ${ds === TODAY ? 'hoje' : ''}" data-a="ver-dia" data-v="${ds}"><span class="n">${d}</span><span class="q">${b ? esc(b.why || 'Folga') : 'Fechado'}</span>${n ? `<span class="q" style="color:var(--laranja)">${n} marcado${n > 1 ? 's' : ''}</span>` : ''}</button>`; continue; }
      const oc = Math.min(1, busy(ds).size / tot); const k = oc >= 0.85 ? 'vermelho' : oc >= 0.5 ? 'laranja' : 'verde';
      cells += `<button type="button" class="d ${ds === TODAY ? 'hoje' : ''} ${ds < TODAY ? 'passou' : ''}" data-k="${k}" data-a="ver-dia" data-v="${ds}"><span class="n">${d}</span><span class="q">${n} ${n === 1 ? 'cliente' : 'clientes'}</span><span class="barra"><i style="width:${Math.round(oc * 100)}%"></i></span></button>`;
    }
    return `<section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('cal', 17)}</span>${cap(MESES[m.getMonth()])} de ${m.getFullYear()}</h3>
      <div class="legenda"><span data-k="verde"><i></i>Tranquilo</span><span data-k="laranja"><i></i>Movimentado</span><span data-k="vermelho"><i></i>Quase cheio</span></div>
      <div class="mes-nav"><button type="button" class="btn-icone" data-a="mes-n" data-n="-1" aria-label="Mês anterior">${ic('left', 16)}</button><button type="button" class="btn p" data-a="mes-n" data-n="0">Hoje</button><button type="button" class="btn-icone" data-a="mes-n" data-n="1" aria-label="Próximo mês">${ic('right', 16)}</button></div></div>
      <div class="mes">${DOW.map((d) => `<div class="dw">${d}</div>`).join('')}${cells}</div></section>`;
  }

  // ===== Clientes =====
  // Fiel = mais de 10 atendimentos E veio em cada um dos últimos 3 meses fechados
  // (o mês atual não entra porque ainda está correndo). Quem só vem "de vez em quando",
  // mesmo com muitas visitas no total, fica como Cliente.
  const FIEL_VISITAS = 10, FIEL_MESES = 3;
  function mesesFiel() {
    const d = A.parse(TODAY);
    return Array.from({ length: FIEL_MESES }, (_, i) => A.iso(new Date(d.getFullYear(), d.getMonth() - FIEL_MESES + i, 1)).slice(0, 7));
  }
  function clientStats() {
    const ms = TODAY.slice(0, 8) + '01'; const mf = mesesFiel();
    const by = {}; for (const x of S.appts) (by[x.clientId] = by[x.clientId] || []).push(x);
    const arr = S.clients.map((c) => {
      const ap = by[c.id] || []; const done = ap.filter((x) => x.status === 'realizado');
      const datas = done.map((x) => x.date).sort();
      const spent = done.reduce((s, x) => s + x.price, 0);
      const cont = {}; done.forEach((x) => itensDe(x).forEach((it) => { cont[it.name] = (cont[it.name] || 0) + 1; }));
      const fav = Object.entries(cont).sort((p, q) => q[1] - p[1])[0];
      const cada = datas.length >= 2 ? Math.max(1, Math.round((A.parse(datas[datas.length - 1]) - A.parse(datas[0])) / 864e5 / (datas.length - 1))) : 0;
      return {
        c, visits: done.length, spent, ticket: done.length ? spent / done.length : 0, last: datas[datas.length - 1] || null, cada, fav: fav ? fav[0] : '',
        next: ap.filter((x) => x.status === 'agendado' && x.date >= TODAY).map((x) => x.date).sort()[0] || null,
        faltas: ap.filter((x) => x.status === 'faltou').length, thisMonth: done.some((x) => x.date >= ms),
        fiel: done.length > FIEL_VISITAS && mf.every((m) => datas.some((d) => d.startsWith(m))),
      };
    });
    const top = arr.filter((x) => x.spent > 0).sort((p, q) => q.spent - p.spent).slice(0, 5);
    const posGasto = {}; arr.filter((x) => x.spent > 0).sort((p, q) => q.spent - p.spent).slice(0, 3).forEach((x, i) => { posGasto[x.c.id] = i + 1; });
    arr.forEach((x) => {
      x.pos = posGasto[x.c.id] || 0;
      // Nível principal (um só, para o card ficar limpo)
      x.nivel = x.c.blocked ? ['vermelho', 'ban', 'Bloqueado'] : top.includes(x) ? ['ouro', 'crown', 'VIP'] : x.fiel ? ['verde', 'repeat', 'Fiel'] : sumido(x) ? ['laranja', 'clock', 'Sumido'] : x.visits <= 1 ? ['azul', 'spark', 'Novo'] : ['cinza', 'user', 'Cliente'];
      const t = [];
      if (sumido(x) && x.nivel[2] !== 'Sumido') t.push(['laranja', 'Sumido no mês']);
      if (famDe(x.c)) t.push(['ouro', `Família · ${x.c.perDay} por dia`]);
      if (x.faltas >= 2) t.push(['vermelho', `${x.faltas} faltas`]);
      if (x.next) t.push(['cinza', `Volta ${shortDate(x.next)}`]);
      x.tags = t;
    });
    return { arr, top };
  }
  const sumido = (x) => !x.thisMonth && x.visits > 0 && !x.next;
  const ORD = {
    nome: ['Nome (A a Z)', (p, q) => p.c.name.localeCompare(q.c.name)],
    gasto: ['Quem mais gasta', (p, q) => q.spent - p.spent],
    visitas: ['Mais visitas', (p, q) => q.visits - p.visits || q.spent - p.spent],
    recente: ['Veio por último', (p, q) => (q.last || '').localeCompare(p.last || '')],
    sumido: ['Mais tempo sem vir', (p, q) => (p.last || '9').localeCompare(q.last || '9')],
  };
  const FILTROS = [
    ['todos', 'Todos', 'users', () => true],
    ['vip', 'VIP', 'crown', (x, top) => top.includes(x)],
    ['fieis', 'Fiéis', 'repeat', (x) => x.fiel],
    ['novos', 'Novos', 'spark', (x) => x.visits <= 1 && !x.c.blocked],
    ['sumidos', 'Sumidos no mês', 'clock', sumido],
    ['familia', 'Família', 'users', (x) => famDe(x.c) > 0],
    ['bloq', 'Bloqueados', 'ban', (x) => x.c.blocked],
  ];
  function listaClientes() {
    const { arr, top } = clientStats();
    const f = FILTROS.find((y) => y[0] === V.cliF) || FILTROS[0];
    let l = arr.filter((x) => f[3](x, top));
    const ord = V.cliF === 'sumidos' && V.cliOrd === 'nome' ? 'sumido' : V.cliOrd;
    l = l.slice().sort(ORD[ord] ? ORD[ord][1] : ORD.nome[1]);
    const q = norm(V.cliQ.trim()); const qd = digits(q);
    if (q) l = l.filter((x) => norm(x.c.name).includes(q) || (qd && x.c.phone.includes(qd)));
    return { l, arr, top };
  }

  // ----- Ranking: pódio com 1º, 2º e 3º lugar -----
  const RK = { gasto: ['Quem mais gasta', 'wallet'], freq: ['Mais frequentes', 'repeat'], sumidos: ['Quem sumiu', 'clock'] };
  const RK_MAX = 5; // o ranking mostra só os 5 primeiros (pódio + 4º e 5º)
  const RK_PER = { mes: 'Este mês', '3m': '3 meses', tudo: 'Desde sempre' };
  function rankDados() {
    const ini = V.rkPer === 'mes' ? TODAY.slice(0, 8) + '01' : V.rkPer === '3m' ? A.iso(A.addDays(NOW, -90)) : '0000';
    const por = {};
    S.appts.filter((x) => x.status === 'realizado' && x.date >= ini && x.date <= TODAY).forEach((x) => {
      const p = (por[x.clientId] = por[x.clientId] || { c: cById(x.clientId), n: 0, val: 0, last: '' });
      p.n++; p.val += x.price; if (x.date > p.last) p.last = x.date;
    });
    const l = Object.values(por).filter((p) => p.c.id !== '0');
    return V.rk === 'freq' ? l.sort((p, q) => q.n - p.n || q.val - p.val) : l.sort((p, q) => q.val - p.val || q.n - p.n);
  }
  function vRank() {
    const tabs = `<div class="rk-tabs" role="tablist">${Object.entries(RK).map(([k, [r, i]]) => `<button type="button" role="tab" aria-selected="${V.rk === k}" class="${V.rk === k ? 'on' : ''}" data-a="rk" data-v="${k}">${ic(i, 16)}${r}</button>`).join('')}</div>`;
    const per = V.rk === 'sumidos' ? '' : `<div class="rk-per">${Object.entries(RK_PER).map(([k, r]) => `<button type="button" class="${V.rkPer === k ? 'on' : ''}" data-a="rk-per" data-v="${k}">${r}</button>`).join('')}</div>`;
    let corpo;
    if (V.rk === 'sumidos') {
      const { arr } = clientStats();
      const l = arr.filter(sumido).sort(ORD.sumido[1]);
      corpo = l.length ? `<div class="rk-sumidos">${l.slice(0, RK_MAX).map((x, i) => {
        const d = diasDesde(x.last); const atraso = x.cada ? d - x.cada : 0;
        const msg = `Olá, ${first(x.c.name)}! Aqui é da ${S.settings.shopName}. Faz um tempinho que você não aparece. Bora dar aquele trato? É só marcar pelo nosso site.`;
        return `<div class="rk-sum ${i === 0 ? 'pior' : ''}"><button type="button" class="rk-sum-q" data-a="cli" data-id="${x.c.id}">${avk(x.c, 42)}<div><b>${esc(x.c.name)}</b><small>${x.visits} visita${x.visits > 1 ? 's' : ''} · ${esc(x.fav || 'Corte')}</small></div></button>
          <div class="rk-dias"><b class="num">${d}</b><span>dias sem vir</span></div>
          <p>${x.cada ? (atraso > 0 ? `Costumava vir a cada <b>${x.cada} dias</b>. Está <b>${atraso} dias</b> atrasado.` : `Costuma vir a cada <b>${x.cada} dias</b>.`) : `Veio só uma vez, em ${shortDate(x.last)}.`}</p>
          ${x.c.phone ? `<a class="btn p" href="${waLink(x.c.phone, msg)}" target="_blank" rel="noopener">${ic('whats', 15)}Chamar de volta</a>` : ''}</div>`;
      }).join('')}</div>${l.length > RK_MAX ? `<button type="button" class="link rk-mais" data-a="cli-f" data-v="sumidos" data-rola="1">Ver os ${l.length} sumidos${ic('right', 15)}</button>` : ''}`
        : `<div class="rk-vazio">${ic('check', 22)}<b>Ninguém sumido</b><span>Todo mundo que costuma vir já voltou este mês ou tem horário marcado.</span></div>`;
    } else {
      const l = rankDados();
      const val = (p) => (V.rk === 'freq' ? `${p.n} ${p.n === 1 ? 'visita' : 'visitas'}` : money0(p.val));
      const sub = (p) => (V.rk === 'freq' ? `${money0(p.val)} no total` : `${p.n} ${p.n === 1 ? 'visita' : 'visitas'}`);
      const lugar = (p, pos) => !p ? `<div class="pd vazio pd-${pos}"><div class="pd-base"><span>${pos}º</span></div></div>` : `<button type="button" class="pd pd-${pos}" data-a="cli" data-id="${p.c.id}" style="--d:${[0, 0.25, 0.1, 0.4][pos]}s">
          ${pos === 1 ? `<span class="pd-coroa">${ic('crown', 26)}</span>` : ''}
          <span class="pd-av">${esc(initials(p.c.name))}<i>${pos}</i></span>
          <b class="pd-nome">${esc(p.c.name)}</b><span class="pd-val num">${val(p)}</span><small>${sub(p)}</small>
          <div class="pd-base"><span>${pos}º</span></div></button>`;
      const resto = l.slice(3, RK_MAX); const max = l[0] ? (V.rk === 'freq' ? l[0].n : l[0].val) : 1;
      corpo = l.length ? `<div class="podio">${lugar(l[1], 2)}${lugar(l[0], 1)}${lugar(l[2], 3)}</div>
        ${resto.length ? `<div class="rk-lista">${resto.map((p, i) => `<button type="button" class="rk-l" data-a="cli" data-id="${p.c.id}"><span class="n">${i + 4}º</span>${avk(p.c, 34)}<b>${esc(p.c.name)}</b><span class="barra"><i style="width:${((V.rk === 'freq' ? p.n : p.val) / max) * 100}%"></i></span><span class="v num">${val(p)}</span></button>`).join('')}</div>` : ''}`
        : `<div class="rk-vazio">${ic('star', 22)}<b>Ninguém no ranking ainda</b><span>Quando você marcar atendimentos como atendidos, o pódio aparece aqui.</span></div>`;
    }
    return `<section class="rk-hero">
      <div class="rk-topo"><div><small>Ranking dos clientes</small><h2>${V.rk === 'sumidos' ? 'Chame de volta quem sumiu' : V.rk === 'freq' ? 'Quem mais aparece por aqui' : 'Quem mais movimenta o caixa'}</h2></div>${per}</div>
      ${tabs}${corpo}</section>`;
  }

  function vCli() {
    const { arr, top } = listaClientes();
    const n = (f) => arr.filter((x) => f[3](x, top)).length;
    return `${vRank()}
      <section class="cli-sec" id="cliSec"><div class="cli-sec-topo"><h3>Todos os clientes</h3><span class="muted" id="cliCont"></span></div>
      <div class="cli-filtros">
        <div class="entrada busca">${ic('search', 18)}<input id="cli-q" data-in="cli-q" placeholder="Buscar por nome ou WhatsApp" value="${esc(V.cliQ)}" aria-label="Buscar cliente">${V.cliQ ? `<button type="button" class="olho" data-a="cli-q-x" aria-label="Limpar busca">${ic('x', 16)}</button>` : ''}</div>
        <div class="entrada ordem">${ic('sort', 17)}<select data-ch="cli-ord" aria-label="Ordenar">${Object.entries(ORD).map(([k, [r]]) => `<option value="${k}" ${V.cliOrd === k ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      </div>
      <div class="cli-chips">${FILTROS.map((f) => `<button type="button" class="cchip ${V.cliF === f[0] ? 'on' : ''}" data-a="cli-f" data-v="${f[0]}">${ic(f[2], 15)}${f[1]}<b>${n(f)}</b></button>`).join('')}</div>
      ${V.cliF === 'fieis' ? regraFiel() : ''}
      <div id="cliLista">${cliLista()}</div></section>`;
  }
  function regraFiel() {
    const ms = mesesFiel().map((m) => MESES[+m.slice(5, 7) - 1]);
    return `<p class="cli-regra">${ic('repeat', 16)}<span><b>Fiel</b> é quem já veio <b>mais de ${FIEL_VISITAS} vezes</b> e cortou em <b>todos os últimos ${FIEL_MESES} meses</b> (${ms.slice(0, -1).join(', ')} e ${ms[ms.length - 1]}).</span></p>`;
  }
  function cliCard(x) {
    const [k, i, r] = x.nivel;
    const ult = x.last ? haDias(x.last) : 'nunca veio';
    return `<div class="cli ${x.c.blocked ? 'bloq' : ''} ${x.pos ? 'top' + x.pos : ''}" role="button" tabindex="0" data-a="cli" data-id="${x.c.id}">
      <div class="topo"><span class="cli-av" data-k="${k}">${esc(initials(x.c.name))}${x.pos ? `<i title="${x.pos}º que mais gasta">${x.pos}</i>` : ''}</span>
        <div><b>${esc(x.c.name)}</b><small>${maskPhone(x.c.phone)}</small></div>
        <span class="nivel" data-k="${k}">${ic(i, 13)}${r}</span></div>
      <div class="nums"><div><small>Visitas</small><b>${x.visits}</b></div><div><small>Gastou</small><b>${money0(x.spent)}</b></div><div><small>Ticket</small><b>${x.visits ? money0(x.ticket) : '—'}</b></div></div>
      <div class="cli-rodape"><span>${ic('clock', 14)}${x.last ? `Última visita ${ult}` : 'Ainda não veio'}</span>${x.fav ? `<span>${svcIcon(x.fav).replace('<svg', '<svg width="14" height="14"')}${esc(x.fav)}</span>` : ''}${x.cada ? `<span>${ic('repeat', 14)}Vem a cada ${x.cada} dias</span>` : ''}</div>
      ${x.tags.length ? `<div class="tags">${x.tags.map(([k2, t]) => `<span class="tag" data-k="${k2}">${t}</span>`).join('')}</div>` : ''}
      ${x.c.blocked ? `<button type="button" class="btn p ok-soft" data-a="desbloq" data-id="${x.c.id}">${ic('check', 15)}Desbloquear</button>` : ''}</div>`;
  }
  function cliLista() {
    const { l } = listaClientes(); const { itens, html } = pagina(l, 'cli');
    setTimeout(() => { const e = $('#cliCont'); if (e) e.textContent = `${l.length} ${l.length === 1 ? 'cliente' : 'clientes'}`; });
    if (!itens.length) {
      const msg = !S.clients.length ? ['Nenhum cliente ainda', 'Os clientes aparecem aqui assim que fizerem o primeiro agendamento.'] : V.cliQ ? ['Nenhum cliente encontrado', 'Confira o nome ou tente buscar pelo WhatsApp.'] : V.cliF === 'sumidos' ? ['Ninguém sumido', 'Todo mundo que costuma vir já voltou este mês ou tem horário marcado.'] : V.cliF === 'fieis' ? ['Nenhum cliente fiel ainda', `Fiel é quem já veio mais de ${FIEL_VISITAS} vezes e cortou em todos os últimos ${FIEL_MESES} meses.`] : V.cliF === 'bloq' ? ['Ninguém bloqueado', 'Para bloquear alguém, abra a ficha do cliente.'] : ['Ninguém nesta lista', 'Assim que tiver atendimentos, a lista enche.'];
      return `<div class="cartao"><div class="vazio"><span class="ico-k" data-k="laranja">${ic('search', 26)}</span><h4>${msg[0]}</h4><p>${msg[1]}</p></div></div>`;
    }
    return `<div class="cli-grid">${itens.map(cliCard).join('')}</div>${html}`;
  }

  // ===== Financeiro =====
  const CAT = { Produtos: ['roxo', 'spark'], Contas: ['laranja', 'zap'], Aluguel: ['azul', 'door'], 'Manutenção': ['verde', 'cog'], Outros: ['cinza', 'receipt'] };
  function faixaPer() {
    if (V.per === 'hoje') return [TODAY, TODAY];
    if (V.per === '7') return [A.iso(A.addDays(NOW, -6)), TODAY];
    if (V.per === 'mes') return [TODAY.slice(0, 8) + '01', TODAY];
    if (V.per === '30') return [A.iso(A.addDays(NOW, -29)), TODAY];
    return V.de <= V.ate ? [V.de, V.ate] : [V.ate, V.de];
  }
  /** Dia (ou mês) escolhido tocando numa barra do gráfico; o resto da tela mostra só ele. */
  function faixaSel() {
    const k = V.finSel; if (!k) return null;
    const [de, ate] = faixaPer();
    const r = k.length === 7 ? [k + '-01', A.iso(new Date(+k.slice(0, 4), +k.slice(5, 7), 0))] : [k, k];
    if (r[1] < de || r[0] > ate) { V.finSel = null; return null; }
    return [r[0] < de ? de : r[0], r[1] > ate ? ate : r[1]];
  }
  const faixaFin = () => faixaSel() || faixaPer();
  function perTxt() {
    const [de, ate] = faixaFin();
    return de === ate ? cap(longDate(de)) : `${DOW[A.parse(de).getDay()]}, ${shortDate(de)} a ${DOW[A.parse(ate).getDay()]}, ${shortDate(ate)}`;
  }
  function vFin() {
    const [pde, pate] = faixaPer(); const n = Math.round((A.parse(pate) - A.parse(pde)) / 864e5) + 1;
    const sel = faixaSel(); const [de, ate] = sel || [pde, pate];
    const doneP = S.appts.filter((x) => x.status === 'realizado' && x.date >= pde && x.date <= pate);
    const done = doneP.filter((x) => x.date >= de && x.date <= ate);
    const fat = done.reduce((s, x) => s + x.price, 0); const atend = done.length;
    const desp = S.expenses.filter((e) => e.date >= de && e.date <= ate).sort((p, q) => q.date.localeCompare(p.date) || Number(q.id) - Number(p.id));
    const totD = desp.reduce((s, e) => s + e.val, 0); const lucro = fat - totD;
    // barras: por dia até 2 meses; acima disso, por mês. Num dia só, o gráfico mostra a semana até ele (com o dia em destaque).
    const umDia = n === 1; const gde = umDia ? A.iso(A.addDays(A.parse(pate), -6)) : pde; const gn = umDia ? 7 : n;
    const doneG = umDia ? S.appts.filter((x) => x.status === 'realizado' && x.date >= gde && x.date <= pate) : doneP;
    const barras = [];
    if (gn <= 62) for (let i = 0; i < gn; i++) { const ds = A.iso(A.addDays(A.parse(gde), i)); barras.push([ds, doneG.filter((x) => x.date === ds).reduce((s, x) => s + x.price, 0), shortDate(ds), String(A.parse(ds).getDate())]); }
    else {
      const a = A.parse(pde); const z = A.parse(pate);
      for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
        const k = A.iso(d).slice(0, 7);
        barras.push([k, doneP.filter((x) => x.date.startsWith(k)).reduce((s, x) => s + x.price, 0), `${cap(MESES[d.getMonth()])}/${String(d.getFullYear()).slice(2)}`, MESES[d.getMonth()].slice(0, 3)]);
      }
    }
    const maxV = Math.max(100, Math.ceil(Math.max(0, ...barras.map((b) => b[1])) / 100) * 100);
    const rotEvery = barras.length > 16 ? Math.ceil(barras.length / 8) : 1;
    const pers = [['hoje', 'Hoje'], ['7', '7 dias'], ['mes', 'Este mês'], ['30', '30 dias'], ['per', 'Personalizado']];
    const kpi = (k, i, v, t, sub) => `<div class="kpi" data-k="${k}"><div class="kpi-topo"><span class="ico-k">${ic(i, 22)}</span></div><b class="num">${v}</b><p>${t}</p><span class="sub">${sub}</span></div>`;
    const porSvc = {}; done.forEach((x) => itensDe(x).forEach((it) => { porSvc[it.name] = (porSvc[it.name] || 0) + 1; }));
    const ranking = Object.entries(porSvc).sort((p, q) => q[1] - p[1]); const rmax = ranking.length ? ranking[0][1] : 1;
    const { itens, html } = pagina(desp, 'desp');
    const periodoTxt = perTxt();
    const marcado = umDia ? pate : V.finSel;
    const grafico = `<div class="grafico"><div class="g-eixo"><span>${money0(maxV)}</span><span>${money0(maxV / 2)}</span><span>R$ 0</span></div>
        <div class="g-area ${marcado ? 'com-sel' : ''}">${barras.map(([k, v, tip], i) => `<button type="button" class="g-bar ${!marcado && i === barras.length - 1 ? 'ultimo' : ''} ${marcado === k ? 'sel' : ''}" data-a="${umDia ? 'fin-dia' : 'fin-sel'}" data-v="${k}" aria-pressed="${marcado === k}" aria-label="${tip}: ${money(v)}. Ver só ${k.length === 7 ? 'este mês' : 'este dia'}"><i style="height:${(v / maxV) * 100}%"></i><span class="tip">${tip} · ${money(v)}</span></button>`).join('')}</div></div>
        <div class="g-rot">${barras.map(([, , , r], i) => `<span>${i % rotEvery === 0 || i === barras.length - 1 ? r : ''}</span>`).join('')}</div>`;
    const cats = Object.keys(CAT);
    return `<div class="barra-filtros"><div class="chips">${pers.map(([k, r]) => `<button type="button" class="chip ${V.per === k ? 'on' : ''}" data-a="per" data-v="${k}">${r}</button>`).join('')}</div>
        ${V.per === 'per' ? `<div class="periodo-custom"><div class="entrada"><input type="date" id="per-de" data-ch="per-de" value="${V.de}" max="${TODAY}" aria-label="De"></div><span class="muted">até</span><div class="entrada"><input type="date" id="per-ate" data-ch="per-ate" value="${V.ate}" aria-label="Até"></div></div>` : ''}</div>
      ${sel ? (() => {
        const dia = V.finSel.length === 10; const ks = barras.map((b) => b[0]); const i = ks.indexOf(V.finSel);
        const tit = dia ? (V.finSel === TODAY ? 'Fechamento de hoje' : V.finSel === A.iso(A.addDays(NOW, -1)) ? 'Fechamento de ontem' : `Fechamento de ${DOWL[A.parse(V.finSel).getDay()]}`) : `Fechamento de ${MESES[+V.finSel.slice(5, 7) - 1]}`;
        return `<div class="fin-sel"><button type="button" class="btn-icone" data-a="fin-sel" data-v="${ks[i - 1] || ''}" ${i > 0 ? '' : 'disabled'} aria-label="${dia ? 'Dia' : 'Mês'} anterior">${ic('left', 18)}</button>
          <div><small>${tit}</small><b>${dia ? cap(longDate(V.finSel)) : `${cap(MESES[+V.finSel.slice(5, 7) - 1])} de ${V.finSel.slice(0, 4)}`}</b></div>
          <button type="button" class="btn-icone" data-a="fin-sel" data-v="${ks[i + 1] || ''}" ${i < ks.length - 1 ? '' : 'disabled'} aria-label="Próximo ${dia ? 'dia' : 'mês'}">${ic('right', 18)}</button>
          <button type="button" class="btn p" data-a="fin-sel" data-v="">${ic('x', 15)}Ver o período todo</button></div>`;
      })() : ''}
      <div class="kpis fin">
        ${kpi('verde', 'trend', money(fat), 'Faturamento', periodoTxt)}
        ${kpi('vermelho', 'down', money(totD), 'Despesas', `${desp.length} lançamento${desp.length === 1 ? '' : 's'}`)}
        ${kpi(lucro >= 0 ? 'neutro' : 'vermelho', 'wallet', money(lucro), lucro >= 0 ? 'Lucro' : 'Prejuízo', 'Faturamento menos despesas')}
        ${kpi('neutro', 'userok', atend, 'Atendimentos', `Ticket médio ${money(atend ? fat / atend : 0)}`)}
      </div>
      <div class="duas-col">
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('trend', 17)}</span>Faturamento por ${gn <= 62 ? 'dia' : 'mês'}</h3><small>${umDia ? 'Últimos 7 dias. Toque em outro dia para ver o fechamento dele' : sel ? 'Toque de novo para ver o período todo' : `Toque numa barra para ver só ${n <= 62 ? 'aquele dia' : 'aquele mês'}`}</small></div>${grafico}</section>
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('star', 17)}</span>Serviços mais feitos</h3>${ranking.length ? '<small>Toque para ver quem fez</small>' : ''}</div>
          <div class="rank">${ranking.length ? ranking.map(([nome, q]) => `<button type="button" class="rank-i" data-a="svc-ver" data-v="${esc(nome)}" aria-label="${esc(nome)}: ${q} vezes. Ver os clientes"><span class="ico-k p">${svcIcon(nome).replace('<svg', '<svg width="16" height="16"')}</span><b>${esc(nome)}</b><span>${q}×${ic('right', 15)}</span><div class="barra"><i style="width:${(q / rmax) * 100}%"></i></div></button>`).join('') : '<div class="muted" style="font-size:13.5px">Nenhum atendimento no período.</div>'}</div></section>
      </div>
      <section class="cartao" id="cartaoDesp"><div class="cartao-topo"><h3><span class="ico-k p">${ic('receipt', 17)}</span>Despesas ${sel ? (V.finSel.length === 10 ? 'do dia' : 'do mês') : umDia ? 'do dia' : 'do período'}</h3><button type="button" class="btn ${V.despForm ? '' : 'pri'} p" data-a="desp-form">${ic(V.despForm ? 'x' : 'plus', 16)}${V.despForm ? 'Fechar' : 'Adicionar despesa'}</button></div>
        ${V.despForm ? `<form class="form-desp" id="despForm" novalidate>
          <div class="campo"><label for="d-t">Descrição</label><div class="entrada" id="e-dt"><input id="d-t" placeholder="Ex.: Cera modeladora" maxlength="120"></div></div>
          <div class="campo"><label for="d-v">Valor</label><div class="entrada" id="e-dv"><span class="muted">R$</span><input id="d-v" inputmode="decimal" placeholder="0,00"></div></div>
          <div class="campo"><label for="d-c">Categoria</label><div class="entrada"><select id="d-c">${cats.map((c) => `<option>${c}</option>`).join('')}</select></div></div>
          <div class="campo"><label for="d-d">Data</label><div class="entrada" id="e-dd"><input id="d-d" type="date" value="${TODAY}" max="${TODAY}"></div></div>
          <button type="submit" class="btn verde" style="height:50px">${ic('check', 17)}Salvar</button></form>` : ''}
        ${itens.length ? `<div class="desp-grid">${itens.map((e) => {
          const [k, i] = CAT[e.cat] || CAT.Outros;
          if (V.despAsk === e.id) return `<div class="desp conf"><span>Excluir "${esc(e.desc)}" (${money(e.val)})?</span><div><button type="button" class="btn p verm" data-a="desp-del" data-id="${e.id}">Sim, excluir</button><button type="button" class="btn p" data-a="desp-no">Voltar</button></div></div>`;
          return `<div class="desp" data-k="${k}"><span class="ico-k p">${ic(i, 17)}</span><div style="min-width:0"><b>${esc(e.desc)}</b><small>${esc(e.cat)} · ${shortDate(e.date)}</small></div><span class="v">− ${money(e.val)}<button type="button" data-a="desp-ask" data-id="${e.id}">Excluir</button></span></div>`;
        }).join('')}</div>${html}` : `<div class="vazio"><p>Nenhuma despesa neste período.${V.despForm ? '' : ' Toque em "Adicionar despesa" para lançar uma.'}</p></div>`}
      </section>`;
  }

  // ===== Configurações (as mudanças ficam num rascunho até tocar em "Salvar alterações") =====
  const CORES = ['latao', 'azul', 'roxo', 'verde', 'laranja', 'rosa', 'ciano', 'bordo', 'prata'];
  function mkDraft() {
    const st = S.settings;
    return {
      shopName: st.shopName, tagline: st.tagline, address: st.address, phone: maskPhone(st.phone), color: st.color, custom: st.custom, font: A.fonte(st).k, logo: st.logo,
      days: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ on: !st.closed.includes(i), ...A.dayHours(st, i) })),
      lunchStart: st.lunchStart, lunchEnd: st.lunchEnd, bookFrom: st.bookFrom, bookTo: st.bookTo, step: st.step === 60 ? 60 : 30,
      maxActive: st.maxActive, maxPerDay: st.maxPerDay, maxDevice: st.maxDevice, autoBlock: st.autoBlock,
      remindOn: st.remindOn, remindMin: st.remindMin, remindMsg: st.remindMsg, waitOn: !!st.waitOn, waitMin: st.waitMin || 60,
      svcs: S.services.map((s) => ({ id: s.id, name: s.name, price: String(s.price).replace('.', ','), dur: s.dur })),
    };
  }
  /** Exemplo dos horários do site com o intervalo escolhido: "9:00, 10:00, 11:00...". */
  function exStep(d) {
    const i = [1, 2, 3, 4, 5, 6, 0].find((k) => d.days[k].on); const x = i == null ? { open: '09:00' } : d.days[i];
    const m = A.toMin(x.open); return [0, 1, 2].map((k) => A.fromMin(m + k * d.step)).join(', ') + '...';
  }
  const dirty = () => !!V.draft && JSON.stringify(V.draft) !== JSON.stringify(mkDraft());
  function paintWaPrevia() { const p = $('#waPrevia p'); if (p && V.draft) p.textContent = waPrevia(V.draft); }
  function paintSave() {
    const b = $('#salvarBarra'); if (!b) return;
    const d = dirty(); b.classList.toggle('sujo', d);
    b.querySelector('span').innerHTML = d ? `${ic('alert', 16)} Você tem mudanças que ainda não foram salvas.` : `${ic('info', 16)} As mudanças aparecem no site do cliente assim que você salvar.`;
    b.querySelector('button').disabled = !d;
  }
  function previa(d) {
    const fake = { ...S.settings, shopName: d.shopName || 'Sua barbearia', logo: d.logo };
    return `<div class="previa-cel" aria-hidden="true"><div><div class="pc-topo">${logo(24, fake)}<b>${esc(fake.shopName)}</b></div>
      <div class="pc-corpo"><div class="ph"><small>Agendamento online</small><b>${esc(d.tagline || fake.shopName)}</b><span>Agendar meu horário</span></div>
      <div class="pc-svc">${d.svcs.slice(0, 2).map((s) => `<div><i></i>${esc(s.name)}<em>R$ ${esc(s.price)}</em></div>`).join('')}</div><div class="pb">Confirmar agendamento</div></div></div></div>`;
  }
  function vCfg() {
    if (!V.draft) V.draft = mkDraft();
    const d = V.draft; const st = S.settings;
    carregaFontes(Object.keys(A.FONTES)); // a vitrine mostra cada letra nela mesma
    const corAtual = d.color === 'custom' ? 'Outra cor' : (PRESETS[d.color] || PRESETS.latao)[0];
    const sel = (key, id, label, opts, help) => `<div class="campo"><label for="${id}">${label}</label><div class="entrada"><select id="${id}" data-d="${key}" data-num="1">${opts.map(([v, l]) => `<option value="${v}" ${Number(d[key]) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><span class="ajuda">${help}</span></div>`;
    const nOpt = (a, one, many) => a.map((v) => [v, `${v} ${v === 1 ? one : many}`]);
    const folgas = S.blocked.filter((b) => b.date >= TODAY);
    const bl = S.clients.filter((c) => c.blocked);
    const fam = S.clients.filter((c) => famDe(c));
    const extra = !CORES.includes(d.color) && d.color !== 'custom' ? [d.color] : [];
    return `<div class="cfg-grid">
      <div class="col">
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('palette', 17)}</span>Aparência do site</h3><small>Veja na prévia antes de salvar</small></div>
          <div class="form-g">
            <div class="campo"><label for="cfg-nome">Nome da barbearia</label><div class="entrada" id="e-cnome">${ic('scissors', 18)}<input id="cfg-nome" data-d="shopName" value="${esc(d.shopName)}" maxlength="60"></div></div>
            <div class="campo"><label>Logo</label><div class="logo-up">${logo(60)}<div style="flex:1;min-width:150px"><b style="font-size:14px">Sua logo aparece no site e no painel</b><div class="muted" style="font-size:12.5px">PNG ou JPG, quadrada, até 1,5 MB. Troca na hora.</div></div><div class="bts"><label class="btn p" for="cfg-logo" style="cursor:pointer">${ic('upload', 16)}${st.logo ? 'Trocar logo' : 'Enviar logo'}</label>${st.logo ? `<button type="button" class="btn p" data-a="logo-rm">${ic('trash', 15)}Tirar</button>` : ''}</div><input type="file" id="cfg-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden data-ch="logo"></div></div>
            <div class="campo"><span class="lab">Cor de destaque <span class="muted" style="font-weight:500">· ${esc(corAtual)}</span></span><div class="cores">${[...CORES, ...extra].map((k) => `<button type="button" class="cor ${d.color === k ? 'on' : ''}" style="--c:${PRESETS[k][1]}" data-a="cor" data-v="${k}" aria-label="${PRESETS[k][0]}" title="${PRESETS[k][0]}"></button>`).join('')}
              <label class="cor outra ${d.color === 'custom' ? 'on' : ''}" title="Escolher outra cor" ${d.color === 'custom' ? `style="--c:${d.custom};background:${d.custom}"` : ''}><input type="color" value="${d.custom}" data-ch="cor-custom" aria-label="Escolher outra cor"></label></div></div>
            <div class="campo"><span class="lab">Letra do sistema <span class="muted" style="font-weight:500">· ${esc(A.fonte(d).nome)}</span></span>
              <div class="fontes">${Object.entries(A.FONTES).map(([k, f]) => `<button type="button" class="fonte ${A.fonte(d).k === k ? 'on' : ''}" data-a="fonte" data-v="${k}" aria-pressed="${A.fonte(d).k === k}" title="${esc(f.desc)}" style="--ft:'${f.tit}';--fb:'${f.txt}'"><span class="ft-aa"><b>Aa</b><i>Aa</i></span><small>${esc(f.nome)}</small></button>`).join('')}</div>
              <span class="ajuda">Toque para ver como fica. Gostou? É só salvar.</span></div>
            ${previa(d)}
          </div></section>
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('pin', 17)}</span>O que o cliente vê</h3></div>
          <div class="form-g">
            <div class="campo"><label for="cfg-tag">Frase de boas-vindas</label><div class="entrada" id="e-ctag"><input id="cfg-tag" data-d="tagline" value="${esc(d.tagline)}" maxlength="140"></div></div>
            <div class="campo"><label for="cfg-fone">WhatsApp da barbearia</label><div class="entrada" id="e-cfone">${ic('whats', 18)}<input id="cfg-fone" data-d="phone" data-mask="1" inputmode="tel" placeholder="(16) 99999-9999" value="${esc(d.phone)}"></div><span class="ajuda">Aparece no site para o cliente chamar no WhatsApp. Pode deixar em branco.</span></div>
            <div class="campo"><label for="cfg-end">Endereço</label><div class="entrada">${ic('pin', 18)}<input id="cfg-end" data-d="address" value="${esc(d.address)}" maxlength="140" placeholder="Rua, número - bairro, cidade"></div><span class="ajuda">Usado no mapa do site.</span></div>
          </div></section>
        ${cartaoWa(d)}
        ${cartaoEspera(d)}
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('clock', 17)}</span>Horário de funcionamento</h3></div>
          <div class="lista-v">${[1, 2, 3, 4, 5, 6, 0].map((i) => { const x = d.days[i]; return `<div class="dia-func ${x.on ? '' : 'off'}" id="e-dia${i}"><button type="button" class="chave ${x.on ? 'on' : ''}" data-a="dia-on" data-v="${i}" aria-label="${cap(DOWL[i])}: ${x.on ? 'aberto' : 'fechado'}" aria-pressed="${x.on}"></button><b>${cap(DOWL[i])}</b><div class="hs">${x.on ? `<div class="entrada"><input type="time" step="1800" value="${x.open}" data-dia="${i}" data-k="open" aria-label="Abre"></div>às<div class="entrada"><input type="time" step="1800" value="${x.close}" data-dia="${i}" data-k="close" aria-label="Fecha"></div>` : '<span class="tag" data-k="cinza">Fechado</span>'}</div></div>`; }).join('')}
            <div class="dia-func almoco" id="e-almoco"><span class="ico-k p" data-k="laranja">${ic('coffee', 16)}</span><b>Almoço</b><div class="hs"><div class="entrada"><input type="time" step="1800" value="${d.lunchStart}" data-d="lunchStart" aria-label="Início do almoço"></div>às<div class="entrada"><input type="time" step="1800" value="${d.lunchEnd}" data-d="lunchEnd" aria-label="Fim do almoço"></div></div></div>
            <span class="ajuda muted" style="font-size:12px">Sem pausa para almoço? Coloque o mesmo horário nos dois campos.</span></div>
          <div class="campo intervalo" id="e-step"><label>Horários que o cliente pode escolher</label>
            <div class="seg"><button type="button" class="${d.step === 30 ? 'on' : ''}" data-a="step" data-v="30" aria-pressed="${d.step === 30}">De 30 em 30 min</button><button type="button" class="${d.step === 60 ? 'on' : ''}" data-a="step" data-v="60" aria-pressed="${d.step === 60}">De 1 em 1 hora</button></div>
            <span class="ajuda">No site aparece: <b>${exStep(d)}</b> Quanto tempo cada corte ocupa você ajusta em <b>Serviços e preços</b>.</span></div></section>
      </div>
      <div class="col">
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('scissors', 17)}</span>Serviços e preços</h3><button type="button" class="btn p" data-a="svc-add">${ic('plus', 16)}Adicionar</button></div>
          <div class="lista-v">${d.svcs.map((s, i) => `<div class="cfg-svc" id="e-svc${i}"><span class="ico-k p">${svcIcon(s.name).replace('<svg', '<svg width="16" height="16"')}</span><div class="entrada"><input value="${esc(s.name)}" data-svc="${i}" data-k="name" maxlength="60" aria-label="Nome do serviço"></div>
            <div class="linha2"><div class="entrada"><select data-svc="${i}" data-k="dur" aria-label="Duração">${[30, 60, 90, 120].map((m) => `<option value="${m}" ${s.dur === m ? 'selected' : ''}>${tempo(m)}</option>`).join('')}</select></div><div class="entrada"><span class="muted" style="font-size:13px">R$</span><input value="${esc(s.price)}" inputmode="decimal" data-svc="${i}" data-k="price" aria-label="Preço"></div></div>
            <button type="button" class="btn-icone" data-a="svc-del" data-id="${s.id}" aria-label="Remover ${esc(s.name)}">${ic('trash', 16)}</button></div>`).join('')}</div>
          <p class="muted" style="font-size:12.5px;margin:12px 0 0">Mudar o preço não muda atendimentos antigos. O financeiro guarda o valor cobrado no dia.</p></section>
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('cal', 17)}</span>Agenda aberta e folgas</h3></div>
          <div class="form-g"><div class="duas"><div class="campo"><label for="cfg-de">Clientes podem agendar de</label><div class="entrada" id="e-cde"><input type="date" id="cfg-de" data-d="bookFrom" value="${d.bookFrom}"></div></div><div class="campo"><label for="cfg-ate">Até</label><div class="entrada" id="e-cate"><input type="date" id="cfg-ate" data-d="bookTo" value="${d.bookTo}"></div></div></div>
            <div class="chips">${[['Até o fim do mês', 0], ['Até o fim do próximo mês', 1], ['Por 3 meses', 2]].map(([l, n]) => `<button type="button" class="chip" data-a="bk-quick" data-n="${n}">${l}</button>`).join('')}</div>
            <div class="campo"><span class="lab">Dias bloqueados</span><div class="folgas">${folgas.map((f) => `<span class="folga">${ic('ban', 14)}${shortDate(f.date)} · ${esc(f.why || 'Folga')}<button type="button" data-a="folga-del" data-v="${f.date}" aria-label="Liberar ${shortDate(f.date)}">${ic('x', 13)}</button></span>`).join('') || '<span class="muted" style="font-size:13px">Nenhum dia bloqueado.</span>'}</div></div>
            <div class="folga-add"><div class="campo"><label for="cfg-folga">Bloquear outro dia</label><div class="entrada" id="e-folga"><input type="date" id="cfg-folga" min="${TODAY}"></div></div><div class="campo"><label for="cfg-folga-r">Motivo</label><div class="entrada"><input id="cfg-folga-r" placeholder="Folga, feriado…" maxlength="80"></div></div><button type="button" class="btn" style="height:50px" data-a="folga-add">${ic('plus', 16)}Bloquear</button></div></div></section>
        <section class="cartao"><div class="cartao-topo"><h3><span class="ico-k p">${ic('shield', 17)}</span>Proteção contra trote</h3></div>
          <p class="muted" style="font-size:13px;margin:-6px 0 14px">Freia quem marca vários horários pelo site só para atrapalhar. Pelo painel você continua marcando sem limite.</p>
          <div class="form-g"><div class="duas">${sel('maxActive', 'cfg-ma', 'Horários marcados por cliente', [[0, 'Sem limite'], ...nOpt([1, 2, 3, 4, 5], 'por vez', 'ao mesmo tempo')], 'Quando um passa, pode marcar outro.')}
            ${sel('maxPerDay', 'cfg-md', 'Máximo por cliente no dia', [[0, 'Sem limite'], ...nOpt([1, 2, 3], 'por dia', 'por dia')], 'Evita a mesma pessoa pegar a tarde inteira.')}</div>
            <div class="duas">${sel('maxDevice', 'cfg-mv', 'Agendamentos por celular em 24 h', [[0, 'Sem limite'], ...nOpt([2, 3, 4, 5, 8, 10], 'agendamento', 'agendamentos')], 'Pega quem inventa vários nomes no mesmo celular.')}
            ${sel('autoBlock', 'cfg-ab', 'Bloquear depois de', [[0, 'Nunca bloquear sozinho'], ...[1, 2, 3, 4, 5].map((v) => [v, v > 1 ? `${v} faltas seguidas` : '1 falta'])], 'Só conta quando ele falta várias vezes em sequência. Se o cliente vier, a conta volta para zero.')}</div>
            <div class="campo"><span class="lab">Clientes bloqueados${bl.length ? ` (${bl.length})` : ''}</span><div class="bloq-l">${bl.map((c) => `<div class="bloq-i"><span class="ico-k p">${ic('ban', 16)}</span><div style="min-width:0"><b>${esc(c.name)}</b><small>${esc(c.blockedReason || 'Bloqueado pelo barbeiro')}</small></div><button type="button" class="btn p ok-soft" data-a="desbloq" data-id="${c.id}">Desbloquear</button></div>`).join('') || '<span class="muted" style="font-size:13px">Ninguém bloqueado. Para bloquear, abra a ficha do cliente.</span>'}</div></div>
            <div class="campo"><span class="lab">Liberados para marcar para a família${fam.length ? ` (${fam.length})` : ''}</span><div class="bloq-l">${fam.map((c) => `<div class="bloq-i fam"><span class="ico-k p">${ic('users', 16)}</span><div style="min-width:0"><b>${esc(c.name)}</b><small>Até ${c.perDay} horários no mesmo dia</small></div><button type="button" class="btn p" data-a="fam" data-id="${c.id}" data-v="0">Voltar ao normal</button></div>`).join('') || '<span class="muted" style="font-size:13px">Ninguém liberado. Para liberar, abra a ficha do cliente em <b>Clientes</b>.</span>'}</div></div></div></section>
      </div></div>
      <div class="salvar-barra" id="salvarBarra"><span></span><button type="button" class="btn pri" data-a="salvar">${ic('check', 17)}Salvar alterações</button></div>`;
  }
  // ----- Lembrete no WhatsApp -----
  const WA_PIL = { on: ['verde', 'Conectado'], qr: ['laranja', 'Esperando o QR Code'], conectando: ['azul', 'Conectando…'], off: ['cinza', 'Desconectado'] };
  function waConexao() {
    const w = S.whats || { state: 'off' };
    if (w.state === 'on') {
      return `<div class="wa-on"><span class="ico-k" data-k="verde">${ic('whats', 22)}</span><div><b>${maskPhone(w.number)}${w.name ? ` · ${esc(w.name)}` : ''}</b><small>Os lembretes saem por este número.</small></div>
        ${V.waSair ? `<div class="confirma"><span>Desconectar? Os lembretes param até você ler o QR Code de novo.</span><div><button type="button" class="btn p verm" data-a="wa-sair">Desconectar</button><button type="button" class="btn p" data-a="wa-sair-no">Voltar</button></div></div>`
          : `<button type="button" class="btn p" data-a="wa-sair-ask">${ic('out', 15)}Desconectar</button>`}</div>`;
    }
    if (w.state === 'qr' && w.qr) {
      return `<div class="wa-qr"><img src="${w.qr}" alt="QR Code para conectar o WhatsApp" width="200" height="200"><ol>
        <li>Abra o WhatsApp <b>do chip dos lembretes</b> no celular.</li>
        <li>Toque em <b>⋮</b> (ou <b>Configurações</b>) e depois em <b>Aparelhos conectados</b>.</li>
        <li>Toque em <b>Conectar um aparelho</b> e aponte a câmera para este código.</li></ol>
        <p class="muted">O código muda sozinho a cada 20 segundos.</p><button type="button" class="btn p" data-a="wa-sair">Cancelar</button></div>`;
    }
    if (w.state === 'conectando' || w.state === 'qr') return `<div class="wa-off"><span class="giro" aria-hidden="true"></span><p>Conectando ao WhatsApp…</p></div>`;
    return `<div class="wa-off">${w.error ? `<div class="faixa" data-t="aviso" style="width:100%"><span class="f-ico">${ic('alert', 16)}</span><div><strong>WhatsApp desconectado</strong><p>${esc(w.error)}</p></div></div>` : ''}
      <p>O sistema manda uma mensagem para o cliente antes do horário, sozinho, por um WhatsApp só para isso.</p>
      <div class="faixa fina" data-t="aviso"><span class="f-ico">${ic('alert', 15)}</span><div><strong>Use um chip separado</strong><p>Nunca o WhatsApp principal da barbearia.</p></div></div>
      <button type="button" class="btn pri" data-a="wa-con">${ic('whats', 17)}Conectar WhatsApp</button></div>`;
  }
  function waPrevia(d) {
    const st = S.settings; const h = A.fromMin(Math.min(A.toMin(A.dayHours(st, NOW.getDay()).open || '09:00') + 360, 22 * 60));
    return A.remindText(d.remindMsg, { nome: S.barber.name || 'João Silva', hora: h, servico: (S.services[0] || {}).name || 'Corte', barbearia: d.shopName || st.shopName });
  }
  function cartaoWa(d) {
    const w = S.whats || { state: 'off' }; const p = WA_PIL[w.state] || WA_PIL.off;
    const vars = [['{nome}', 'Nome'], ['{hora}', 'Hora'], ['{servico}', 'Serviço'], ['{barbearia}', 'Barbearia']];
    return `<section class="cartao" id="cartaoWa"><div class="cartao-topo"><h3><span class="ico-k p">${ic('whats', 17)}</span>Lembrete no WhatsApp</h3><span class="pilula ${w.state === 'on' ? 'viva' : ''}" data-k="${p[0]}" id="waPil">${p[1]}</span></div>
      <div id="waCon">${waConexao()}</div>
      <div class="form-g wa-cfg">
        <div class="wa-liga"><button type="button" class="chave ${d.remindOn ? 'on' : ''}" data-a="wa-liga" aria-pressed="${!!d.remindOn}" aria-label="Mandar lembrete automático"></button><div><b>Mandar lembrete automático</b><small>${d.remindOn ? 'Ligado. Cada cliente recebe uma mensagem no dia do horário.' : 'Desligado. Ninguém recebe lembrete.'}</small></div></div>
        ${d.remindOn ? `<div class="campo"><label for="cfg-wamin">Quanto tempo antes</label><div class="entrada"><select id="cfg-wamin" data-d="remindMin" data-num="1">${[[30, '30 minutos antes'], [60, '1 hora antes'], [90, '1h30 antes'], [120, '2 horas antes'], [180, '3 horas antes']].map(([v, l]) => `<option value="${v}" ${Number(d.remindMin) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
        <div class="campo"><label for="cfg-wamsg">Mensagem</label><div class="entrada area" id="e-wamsg"><textarea id="cfg-wamsg" data-d="remindMsg" rows="4" maxlength="500">${esc(d.remindMsg)}</textarea></div>
          <div class="wa-vars"><span class="muted">Toque para colocar:</span>${vars.map(([v, l]) => `<button type="button" class="chip" data-a="wa-var" data-v="${v}">${l}</button>`).join('')}${d.remindMsg.trim() !== A.REMIND_MSG ? `<button type="button" class="link" data-a="wa-padrao">Voltar ao texto padrão</button>` : ''}</div>
          <span class="ajuda">Cada cliente recebe com o próprio nome, hora e serviço. Evite colocar links.</span></div>
        <div class="campo"><span class="lab">Como o cliente vai ver</span><div class="wa-balao" id="waPrevia"><p>${esc(waPrevia(d))}</p><small>${A.fromMin(nowMin())} ✓✓</small></div></div>
        ${w.state === 'on' ? `<div class="wa-teste"><div class="campo"><label for="wa-tel">Mandar um teste para</label><div class="entrada" id="e-watel">${ic('phone', 18)}<input id="wa-tel" data-in="mask" inputmode="tel" placeholder="(16) 99999-9999" value="${esc(V.waTel || '')}"></div></div><button type="button" class="btn" data-a="wa-teste" ${V.waTestando ? 'disabled' : ''}>${ic('whats', 16)}${V.waTestando ? 'Enviando…' : 'Enviar teste'}</button></div>
          <span class="ajuda muted" style="font-size:12px">O teste usa o texto já salvo. Salve antes se mudou a mensagem.</span>` : ''}` : ''}
      </div></section>`;
  }
  /** Atualiza só o quadro do WhatsApp (sem atrapalhar quem está digitando) e a faixa do Início. */
  function paintWa() {
    const con = $('#waCon');
    if (con) {
      con.innerHTML = waConexao();
      const p = WA_PIL[S.whats.state] || WA_PIL.off; const pil = $('#waPil');
      if (pil) { pil.dataset.k = p[0]; pil.textContent = p[1]; pil.classList.toggle('viva', S.whats.state === 'on'); }
      const teste = !!$('#wa-tel');
      if (teste !== (S.whats.state === 'on' && !!V.draft && V.draft.remindOn) && !document.activeElement?.matches('input,select,textarea')) render();
    } else if (!V.nv && !document.activeElement?.matches('input,select,textarea')) render();
    waPoll();
  }
  // Se os avisos ao vivo falharem, confere a conexão de tempos em tempos enquanto espera o QR Code
  let waTimer = null;
  function waPoll() {
    clearTimeout(waTimer);
    if (!S || !S.whats || !['qr', 'conectando'].includes(S.whats.state) || V.live) return;
    waTimer = setTimeout(() => api('GET', '/api/admin/whatsapp').then((w) => { const mudou = JSON.stringify(w) !== JSON.stringify(S.whats); S.whats = w; if (mudou) paintWa(); else waPoll(); }).catch(waPoll), 4000);
  }

  /** Confere o rascunho e manda para o servidor. Volta true se salvou. */
  async function salvarCfg() {
    const d = V.draft; const st = S.settings;
    const erro = (t, x, alvo) => { alerta('erro', t, x); if (alvo) marcar(alvo); return false; };
    if (!d.shopName.trim()) return erro('Falta o nome da barbearia', 'Escreva o nome que aparece no site.', '#e-cnome');
    if (!d.tagline.trim()) return erro('Falta a frase de boas-vindas', 'Ela aparece em destaque no início do site.', '#e-ctag');
    const fone = digits(d.phone); if (fone && (fone.length < 10 || fone.length > 11)) return erro('WhatsApp incompleto', 'Digite o WhatsApp da barbearia com DDD, ou deixe em branco.', '#e-cfone');
    const abertos = [0, 1, 2, 3, 4, 5, 6].filter((i) => d.days[i].on);
    if (!abertos.length) return erro('A barbearia precisa abrir pelo menos um dia', 'Ligue a chave de algum dia da semana.');
    for (const i of abertos) { const x = d.days[i]; if (!A.isTime(x.open) || !A.isTime(x.close) || A.toMin(x.open) >= A.toMin(x.close)) return erro(`Confira o horário de ${DOWL[i]}`, 'O horário de abrir precisa ser antes do de fechar.', '#e-dia' + i); }
    if (A.toMin(d.lunchStart) > A.toMin(d.lunchEnd)) return erro('Confira o almoço', 'O fim do almoço precisa ser depois do começo.', '#e-almoco');
    if (!d.bookFrom || !d.bookTo || d.bookFrom > d.bookTo) return erro('Confira as datas da agenda', 'A data final precisa ser depois da inicial.', '#e-cate');
    for (let i = 0; i < d.svcs.length; i++) {
      const s = d.svcs[i]; const p = parseFloat(String(s.price).replace(/\s/g, '').replace(',', '.'));
      if (!s.name.trim()) return erro('Serviço sem nome', 'Escreva o nome de cada serviço.', '#e-svc' + i);
      if (!(p >= 0)) return erro(`Preço inválido em ${s.name}`, 'Digite só números. Ex.: 35 ou 35,50.', '#e-svc' + i);
    }
    if (!d.remindMsg.trim() || d.remindMsg.trim().length > 500) return erro('Confira a mensagem do lembrete', 'Escreva a mensagem com até 500 letras.', '#e-wamsg');
    if (!/\{hora\}/i.test(d.remindMsg)) return erro('Falta o {hora} na mensagem', 'Ele vira o horário do cliente. Sem ele o cliente não sabe a hora.', '#e-wamsg');
    const hours = {}; d.days.forEach((x, i) => { hours[i] = { open: x.open, close: x.close }; });
    const patch = {
      shopName: d.shopName.trim(), tagline: d.tagline.trim(), address: d.address.trim(), phone: fone, color: d.color, custom: d.custom, font: d.font, hours,
      closed: [0, 1, 2, 3, 4, 5, 6].filter((i) => !d.days[i].on),
      open: abertos.map((i) => d.days[i].open).sort()[0], close: abertos.map((i) => d.days[i].close).sort().pop(),
      lunchStart: d.lunchStart, lunchEnd: d.lunchEnd, bookFrom: d.bookFrom, bookTo: d.bookTo, step: d.step,
      maxActive: Number(d.maxActive), maxPerDay: Number(d.maxPerDay), maxDevice: Number(d.maxDevice), autoBlock: Number(d.autoBlock),
      remindOn: !!d.remindOn, remindMin: Number(d.remindMin), remindMsg: d.remindMsg.trim() === A.REMIND_MSG ? '' : d.remindMsg.trim(),
      waitOn: !!d.waitOn, waitMin: Number(d.waitMin),
    };
    const mudouSvc = d.svcs.filter((s) => { const o = S.services.find((x) => x.id === s.id); return o && (o.name !== s.name.trim() || o.dur !== s.dur || o.price !== parseFloat(String(s.price).replace(',', '.'))); });
    V.saving = true;
    try {
      // O servidor avisa os clientes no sininho do site quando muda algo que todos precisam saber (nome, serviço, preço, horário...)
      const avisos = [...((await api('PUT', '/api/admin/configuracoes', patch)) || {}).avisos || []];
      for (const s of mudouSvc) avisos.push(...((await api('PUT', '/api/admin/servicos/' + s.id, { name: s.name.trim(), dur: s.dur, price: parseFloat(String(s.price).replace(',', '.')) })) || {}).avisos || []);
      await reload(); V.draft = mkDraft();
      alerta('ok', 'Configurações salvas', avisos.length ? `Os clientes receberam no sininho do site: ${avisos.join('; ')}.` : 'O site do cliente já está com as mudanças.', [], avisos.length ? 7000 : undefined);
      return true;
    } catch (e) {
      alerta('erro', 'Não deu para salvar', e.message);
      try { await reload(); } catch { /* ignora */ }
      return false;
    } finally { V.saving = false; render(); }
  }

  // ===== Meu perfil =====
  function vPerfil() {
    const b = S.barber;
    return `<div class="perfil-c">
      <div class="perfil-topo"><span class="av">${esc(initials(b.name))}</span><div><b>${esc(b.name)}</b><small>Barbeiro · ${esc(S.settings.shopName)}</small></div><button type="button" class="btn-vidro" data-a="logout">${ic('out', 17)}Sair do painel</button></div>
      <form class="cartao form-g" id="profForm" novalidate><div class="cartao-topo" style="margin:0"><h3><span class="ico-k p">${ic('user', 17)}</span>Dados de acesso</h3></div>
        <div class="duas"><div class="campo"><label for="pp-n">Nome</label><div class="entrada" id="e-ppn"><input id="pp-n" value="${esc(b.name)}" autocomplete="name"></div></div><div class="campo"><label for="pp-u">Usuário</label><div class="entrada" id="e-ppu"><input id="pp-u" value="${esc(b.user)}" autocomplete="username" autocapitalize="none"></div></div></div>
        <div class="campo"><label for="pp-e">E-mail</label><div class="entrada" id="e-ppe"><input id="pp-e" type="email" value="${esc(b.email || '')}" autocomplete="email" placeholder="opcional"></div></div>
        <div><button type="submit" class="btn pri">${ic('check', 17)}Salvar dados</button></div></form>
      <form class="cartao form-g" id="pwForm" novalidate><div class="cartao-topo" style="margin:0"><h3><span class="ico-k p">${ic('lock', 17)}</span>Trocar senha</h3></div>
        <div class="campo"><label for="ps-a">Senha atual</label><div class="entrada" id="e-psa"><input id="ps-a" type="password" autocomplete="current-password"></div></div>
        <div class="duas"><div class="campo"><label for="ps-n">Nova senha</label><div class="entrada" id="e-psn"><input id="ps-n" type="password" placeholder="Mínimo 6 caracteres" autocomplete="new-password"></div></div><div class="campo"><label for="ps-c">Repita a nova senha</label><div class="entrada" id="e-psc"><input id="ps-c" type="password" autocomplete="new-password"></div></div></div>
        <div><button type="submit" class="btn pri">${ic('check', 17)}Trocar senha</button></div></form></div>`;
  }

  // ===== Ficha lateral: agendamento ou cliente =====
  function openLado(type, id) {
    // Saindo da lista de um serviço para a ficha do cliente: guarda o caminho de volta
    V.ladoPrev = V.lado && V.lado.type === 'svc' && type !== 'svc' ? V.lado : null;
    if (!V.lado || V.lado.id !== id) V.pg.hist = 1;
    V.lado = { type, id }; V.ladoAsk = null; V.sino = false; V.menu = false; render();
    const l = $('.lado'); if (l) l.scrollTop = 0;
  }
  /** Lista de quem fez um serviço no período do financeiro. */
  function ladoSvc(nome) {
    const [de, ate] = faixaFin();
    const por = {}; let vezes = 0, total = 0;
    S.appts.filter((x) => x.status === 'realizado' && x.date >= de && x.date <= ate).forEach((x) => itensDe(x).forEach((it) => {
      if (it.name !== nome) return;
      const v = valorItem(x, it); vezes++; total += v;
      const p = (por[x.clientId] = por[x.clientId] || { c: cById(x.clientId), n: 0, val: 0, last: '', junto: {} });
      p.n++; p.val += v; if (x.date > p.last) p.last = x.date;
      itensDe(x).forEach((o) => { if (o.name !== nome) p.junto[o.name] = 1; });
    }));
    const ords = { vezes: (p, q) => q.n - p.n || q.last.localeCompare(p.last), recente: (p, q) => q.last.localeCompare(p.last), valor: (p, q) => q.val - p.val };
    const l = Object.values(por).sort(ords[V.svcOrd] || ords.vezes);
    const { itens, html } = pagina(l, 'svc');
    const h = `<div style="display:flex;gap:14px;align-items:center;min-width:0"><span class="ico-k" style="width:52px;height:52px;border-radius:14px">${svcIcon(nome).replace('<svg', '<svg width="24" height="24"')}</span><div style="min-width:0"><small class="muted" style="font-weight:700;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase">Quem fez</small><h3 style="font-size:22px">${esc(nome)}</h3></div></div>`;
    const b = `<div class="faixa fina" data-t="info"><span class="f-ico">${ic('cal', 15)}</span><div><strong>${perTxt()}</strong><p>${V.finSel ? 'Mesmo dia escolhido no gráfico do financeiro.' : 'Mesmo período escolhido no financeiro.'}</p></div></div>
      <div class="kv"><div><small>Vezes</small><b>${vezes}</b></div><div><small>Clientes</small><b>${l.length}</b></div><div><small>Entrou</small><b class="num">${money0(total)}</b></div></div>
      <div class="seg seg-cheio">${[['vezes', 'Mais vezes'], ['recente', 'Mais recente'], ['valor', 'Mais gastou']].map(([k, r]) => `<button type="button" class="${V.svcOrd === k ? 'on' : ''}" data-a="svc-ord" data-v="${k}">${r}</button>`).join('')}</div>
      <div class="svc-clis">${itens.map((p, i) => { const pos = ((V.pg.svc || 1) - 1) * PER + i + 1; return `<button type="button" class="svc-cli" data-a="cli" data-id="${p.c.id}">
        <span class="pos ${pos <= 3 && V.svcOrd !== 'recente' ? 'm' + pos : ''}">${pos}</span>${avk(p.c, 40)}
        <div><b>${esc(p.c.name)}</b><small>${p.n}× · última ${haDias(p.last)}${Object.keys(p.junto).length ? ` · junto com ${esc(Object.keys(p.junto).join(', ').toLowerCase())}` : ''}</small></div>
        <span class="v num">${money0(p.val)}</span></button>`; }).join('') || '<div class="vazio"><p>Ninguém fez esse serviço no período.</p></div>'}</div>${html}`;
    return { h, b };
  }
  function vLado() {
    const d = V.lado; let h = '', b = '';
    if (d.type === 'svc') ({ h, b } = ladoSvc(d.id));
    else if (d.type === 'ap') {
      const x = S.appts.find((y) => y.id === d.id);
      if (!x) { V.lado = null; return ''; }
      const c = cById(x.clientId);
      const pil = { agendado: x.date <= TODAY ? ['laranja', 'Aguardando'] : ['azul', 'Confirmado'], realizado: ['verde', 'Atendido'], faltou: ['vermelho', 'Não veio'], cancelado: ['cinza', 'Cancelado'] }[x.status];
      h = `<div><small class="muted" style="font-weight:700;font-size:12px;letter-spacing:.08em;text-transform:uppercase">Pedido · ${cap(longDate(x.date))}</small><h3 style="font-size:28px;font-family:var(--f-body);font-weight:800;letter-spacing:-.02em">${x.time} às ${endOf(x.time, x.dur)}</h3></div>`;
      const it = itensDe(x); const quem = x.forName || c.name;
      b = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="pilula" data-k="${pil[0]}">${pil[1]}</span><span class="muted" style="font-size:12.5px">${x.origin === 'site' ? 'Marcado pelo site' : x.origin === 'espera' ? 'Veio da lista de espera' : 'Marcado no painel'} · ${tempo(x.dur)}</span></div>
        <div class="pedido">
          <div class="pedido-quem"><span class="av-k">${esc(initials(quem))}</span><div><small>${x.forName ? 'Quem vai cortar' : 'Cliente'}</small><b>${esc(quem)}</b>${x.forName ? `<span>Pedido feito por ${esc(c.name)}</span>` : ''}</div></div>
          ${x.status === 'realizado' && x.conta ? contaDia(x) : `<div class="pedido-itens"><small>${x.status === 'realizado' ? 'O que foi cobrado' : it.length > 1 ? 'Serviços pedidos' : 'Serviço pedido'}</small>
            ${it.map((y) => `<div class="l"><span class="ico-k p">${svcIcon(y.name).replace('<svg', '<svg width="15" height="15"')}</span><span>${esc(y.name)}</span><b class="num">${money(y.price)}</b></div>`).join('')}
            ${x.discount ? `<div class="l desc"><span></span><span>Desconto</span><b class="num">− ${money(x.discount)}</b></div>` : ''}
            <div class="l tot"><span>${x.status === 'realizado' ? 'Pagou' : 'Total, pago na barbearia'}</span><b class="num">${money(x.price)}</b></div>
            ${x.status === 'realizado' ? `<button type="button" class="link" data-a="fecha-edit" data-id="${x.id}" style="align-self:flex-start">${ic('tag', 15)}Editar valores</button>` : ''}</div>`}
        </div>
        ${x.movedFrom && x.status === 'agendado' ? `<div class="faixa fina" data-t="info"><span class="f-ico">${ic('repeat', 15)}</span><div><strong>Mudou de ${diaTxt(x.movedFrom.slice(0, 10))} às ${x.movedFrom.slice(11, 16)}</strong><p>O cliente trocou o horário pelo site.</p></div></div>` : ''}
        ${x.origin === 'espera' && x.status === 'agendado' ? `<div class="faixa fina" data-t="ok"><span class="f-ico">${ic('bell', 15)}</span><div><strong>Vaga preenchida pela lista de espera</strong><p>Alguém cancelou e o sistema marcou para ${esc(first(c.name))}, que era o primeiro da fila. Ele recebeu a mensagem no WhatsApp.</p></div></div>` : ''}
        ${ladoLembrete(x, c)}
        ${x.status === 'agendado' ? `<div class="acoes"><button type="button" class="btn ok-soft" data-a="st" data-id="${x.id}" data-s="realizado">${ic('check', 16)}Atendido</button><button type="button" class="btn verm" data-a="st" data-id="${x.id}" data-s="faltou">${ic('x', 16)}Não veio</button></div>
          ${V.ladoAsk === 'cancel' ? `<div class="confirma"><span>Cancelar o horário de ${esc(first(c.name))}? A vaga fica livre no site.</span><div><button type="button" class="btn p sim" data-a="st" data-id="${x.id}" data-s="cancelado">Sim, cancelar</button><button type="button" class="btn p" data-a="lado-no">Voltar</button></div></div>` : `<button type="button" class="btn" data-a="lado-ask" data-v="cancel">${ic('ban', 16)}Cancelar agendamento</button>`}`
          : `<button type="button" class="btn" data-a="st" data-id="${x.id}" data-s="agendado">${ic('undo', 16)}Voltar para aguardando</button>`}
        ${c.phone ? `<a class="btn" href="${waLink(c.phone, x.status === 'agendado' ? waMsg(x) : '')}" target="_blank" rel="noopener">${ic('whats', 16)}Chamar no WhatsApp</a>` : ''}
        <button type="button" class="quem-l pedido-cli" data-a="cli" data-id="${c.id}">${avk(c, 36)}<div><small>Quem marcou</small><b>${esc(c.name)}</b><small>${maskPhone(c.phone)} · ver ficha do cliente</small></div>${c.blocked ? '<span class="tag" data-k="vermelho">Bloqueado</span>' : ic('right', 18)}</button>`;
    } else {
      const { arr } = clientStats(); const x = arr.find((y) => y.c.id === d.id);
      if (!x) { V.lado = null; return ''; }
      // Histórico paginado, do mais recente para o mais antigo; no celular, menos por página
      const histTodo = sortAp(live().filter((y) => y.clientId === x.c.id)).reverse();
      const hp = pagina(histTodo, 'hist', matchMedia('(max-width:560px)').matches ? 5 : 8, ' atendimentos'); const hist = hp.itens;
      const fut = live().filter((y) => y.clientId === x.c.id && y.status === 'agendado' && y.date >= TODAY).length;
      h = `<div style="display:flex;flex-direction:column;gap:12px;min-width:0">${V.ladoPrev ? `<button type="button" class="link" data-a="lado-volta" style="align-self:flex-start">${ic('left', 15)}Voltar para ${esc(V.ladoPrev.id)}</button>` : ''}<div style="display:flex;gap:14px;align-items:center;min-width:0">${avk(x.c, 52)}<div style="min-width:0"><h3 style="font-size:22px">${esc(x.c.name)}</h3><span class="muted" style="font-size:13px">Cliente desde ${shortDate(x.c.since)}/${A.parse(x.c.since).getFullYear()}</span></div></div></div>`;
      const pilHist = { agendado: ['azul', 'Marcado'], realizado: ['verde', 'Atendido'], faltou: ['vermelho', 'Não veio'] };
      b = `${x.c.blocked ? `<div class="faixa" data-t="erro"><span class="f-ico">${ic('ban', 17)}</span><div><strong>Bloqueado no site</strong><p>${esc(x.c.blockedReason || 'Bloqueado pelo barbeiro')}. Pelo painel você ainda consegue agendar.</p></div><button type="button" class="btn p ok-soft" data-a="desbloq" data-id="${x.c.id}">Desbloquear</button></div>` : ''}
        ${x.tags.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${x.tags.map(([k, t]) => `<span class="tag" data-k="${k}">${t}</span>`).join('')}</div>` : ''}
        <div class="kv"><div><small>Visitas</small><b>${x.visits}</b></div><div><small>Gastou</small><b>${money0(x.spent)}</b></div><div><small>Faltas</small><b>${x.faltas}</b></div></div>
        ${x.visits ? `<div class="kv"><div><small>Ticket médio</small><b>${money0(x.ticket)}</b></div><div><small>Vem a cada</small><b>${x.cada ? `${x.cada} dias` : '—'}</b></div><div><small>Favorito</small><b>${esc(x.fav || '—')}</b></div></div>` : ''}
        ${fichaFamilia(x.c)}
        ${fichaSenha(x.c)}
        <form id="cliForm" data-id="${x.c.id}" class="form-g" novalidate><div class="campo"><label for="cd-n">Nome</label><div class="entrada" id="e-cdn"><input id="cd-n" value="${esc(x.c.name)}"></div></div>
          <div class="campo"><label for="cd-p">WhatsApp</label><div class="entrada" id="e-cdp">${ic('whats', 18)}<input id="cd-p" value="${esc(maskPhone(x.c.phone))}" data-in="mask" inputmode="tel"></div></div>
          <div class="acoes"><button type="submit" class="btn pri">${ic('check', 16)}Salvar dados</button>${x.c.phone ? `<a class="btn" href="${waLink(x.c.phone)}" target="_blank" rel="noopener">${ic('whats', 16)}WhatsApp</a>` : ''}</div></form>
        <div><span class="lab" id="histTopo" style="font-size:13px;font-weight:700;color:var(--ink-soft)">Histórico${histTodo.length ? ` · ${histTodo.length} ${histTodo.length === 1 ? 'horário' : 'horários'}` : ''}</span><div class="hist" style="margin-top:8px">${hist.map((y) => `<button type="button" data-a="ap" data-id="${y.id}"><b class="num">${shortDate(y.date)}</b><div style="min-width:0"><b>${esc(y.service)}</b><small>${y.time} · ${money0(y.price)}${y.conta && A.mudancasConta(y.conta).length ? ` · <span class="aj">${ic('tag', 11)}ajustado</span>` : y.discount ? ' com desconto' : ''}</small></div><span class="pilula" data-k="${pilHist[y.status][0]}">${pilHist[y.status][1]}</span></button>`).join('') || '<span class="muted" style="font-size:13px">Sem histórico ainda.</span>'}</div><div class="hist-pag">${hp.html}</div></div>
        ${x.c.blocked ? '' : V.ladoAsk === 'block' ? `<div class="confirma"><span>Bloquear ${esc(first(x.c.name))}? Não vai conseguir mais marcar pelo site${fut ? ` e ${fut === 1 ? 'o horário já marcado será cancelado' : `os ${fut} horários já marcados serão cancelados`}` : ''}.</span><div><button type="button" class="btn p sim" data-a="bloq" data-id="${x.c.id}">Sim, bloquear</button><button type="button" class="btn p" data-a="lado-no">Voltar</button></div></div>`
          : `<button type="button" class="btn verm" data-a="lado-ask" data-v="block">${ic('ban', 16)}Bloquear cliente</button>`}`;
    }
    return `<div class="overlay" data-a="lado-x"></div><aside class="lado" role="dialog" aria-modal="true"><div class="folha-topo">${h}<button type="button" class="btn-icone" data-a="lado-x" aria-label="Fechar">${ic('x', 18)}</button></div>${b}</aside>`;
  }

  // Ficha do cliente: quantos horários ele pode marcar no mesmo dia pelo site
  function fichaFamilia(c) {
    const base = baseDia(); const n = famDe(c);
    const opc = [[0, `Normal (${base || 'sem limite'})`], ...[2, 3, 4, 5].filter((v) => !base || v > base).map((v) => [v, String(v)])];
    const at = ativosDe(n);
    const txt = !base ? 'Hoje não tem limite de horários por dia em <b>Proteção contra trote</b>, então todos já podem marcar mais de um.'
      : n ? `<b>${esc(first(c.name))}</b> pode marcar até <b>${n} horários no mesmo dia</b>${at ? ` e ter até <b>${at} marcados ao mesmo tempo</b>` : ''}. No site aparece a pergunta <b>"Para quem é esse horário?"</b>.`
      : `Segue a regra geral: ${base === 1 ? '1 horário' : `${base} horários`} por dia. Libere mais para quem marca para si e para os filhos.`;
    return `<div class="fam-cfg ${n ? 'on' : ''}" id="e-fam"><div class="fam-topo"><span class="ico-k p">${ic('users', 17)}</span><div><b>Agendar para a família</b><small>Horários no mesmo dia pelo site</small></div>${n ? `<span class="tag" data-k="ouro">Liberado</span>` : ''}</div>
      ${base ? `<div class="seg seg-cheio" role="group" aria-label="Horários por dia">${opc.map(([v, l]) => `<button type="button" class="${n === v ? 'on' : ''}" data-a="fam" data-id="${c.id}" data-v="${v}" aria-pressed="${n === v}">${l}</button>`).join('')}</div>` : ''}
      <p>${txt}</p></div>`;
  }

  // Ficha do cliente: senha do site. O barbeiro nunca vê a senha; quando o código do WhatsApp
  // não chega (chip fora do ar), ele gera aqui um código de uso único e passa para o cliente.
  function fichaSenha(c) {
    const s = c.senha; const g = V.codCli && V.codCli.id === c.id ? V.codCli : null;
    const ate = g ? new Date(g.ate) : null;
    const hh = ate ? `${String(ate.getHours()).padStart(2, '0')}:${String(ate.getMinutes()).padStart(2, '0')}` : '';
    const msg = g ? `Olá, ${first(c.name)}! Seu código para criar uma senha nova no site da ${S.settings.shopName} é ${g.codigo}. Vale até ${hh}. Não passe para ninguém.` : '';
    return `<div class="fam-cfg sen-cfg ${s ? '' : 'falta'}"><div class="fam-topo"><span class="ico-k p">${ic('lock', 17)}</span><div><b>Senha do site</b><small>${s ? `Criada ou trocada em ${shortDate(String(s.em).slice(0, 10))}` : 'Ainda não criou a senha'}</small></div>${s ? '<span class="tag" data-k="verde">Protegida</span>' : '<span class="tag" data-k="laranja">Sem senha</span>'}</div>
      ${g ? `<div class="cod-gerado"><small>Código para ${esc(first(c.name))}</small><b class="num">${g.codigo.slice(0, 3)} ${g.codigo.slice(3)}</b><span>Vale até <b>${hh}</b>, uma vez só. Ele usa em <b>"Esqueci minha senha"</b> &gt; <b>"Já tenho o código"</b>.</span>
          ${c.phone ? `<a class="btn p" href="${waLink(c.phone, msg)}" target="_blank" rel="noopener">${ic('whats', 15)}Mandar pelo meu WhatsApp</a>` : ''}</div>`
        : `<p>Você não vê a senha do cliente. Se ele esqueceu e o código não chegou no WhatsApp, gere um código aqui e passe para ele.</p>
          <button type="button" class="btn p" data-a="cod-cli" data-id="${c.id}" style="align-self:flex-start">${ic('shield', 15)}Gerar código para o cliente</button>`}</div>`;
  }

  function ladoLembrete(x, c) {
    const l = lembrete(x);
    const podeMandar = x.status === 'agendado' && x.date >= TODAY && c.phone && waOn() && !(x.remind && ['enviado', 'enviando'].includes(x.remind.status));
    if (!l && !podeMandar) return '';
    const txt = l ? l[1] : 'Lembrete no WhatsApp';
    return `<div class="lado-lembra" data-k="${l ? l[0] : 'cinza'}"><span class="ico-k p">${ic('whats', 16)}</span><div><b>${txt}</b><small>${l && l[0] === 'verde' ? 'Chegou pelo WhatsApp dos lembretes.' : podeMandar ? 'Quer avisar agora? Manda pelo WhatsApp dos lembretes.' : 'Mande pelo seu WhatsApp, com a mensagem pronta.'}</small></div>
      ${podeMandar ? `<button type="button" class="btn p" data-a="lembrar" data-id="${x.id}">${ic('whats', 15)}Mandar agora</button>` : l && l[2] && c.phone ? `<a class="btn p" href="${waLink(c.phone, waMsg(x))}" target="_blank" rel="noopener">${ic('whats', 15)}Mandar à mão</a>` : ''}</div>`;
  }

  // ===== Novo agendamento (encaixe ou cliente que ligou): em passos, igual ao site do cliente =====
  // 1 Dia > 2 Horário > 3 Serviço (um ou mais) > 4 Cliente e confirmar. Tudo dentro da janela.
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const NV_PASSOS = [['Dia', 'cal'], ['Horário', 'clock'], ['Serviço', 'scissors'], ['Cliente', 'user']];
  const NV_MAX_SVC = 4;
  const NV_DIAS = 120; // o barbeiro pode encaixar além do período aberto aos clientes
  const nvSvcs = () => V.nv.svcs.map((id) => S.services.find((s) => s.id === id)).filter(Boolean);
  const nvDur = (l) => l.reduce((t, s) => t + s.dur, 0);
  const nvPreco = (l) => l.reduce((t, s) => t + Number(s.price || 0), 0);
  const nvNomes = (l) => l.map((s) => s.name).join(' + ');
  /** Situação de um dia no calendário da janela: livre, poucas, lotado, fechado ou fora. */
  function nvDia(ds) {
    if (ds < TODAY || ds > A.iso(A.addDays(NOW, NV_DIAS))) return { st: 'fora' };
    const sl = daySlots(ds);
    if (!sl.length) return { st: 'fechado', r: blockedOf(ds) ? 'folga' : 'fechado' };
    const n = freeCount(ds);
    return { st: !n ? 'lotado' : n <= 3 ? 'poucas' : 'livre', n };
  }
  function novoAg() {
    V.menu = false; V.sino = false; V.lado = null;
    V.nv = { step: 1, dir: 0, cid: '', q: '', isNew: false, name: '', phone: '', date: '', time: '', svcs: [], cm: TODAY.slice(0, 8) + '01' };
    render();
  }
  /** Só deixa ir até o passo que já dá para abrir. */
  function nvIr(n, dir) {
    const nv = V.nv; const max = !nv.date ? 1 : !nv.time ? 2 : !nv.svcs.length ? 3 : 4;
    const alvo = Math.min(Math.max(1, n), max);
    nv.dir = dir != null ? dir : Math.sign(alvo - nv.step); nv.step = alvo; paintNv();
    if (alvo === 4 && !nv.cid && !nv.isNew && matchMedia('(min-width:901px)').matches) setTimeout(() => { const f = $('#nv-q'); if (f) f.focus(); }, 60);
  }
  /** Redesenha só o miolo da janela (sem repetir a animação de abrir). */
  function paintNv() {
    const f = $('#nvForm'); if (!f) { render(); return; }
    f.innerHTML = nvMiolo(); f.scrollTop = 0;
  }
  function nvSug(q) {
    q = String(q || '').trim();
    if (q.length < 2) return '';
    const d = digits(q); const nq = norm(q);
    const l = S.clients.filter((c) => norm(c.name).includes(nq) || (d.length >= 3 && c.phone.includes(d)))
      .sort((p, r) => (norm(p.name).startsWith(nq) ? 0 : 1) - (norm(r.name).startsWith(nq) ? 0 : 1) || p.name.localeCompare(r.name)).slice(0, 5);
    return l.map((c) => `<button type="button" data-a="nv-pick" data-id="${c.id}">${avk(c, 30)}<span><b>${esc(c.name)}</b><small>${maskPhone(c.phone)}</small></span></button>`).join('')
      + `<button type="button" class="novo" data-a="nv-new"><span class="ico-k p" style="width:30px;height:30px">${ic('userplus', 16)}</span><span><b>Cadastrar cliente novo</b><small>${l.length ? 'Não é nenhum desses?' : 'Ninguém com esse nome ainda'}</small></span></button>`;
  }
  // ----- passo 1: dia -----
  function nvPasso1() {
    const nv = V.nv; const m = A.parse(nv.cm);
    const f = new Date(m.getFullYear(), m.getMonth(), 1); const last = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    let cells = DOW.map((d) => `<span class="dw">${d.slice(0, 3)}</span>`).join('');
    for (let i = 0; i < f.getDay(); i++) cells += '<span></span>';
    for (let d = 1; d <= last.getDate(); d++) {
      const ds = A.iso(new Date(m.getFullYear(), m.getMonth(), d)); const x = nvDia(ds);
      const rot = x.st === 'fora' ? '' : x.st === 'fechado' ? (x.r === 'folga' ? ', folga' : ', fechado') : x.st === 'lotado' ? ', lotado' : `, ${x.n} livre${x.n === 1 ? '' : 's'}`;
      cells += `<button type="button" class="${nv.date === ds ? 'sel' : ''} ${ds === TODAY ? 'hoje' : ''}" data-st="${x.st}" ${x.st === 'fora' ? 'disabled' : `data-a="nv-dia" data-d="${ds}"`} aria-label="${longDate(ds)}${rot}">${d}${ds === TODAY ? '<small>hoje</small>' : ''}</button>`;
    }
    const min = TODAY.slice(0, 8) + '01'; const lim = A.iso(A.addDays(NOW, NV_DIAS));
    const next = A.iso(new Date(m.getFullYear(), m.getMonth() + 1, 1));
    // Atalhos para o encaixe do dia: hoje e amanhã com quantos horários livres
    const atalho = (ds, t) => { const x = nvDia(ds); const ok = x.st === 'livre' || x.st === 'poucas';
      return `<button type="button" class="nv-at ${nv.date === ds ? 'on' : ''}" data-st="${x.st}" ${ok ? `data-a="nv-dia" data-d="${ds}"` : 'disabled'}><b>${t}</b><small>${x.st === 'fechado' ? 'Fechado' : x.st === 'lotado' ? 'Lotado' : `${x.n} livre${x.n === 1 ? '' : 's'}`}</small></button>`; };
    return `<div class="nv-ats">${atalho(TODAY, 'Hoje')}${atalho(TOMORROW, 'Amanhã')}</div>
      <div class="nv-cal"><div class="nv-mes-cab"><button type="button" class="btn-icone" data-a="nv-cm" data-n="-1" ${nv.cm <= min ? 'disabled' : ''} aria-label="Mês anterior">${ic('left', 16)}</button><b>${cap(MESES[m.getMonth()])} de ${m.getFullYear()}</b><button type="button" class="btn-icone" data-a="nv-cm" data-n="1" ${next > lim ? 'disabled' : ''} aria-label="Próximo mês">${ic('right', 16)}</button></div>
      <div class="nv-mes">${cells}</div></div>
      <div class="legenda"><span data-k="verde"><i></i>Com vagas</span><span data-k="laranja"><i></i>Poucas vagas</span><span data-k="vermelho"><i></i>Lotado</span><span data-k="cinza"><i></i>Fechado</span></div>`;
  }
  // ----- passo 2: horário -----
  function nvPasso2() {
    const nv = V.nv; const bz = busy(nv.date); const sl = daySlots(nv.date).filter((t) => !isPast(nv.date, t));
    const livres = sl.filter((t) => !bz.has(t)).length;
    const quem = (t) => { const x = S.appts.find((y) => y.date === nv.date && y.status !== 'cancelado' && A.toMin(y.time) <= A.toMin(t) && A.toMin(t) < A.toMin(y.time) + y.dur); return x ? first(cById(x.clientId).name) : ''; };
    const grp = (t, l) => (l.length ? `<div class="nv-per"><span>${t}</span><div class="nv-horas">${l.map((x) => { const oc = bz.has(x); const q = oc ? quem(x) : '';
      return `<button type="button" class="nv-hora ${oc ? 'ocup' : ''} ${nv.time === x ? 'sel' : ''}" ${oc ? 'disabled' : `data-a="nv-hora" data-t="${x}"`} aria-label="${x}${oc ? `, ocupado${q ? ' com ' + esc(q) : ''}` : ', livre'}" ${q ? `title="Ocupado · ${esc(q)}"` : ''}><span class="t">${x}</span>${oc && q ? `<small>${esc(q)}</small>` : ''}</button>`; }).join('')}</div></div>` : '');
    if (!livres) return `<div class="faixa" data-t="aviso"><span class="f-ico">${ic('alert', 18)}</span><div><strong>${sl.length ? 'Esse dia está cheio' : 'Os horários de hoje já passaram'}</strong><p>Volte e escolha outro dia.</p></div></div>`;
    return `<div class="nv-info"><span class="pilula" data-k="${livres <= 3 ? 'laranja' : 'verde'}">${livres} horário${livres === 1 ? '' : 's'} livre${livres === 1 ? '' : 's'}</span><div class="legenda"><span data-k="verde"><i></i>Livre</span><span data-k="vermelho"><i></i>Ocupado</span></div></div>
      ${grp('Manhã', sl.filter((x) => A.toMin(x) < 720))}${grp('Tarde', sl.filter((x) => A.toMin(x) >= 720 && A.toMin(x) < 1080))}${grp('Noite', sl.filter((x) => A.toMin(x) >= 1080))}
      ${hasLunch() ? `<div class="nv-nota">${ic('coffee', 14)}Almoço das ${S.settings.lunchStart} às ${S.settings.lunchEnd}</div>` : ''}`;
  }
  // ----- passo 3: serviço (um ou mais) -----
  function nvPasso3() {
    const nv = V.nv; const l = nvSvcs(); const base = nvDur(l);
    const noFit = S.services.filter((s) => !nv.svcs.includes(s.id) && !fits(nv.date, nv.time, base + s.dur));
    const cheio = l.length >= NV_MAX_SVC;
    const soma = l.length ? `<div class="nv-soma"><div><small>${l.length === 1 ? '1 serviço' : `${l.length} serviços`}</small><b>${esc(nvNomes(l))}</b><span>${ic('clock', 13)}${tempo(base)} · ${nv.time} às ${endOf(nv.time, base)}</span></div><b class="preco num">${money(nvPreco(l))}</b></div>` : '';
    return `${soma}
      ${noFit.length ? `<div class="nv-nota erro">${ic('ban', 14)}${noFit.length === 1 ? '1 serviço não cabe' : `${noFit.length} serviços não cabem`} ${l.length ? 'junto' : `às ${nv.time}`}. Estão em vermelho.</div>` : ''}
      <div class="nv-svcs">${S.services.map((s) => { const on = nv.svcs.includes(s.id); const nc = noFit.includes(s); const trava = !on && (nc || cheio);
        return `<button type="button" class="nv-svc ${on ? 'sel' : ''} ${nc ? 'nao-cabe' : ''}" data-a="nv-svc" data-id="${s.id}" aria-pressed="${on}" ${trava ? 'aria-disabled="true"' : ''}>
        <span class="ico-k">${svcIcon(s.name).replace('<svg', '<svg width="17" height="17"')}</span><span class="nv-svc-t"><b>${esc(s.name)}</b><small>${nc ? `${ic('ban', 12)}${l.length ? 'Não cabe junto' : 'Não cabe'}` : on ? `${ic('check', 12)}Escolhido · ${tempo(s.dur)}` : l.length ? `${ic('plus', 12)}Somar · +${tempo(s.dur)}` : `${tempo(s.dur)} · até ${endOf(nv.time, s.dur)}`}</small></span>
        <span class="preco num">${l.length && !on ? '+ ' : ''}${money0(s.price)}</span></button>`; }).join('')}</div>
      <div class="nv-nota">${ic('plus', 14)}Fez mais de uma coisa? Toque em outro serviço para somar (até ${NV_MAX_SVC}).</div>`;
  }
  // ----- passo 4: cliente e confirmar -----
  function nvPasso4() {
    const nv = V.nv; const l = nvSvcs(); const dur = nvDur(l);
    let cli;
    if (nv.cid) { const c = cById(nv.cid); cli = `<div class="nv-cli-ok">${avk(c, 38)}<span class="nv-cli-t"><b>${esc(c.name)}</b><small>${maskPhone(c.phone)}${c.blocked ? ' · bloqueado no site' : ''}</small></span><button type="button" class="link" data-a="nv-clear">${ic('repeat', 14)}Trocar</button></div>`; }
    else if (nv.isNew) cli = `<div class="duas"><div class="entrada" id="e-nvn">${ic('user', 18)}<input id="nv-name" data-in="nv-name" value="${esc(nv.name)}" placeholder="Nome e sobrenome" autocomplete="off" aria-label="Nome do cliente"></div><div class="entrada" id="e-nvp">${ic('whats', 18)}<input id="nv-phone" data-in="nv-phone" value="${esc(maskPhone(nv.phone))}" placeholder="WhatsApp com DDD" inputmode="tel" autocomplete="off" aria-label="WhatsApp do cliente"></div></div><button type="button" class="link" data-a="nv-clear" style="align-self:flex-start">${ic('search', 15)}Buscar cliente cadastrado</button>`;
    else cli = `<div class="entrada" id="e-nvq">${ic('search', 18)}<input id="nv-q" data-in="nv-q" placeholder="Digite o nome ou o WhatsApp" value="${esc(nv.q)}" autocomplete="off" aria-controls="nvSug" aria-label="Buscar cliente"></div><div class="sugest" id="nvSug">${nvSug(nv.q)}</div>`;
    return `<div class="campo"><span class="lab">${nv.isNew ? 'Cliente novo' : 'Quem vai ser atendido'}</span>${cli}</div>
      <div class="nv-ticket"><div class="nv-tk-topo"><div><small>${cap(longDate(nv.date))}</small><b class="num">${nv.time} <i>às ${endOf(nv.time, dur)}</i></b></div><span class="tag">${ic('clock', 12)}${tempo(dur)}</span></div>
        <div class="nv-tk-itens">${l.map((s) => `<div><span>${esc(s.name)}</span><b class="num">${money(s.price)}</b></div>`).join('')}</div>
        <div class="nv-tk-tot"><span>Total</span><b class="preco num">${money(nvPreco(l))}</b></div></div>`;
  }
  function nvMiolo() {
    const nv = V.nv; const l = nvSvcs();
    const c = nv.cid ? cById(nv.cid) : null;
    const valor = [nv.date ? `${DOW[A.parse(nv.date).getDay()]}, ${shortDate(nv.date)}` : '', nv.time || '', l.length > 1 ? `${l.length} serviços` : l.length ? l[0].name : '', c ? first(c.name) : nv.isNew && nv.name.trim() ? first(nv.name.trim()) : ''];
    const tit = ['Qual dia?', 'Qual horário?', 'O que vai fazer?', 'Para quem é?'][nv.step - 1];
    const sub = ['Toque em um dia com vaga.', nv.date ? cap(longDate(nv.date)) : '', nv.time ? `${cap(longDate(nv.date))} às ${nv.time}` : '', 'Busque o cliente ou cadastre na hora.'][nv.step - 1];
    const stepper = `<ol class="nv-passos" aria-label="Passos do agendamento">${NV_PASSOS.map(([t], k) => {
      const n = k + 1; const atual = n === nv.step; const feito = n < nv.step || (n === 3 && l.length) || (n === 4 && valor[3]); const pode = n < nv.step || (n > nv.step && valor[n - 2] && (n < 4 || l.length));
      return `<li class="wp ${feito && !atual ? 'feito' : ''} ${atual ? 'atual' : ''}">${pode ? `<button type="button" data-a="nv-passo" data-n="${n}" aria-label="Ir para ${t}">` : '<div>'}
        <span class="n">${feito && !atual ? ic('check', 13) : n}</span><span class="wp-t"><b>${t}</b><small>${esc(valor[k] || (atual ? 'Agora' : ''))}</small></span>${pode ? '</button>' : '</div>'}</li>`;
    }).join('')}</ol>`;
    const corpo = [nvPasso1, nvPasso2, nvPasso3, nvPasso4][nv.step - 1]();
    const anim = nv.dir ? (nv.dir > 0 ? 'vai' : 'volta') : ''; nv.dir = 0;
    const pronto = nv.step === 3 ? l.length > 0 : nv.step === 4;
    const rodape = nv.step >= 3 ? `<div class="nv-rodape">
        <div class="nv-rod-txt"><small>${esc(nv.step === 3 ? (l.length ? `${valor[0]} · ${nv.time} · ${tempo(nvDur(l))}` : 'Escolha um ou mais serviços') : `${c ? c.name : nv.isNew && nv.name.trim() ? A.tidyName(nv.name) : 'Falta o cliente'} · ${valor[0]} às ${nv.time}`)}</small><b class="preco num">${money(nvPreco(l))}</b></div>
        ${nv.step === 3 ? `<button type="button" class="btn pri ${pronto ? '' : 'apagado'}" data-a="nv-seguir">Continuar${ic('right', 17)}</button>` : `<button type="submit" class="btn pri">${ic('check', 17)}Agendar</button>`}</div>` : '';
    return `<div class="folha-topo"><div><h3>Novo agendamento</h3><p>Para encaixe ou cliente que ligou.</p></div><button type="button" class="btn-icone" data-a="nv-x" aria-label="Fechar">${ic('x', 18)}</button></div>
      <div class="nv-topo">${stepper}<div class="nv-barra" aria-hidden="true"><i style="width:${((nv.step - 1) / 3) * 100}%"></i></div></div>
      <div class="nv-tit ${anim}"><div class="nv-linha">${nv.step > 1 ? `<button type="button" class="nv-volta" data-a="nv-passo" data-n="${nv.step - 1}">${ic('left', 15)}Voltar para ${NV_PASSOS[nv.step - 2][0].toLowerCase()}</button>` : ''}<small>Passo ${nv.step} de 4</small></div><h4>${tit}</h4>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
      <div class="nv-corpo ${anim}" id="nvCorpo">${corpo}</div>${rodape}`;
  }
  function vNovo() {
    return `<div class="overlay" data-a="nv-x"></div><form class="janela nv" id="nvForm" novalidate role="dialog" aria-modal="true" aria-label="Novo agendamento">${nvMiolo()}</form>`;
  }

  // ===== Fechar atendimento: o que o cliente agendou x o que foi feito, com o motivo de cada mudança =====
  // Fica tudo guardado no atendimento (x.conta) e aparece no histórico do painel e do site do cliente.
  const MOT = {
    sobe: ['Ficou devendo da última vez', 'Deu mais trabalho', 'Preço combinado'],
    desce: ['Serviço mais simples', 'Cortesia', 'Preço combinado'],
    tira: ['Não foi feito', 'Cliente desistiu', 'Fica para a próxima'],
    desc: ['Cliente fiel', 'Aniversário', 'Promoção', 'Combinado na hora'],
    edit: ['Valor lançado errado', 'Cliente pagou diferente', 'Esqueci um serviço'],
  };
  /** O que o cliente marcou, antes de qualquer ajuste do barbeiro. */
  const previstoDe = (x) => (x.conta && x.conta.previsto ? x.conta.previsto : { items: itensDe(x), total: subDe(x) });
  const r2 = (v) => Math.round(Number(v || 0) * 100) / 100;
  function abrirFecha(id, edit) {
    const x = S.appts.find((y) => y.id === id); if (!x) return;
    const c = x.conta; let items; let tirados = []; let dTipo = 'R$', dVal = '', dMot = '';
    if (c) {
      items = c.feitos.map((f) => ({ sid: f.serviceId || '', name: f.name, price: num2(f.price), base0: f.base, mot: f.motivo || '',
        orig: f.tipo === 'agendado' ? { sid: f.serviceId || '', name: f.name, price: f.base } : f.tipo === 'trocado' && f.de ? { sid: f.de.serviceId || '', name: f.de.name, price: f.de.price } : null }));
      tirados = (c.tirados || []).map((t) => ({ sid: t.serviceId || '', name: t.name, price: t.price, mot: t.motivo || '' }));
      if (c.desconto) { dTipo = c.desconto.tipo; dVal = c.desconto.tipo === '%' ? String(c.desconto.pct).replace('.', ',') : num2(c.desconto.valor); dMot = c.desconto.motivo || ''; }
    } else {
      items = itensDe(x).map((it) => ({ sid: it.serviceId || '', name: it.name, price: num2(it.price), mot: '', orig: { sid: it.serviceId || '', name: it.name, price: Number(it.price) } }));
      if (x.discount) dVal = num2(x.discount);
    }
    V.fecha = { id, edit: !!edit, items, tirados, dTipo, dVal, dMot, edMot: '', tentou: false };
    V.menu = false; V.sino = false; V.cancel = null; render();
  }
  const ehOrig = (it) => it.orig && (it.orig.sid ? it.orig.sid === it.sid : it.orig.name === it.name);
  const tipoDe = (it) => (ehOrig(it) ? 'agendado' : it.orig ? 'trocado' : 'acrescentado');
  /** Preço de referência do item: o que o cliente agendou ou o da tabela. Extra avulso não tem. */
  function baseDe(it) {
    if (ehOrig(it)) return Number(it.orig.price);
    const sv = it.sid && S.services.find((y) => y.id === it.sid);
    return sv ? Number(sv.price) : it.sid && it.base0 != null ? Number(it.base0) : null;
  }
  const difDe = (it) => { const b = baseDe(it); return b == null ? 0 : r2(pf(it.price) - b); };
  function contaFecha() {
    const f = V.fecha; const sub = f.items.reduce((s, it) => s + pf(it.price), 0);
    const dv = pf(f.dVal);
    const desc = Math.round(Math.min(sub, Math.max(0, f.dTipo === '%' ? (sub * Math.min(dv, 100)) / 100 : dv)) * 100) / 100;
    return { sub, desc, total: Math.round((sub - desc) * 100) / 100 };
  }
  /** A conta como vai ser guardada: o agendado, o feito (com motivos), o que saiu e o desconto. */
  function montaConta() {
    const f = V.fecha; const x = S.appts.find((y) => y.id === f.id); const { desc, total } = contaFecha();
    const feitos = f.items.map((it) => {
      const tipo = tipoDe(it); const b = baseDe(it); const mud = b != null && difDe(it) !== 0;
      return { serviceId: it.sid || null, name: String(it.name).trim(), price: r2(pf(it.price)), base: b, tipo, de: tipo === 'trocado' ? { serviceId: it.orig.sid || null, name: it.orig.name, price: it.orig.price } : null, motivo: mud ? it.mot.trim() : '' };
    });
    const tirados = f.tirados.map((t) => ({ serviceId: t.sid || null, name: t.name, price: t.price, motivo: t.mot.trim() }));
    const desconto = desc > 0 ? { tipo: f.dTipo, pct: f.dTipo === '%' ? Math.min(pf(f.dVal), 100) : null, valor: desc, motivo: f.dMot.trim() } : null;
    const antes = x.conta ? x.conta.edicoes || [] : [];
    const edicoes = f.edit ? [...antes, { at: new Date().toISOString(), motivo: f.edMot.trim(), de: x.price, para: total }] : antes;
    return { previsto: previstoDe(x), feitos, tirados, desconto, total, edicoes };
  }
  function fechaTotal() {
    const f = V.fecha; const x = S.appts.find((y) => y.id === f.id); const { sub, desc, total } = contaFecha();
    const prev = previstoDe(x).total;
    const base = f.edit ? x.price : prev; const dif = Math.round((total - base) * 100) / 100;
    const difTxt = !dif ? '' : f.edit ? `${money(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'} do que estava no financeiro` : `${money(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'} do que o cliente agendou`;
    return `<div class="l prev"><span>Agendado pelo cliente</span><b class="num">${money(prev)}</b></div>
      <div class="l"><span>Serviços feitos (${f.items.length})</span><b class="num">${money(sub)}</b></div>
      ${desc ? `<div class="l desc"><span>Desconto${f.dTipo === '%' && pf(f.dVal) ? ` de ${String(Math.min(pf(f.dVal), 100)).replace('.', ',')}%` : ''}</span><b class="num">− ${money(desc)}</b></div>` : ''}
      <div class="l tot"><span>Total que entra no caixa</span><b class="num">${money(total)}</b></div>
      ${difTxt ? `<span class="dif" data-k="${dif > 0 ? 'verde' : 'laranja'}">${ic(dif > 0 ? 'trend' : 'down', 14)}${difTxt}</span>` : ''}`;
  }
  /** Campo de motivo: chips com os motivos mais comuns e um campo para escrever. */
  function motivo(k, val, chips, ph) {
    const falta = V.fecha.tentou && !String(val || '').trim();
    return `<div class="motivo ${falta ? 'falta' : ''}" id="mot-${k}"><div class="entrada mini">${ic('info', 15)}<input data-mot="${k}" value="${esc(val || '')}" placeholder="${ph}" maxlength="120" aria-label="${ph}"></div>
      <div class="mot-chips">${chips.map((t) => `<button type="button" class="chip ${val === t ? 'on' : ''}" data-a="mot" data-k="${k}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`;
  }
  /** Embaixo de cada item: se foi trocado, acrescentado ou se o preço mudou (e aí pede o motivo). */
  function notaItem(it, i) {
    const tipo = tipoDe(it); const b = baseDe(it); const d = difDe(it); let h = '';
    if (tipo === 'trocado') h += `<span class="tag" data-k="azul">${ic('repeat', 12)}No lugar de ${esc(it.orig.name)}</span>`;
    if (tipo === 'acrescentado') h += `<span class="tag" data-k="verde">${ic('plus', 12)}${it.sid ? 'Acrescentado na hora' : 'Extra'}</span>`;
    if (d) h += `<span class="tag" data-k="ouro">${ic('tag', 12)}${money(b)} → ${money(pf(it.price))} (${d > 0 ? '+' : '−'}${money(Math.abs(d))})</span>`;
    return (h ? `<div class="fecha-tags">${h}</div>` : '') + (d ? motivo('i' + i, it.mot, d > 0 ? MOT.sobe : MOT.desce, d > 0 ? 'Por que cobrou a mais? (obrigatório)' : 'Por que cobrou a menos? (obrigatório)') : '');
  }
  function fechaAviso() {
    const f = V.fecha; const x = S.appts.find((y) => y.id === f.id); const c = cById(x.clientId);
    const conta = montaConta(); const mud = A.mudancasConta(conta);
    if (!f.edit && !mud.length) return `<div class="fecha-aviso calmo">${ic('check', 16)}<p>Igual ao que ${esc(first(c.name))} agendou. Fica no histórico dele assim.</p></div>`;
    if (f.edit && !f.edMot.trim()) return `<div class="fecha-aviso">${ic('bell', 16)}<div><b>${esc(first(c.name))} vai ser avisado no sininho do site</b><p>Escreva o motivo da mudança para ele entender.</p></div></div>`;
    const av = A.avisoConta(conta, { date: x.date, time: x.time, edit: f.edit });
    return `<div class="fecha-aviso">${ic('bell', 16)}<div><b>${esc(first(c.name))} vai ver no histórico e receber no sininho:</b><p><i>${esc(av.titulo)}</i> · ${esc(av.texto)}</p></div></div>`;
  }
  function paintFecha() {
    const f = V.fecha;
    const t = $('#fechaTotal'); if (t) t.innerHTML = fechaTotal();
    f.items.forEach((it, i) => { const n = $('#fn-' + i); if (n) { const tem = !!n.querySelector('input:focus'); if (!tem) n.innerHTML = notaItem(it, i); } });
    const dm = $('#fdMot'); if (dm && !dm.querySelector('input:focus')) dm.innerHTML = contaFecha().desc ? motivo('d', f.dMot, MOT.desc, 'Motivo do desconto (obrigatório)') : '';
    const av = $('#fechaAviso'); if (av) av.innerHTML = fechaAviso();
    const b = $('#fechaOk'); if (b) b.innerHTML = `${ic('check', 18)}${f.edit ? 'Salvar valores' : 'Confirmar atendimento'} · ${money(contaFecha().total)}`;
  }
  function vFecha() {
    const f = V.fecha; const x = S.appts.find((y) => y.id === f.id);
    if (!x) { V.fecha = null; return ''; }
    const c = cById(x.clientId); const prev = previstoDe(x);
    const usados = new Set(f.items.map((it) => it.sid).filter(Boolean));
    const faltam = S.services.filter((sv) => !usados.has(sv.id));
    const itens = f.items.map((it, i) => `<div class="fecha-it-w"><div class="fecha-it">
        <span class="ico-k p">${svcIcon(it.name || 'outro').replace('<svg', '<svg width="16" height="16"')}</span>
        ${it.sid ? `<div class="entrada mini sel"><select data-fi="${i}" data-k="sid" aria-label="Serviço ${i + 1}">${S.services.filter((sv) => sv.id === it.sid || !usados.has(sv.id)).map((sv) => `<option value="${sv.id}" ${sv.id === it.sid ? 'selected' : ''}>${esc(sv.name)}</option>`).join('')}${S.services.some((sv) => sv.id === it.sid) ? '' : `<option value="${esc(it.sid)}" selected>${esc(it.name)}</option>`}</select></div>`
          : `<div class="entrada mini"><input data-fi="${i}" data-k="name" value="${esc(it.name)}" placeholder="Ex.: Pomada, hidratação" maxlength="60" aria-label="O que foi feito"></div>`}
        <div class="entrada mini preco"><span class="muted">R$</span><input data-fi="${i}" data-k="price" value="${esc(it.price)}" inputmode="decimal" aria-label="Valor de ${esc(it.name || 'item')}"></div>
        <button type="button" class="btn-icone" data-a="fi-del" data-v="${i}" ${f.items.length < 2 ? 'disabled' : ''} aria-label="Tirar ${esc(it.name || 'item')}" title="Tirar">${ic('trash', 16)}</button></div>
        <div class="fecha-nota" id="fn-${i}">${notaItem(it, i)}</div></div>`).join('');
    const tirados = f.tirados.map((t, j) => `<div class="fecha-tirado"><div class="fecha-tir-l"><span class="ico-k p">${ic('x', 14)}</span><s>${esc(t.name)}</s><s class="num">${money(t.price)}</s><button type="button" class="link" data-a="ti-volta" data-v="${j}">${ic('undo', 14)}Devolver</button></div>
        ${motivo('t' + j, t.mot, MOT.tira, 'Por que saiu? (obrigatório)')}</div>`).join('');
    const rap = [['%', '5', '5%'], ['%', '10', '10%'], ['R$', '5', 'R$ 5'], ['R$', '10', 'R$ 10']];
    return `<div class="overlay" data-a="fecha-x"></div><form class="janela fecha" id="fechaForm" novalidate role="dialog" aria-modal="true" aria-label="${f.edit ? 'Editar valores' : 'Fechar atendimento'}">
      <div class="folha-topo"><div><h3>${f.edit ? 'Editar valores' : 'Fechar atendimento'}</h3><p>${f.edit ? 'Corrija o que foi cobrado. O cliente é avisado e o financeiro muda junto.' : 'Confira o que foi feito. Toda mudança fica no histórico, com o motivo.'}</p></div><button type="button" class="btn-icone" data-a="fecha-x" aria-label="Fechar">${ic('x', 18)}</button></div>
      <div class="fecha-cli">${avk(c, 44)}<div><b>${esc(c.name)}</b><small>${cap(diaTxt(x.date))} às ${x.time} · agendou ${esc(prev.items.map((it) => it.name).join(' + '))} · ${money(prev.total)}</small></div></div>
      <div class="campo"><span class="lab">O que foi feito</span><div class="fecha-itens">${itens}</div>
        ${tirados ? `<div class="fecha-tirados"><small class="mini-lab">Tirado do que ele agendou</small>${tirados}</div>` : ''}
        <div class="fecha-add">${faltam.map((sv) => { const volta = f.tirados.findIndex((t) => t.sid === sv.id); return `<button type="button" class="chip" data-a="fi-add" data-id="${sv.id}">${ic(volta >= 0 ? 'undo' : 'plus', 14)}${esc(sv.name)}<b>${money0(sv.price)}</b></button>`; }).join('')}<button type="button" class="chip tracejado" data-a="fi-outro">${ic('plus', 14)}Outro (produto, extra)</button></div></div>
      <div class="campo"><span class="lab">Desconto</span><div class="fecha-desc">
        <div class="seg"><button type="button" class="${f.dTipo === 'R$' ? 'on' : ''}" data-a="fd-tipo" data-v="R$">R$</button><button type="button" class="${f.dTipo === '%' ? 'on' : ''}" data-a="fd-tipo" data-v="%">%</button></div>
        <div class="entrada mini" id="e-fd"><span class="muted">${f.dTipo === '%' ? '%' : 'R$'}</span><input id="fd-val" data-fd="1" value="${esc(f.dVal)}" inputmode="decimal" placeholder="${f.dTipo === '%' ? '0' : '0,00'}" aria-label="Valor do desconto"></div>
        <div class="chips fecha-rap">${rap.map(([t, v, r]) => `<button type="button" class="chip ${f.dTipo === t && pf(f.dVal) === Number(v) ? 'on' : ''}" data-a="fd-rap" data-t="${t}" data-v="${v}">${r}</button>`).join('')}${pf(f.dVal) ? '<button type="button" class="link" data-a="fd-rap" data-t="R$" data-v="">Tirar desconto</button>' : ''}</div></div>
        <div id="fdMot">${contaFecha().desc ? motivo('d', f.dMot, MOT.desc, 'Motivo do desconto (obrigatório)') : ''}</div></div>
      ${f.edit ? `<div class="campo"><span class="lab">Por que está mudando? <small class="muted">(o cliente vê)</small></span>${motivo('e', f.edMot, MOT.edit, 'Motivo da mudança (obrigatório)')}</div>` : ''}
      <div class="conta fecha-total" id="fechaTotal" aria-live="polite">${fechaTotal()}</div>
      <div id="fechaAviso">${fechaAviso()}</div>
      <div class="fecha-bts"><button type="button" class="btn" data-a="fecha-x">Voltar</button><button type="submit" class="btn verde" id="fechaOk">${ic('check', 18)}${f.edit ? 'Salvar valores' : 'Confirmar atendimento'} · ${money(contaFecha().total)}</button></div></form>`;
  }
  function salvarFecha() {
    const f = V.fecha; const x = S.appts.find((y) => y.id === f.id); if (!x) return;
    const ruim = f.items.findIndex((it) => !String(it.name).trim());
    if (ruim >= 0) { alerta('erro', 'Falta o nome do item', 'Escreva o que foi feito ou vendido. Ex.: Pomada.'); const i = document.querySelector(`[data-fi="${ruim}"][data-k="name"]`); if (i) { marcar(i.closest('.entrada')); i.focus(); } return; }
    // Todo ajuste precisa de motivo: preço diferente, serviço tirado, desconto e a edição de um atendimento já fechado
    const { desc, total } = contaFecha();
    const faltas = [];
    f.items.forEach((it, i) => { if (difDe(it) && !it.mot.trim()) faltas.push(['i' + i, `Por que ${it.name} ficou ${difDe(it) > 0 ? 'mais caro' : 'mais barato'}?`]); });
    f.tirados.forEach((t, j) => { if (!t.mot.trim()) faltas.push(['t' + j, `Por que ${t.name} saiu?`]); });
    if (desc && !f.dMot.trim()) faltas.push(['d', 'Qual o motivo do desconto?']);
    if (f.edit && !f.edMot.trim()) faltas.push(['e', 'Por que está mudando os valores?']);
    if (faltas.length) {
      f.tentou = true; render();
      alerta('erro', 'Falta o motivo', `${faltas[0][1]} Fica no histórico e o cliente também vê.`);
      const el = $('#mot-' + faltas[0][0]); if (el) { marcar(el); const i = el.querySelector('input'); if (i) i.focus(); }
      return;
    }
    const conta = montaConta();
    const items = conta.feitos.map((it) => ({ serviceId: it.serviceId, name: it.name, price: it.price }));
    const c = cById(x.clientId); const edit = f.edit; const antes = x.status;
    const avisa = edit || A.mudancasConta(conta).length;
    act(() => api('PATCH', '/api/admin/agendamentos/' + x.id, { status: 'realizado', items, discount: desc, conta: { feitos: conta.feitos, tirados: conta.tirados, desconto: conta.desconto, motivoEdicao: edit ? f.edMot.trim() : '' } }), () => {
      V.fecha = null;
      const nomes = items.map((it) => it.name).join(' + ');
      const aviso = avisa ? ` ${first(c.name)} foi avisado no sininho do site.` : '';
      if (edit) alerta('ok', 'Valores atualizados', `${first(c.name)} · ${nomes} · ${money(total)}. O financeiro já mudou.${aviso}`);
      else alerta('ok', `${first(c.name)} atendido!`, `${nomes} · ${money(total)} entrou no ${x.date === TODAY ? 'caixa de hoje' : 'financeiro'}.${aviso}`, [{ r: 'Desfazer', fn: () => act(() => api('PATCH', '/api/admin/agendamentos/' + x.id, { status: antes }), () => alerta('info', 'Pronto, desfeito', 'O horário voltou para aguardando.')) }], 6000);
    });
  }

  /** Histórico do atendimento: o que foi agendado, o que foi feito e por quê (ficha do pedido). */
  function contaDia(x) {
    const c = x.conta; const mud = A.mudancasConta(c);
    const prev = c.previsto; const tit = (t) => `<small class="mini-lab">${t}</small>`;
    const linha = (ico, nome, val, nota, cls = '') => `<div class="l ${cls}"><span class="ico-k p">${ico}</span><span>${nome}${nota ? `<em>${nota}</em>` : ''}</span><b class="num">${val}</b></div>`;
    const feitos = c.feitos.map((f) => {
      const notas = [];
      if (f.tipo === 'trocado') notas.push(`No lugar de ${esc(f.de.name)}`);
      if (f.tipo === 'acrescentado') notas.push(f.serviceId ? 'Acrescentado na hora' : 'Extra');
      if (A.mudouPreco(f)) notas.push(`${money(f.base)} → ${money(f.price)}${f.motivo ? ` · ${esc(f.motivo)}` : ''}`);
      return linha(svcIcon(f.name).replace('<svg', '<svg width="15" height="15"'), esc(f.name), money(f.price), notas.join(' · '), f.tipo !== 'agendado' || A.mudouPreco(f) ? 'mudou' : '');
    }).join('');
    const tirados = (c.tirados || []).map((t) => linha(ic('x', 14), `<s>${esc(t.name)}</s>`, `<s>${money(t.price)}</s>`, `Tirado${t.motivo ? ` · ${esc(t.motivo)}` : ''}`, 'tirado')).join('');
    const d = c.desconto && c.desconto.valor > 0 ? `<div class="l desc"><span></span><span>Desconto${c.desconto.tipo === '%' ? ` de ${A.pctTxt(c.desconto.pct)}` : ''}${c.desconto.motivo ? `<em>${esc(c.desconto.motivo)}</em>` : ''}</span><b class="num">− ${money(c.desconto.valor)}</b></div>` : '';
    const dif = r2(c.total - prev.total);
    const eds = (c.edicoes || []).map((e) => `<li><b>Editado ${diaTxt(e.at.slice(0, 10))} às ${hm(e.at)}</b><span>${money(e.de)} → ${money(e.para)} · ${esc(e.motivo)}</span>${e.visto ? `<small data-k="verde">${ic('check', 12)}Cliente viu</small>` : `<small>${ic('bell', 12)}Cliente avisado</small>`}</li>`).join('');
    return `<div class="pedido-itens conta-dia">
        ${tit('Agendado pelo cliente')}<div class="cd-prev"><span>${esc(prev.items.map((it) => it.name).join(' + '))}</span><b class="num">${money(prev.total)}</b></div>
        ${tit(mud.length ? 'O que foi feito' : 'O que foi feito · igual ao agendado')}${feitos}${tirados}${d}
        <div class="l tot"><span>Pagou</span><b class="num">${money(c.total)}</b></div>
        ${dif ? `<span class="dif" data-k="${dif > 0 ? 'verde' : 'laranja'}">${ic(dif > 0 ? 'trend' : 'down', 13)}${money(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'} do que o agendado</span>` : ''}
        ${eds ? `${tit('Mudanças depois de fechado')}<ul class="cd-eds">${eds}</ul>` : ''}
        <button type="button" class="link" data-a="fecha-edit" data-id="${x.id}" style="align-self:flex-start">${ic('tag', 15)}Editar valores</button></div>`;
  }

  // ===== Ações =====
  const put = (path, body) => api('PUT', path, body);
  function setStatus(id, s, quiet) {
    const x = S.appts.find((y) => y.id === id); if (!x) return;
    const c = cById(x.clientId); const prev = x.status;
    V.cancel = null; V.ladoAsk = null;
    act(() => api('PATCH', '/api/admin/agendamentos/' + id, { status: s }), (r) => {
      if (quiet) { alerta('info', 'Pronto, desfeito', 'O horário voltou para aguardando.'); return; }
      if (s === 'realizado') alerta('ok', `${first(c.name)} atendido!`, `${x.service} · ${money(x.price)} entrou no ${x.date === TODAY ? 'caixa de hoje' : 'financeiro'}.`, [{ r: 'Desfazer', fn: () => setStatus(id, prev, true) }], 6000);
      else if (s === 'faltou') {
        const bl = r && r.blockedClient;
        alerta('aviso', `${c.name} não compareceu`, bl ? `${first(c.name)} faltou ${S.settings.autoBlock === 1 ? '1 vez' : S.settings.autoBlock + ' vezes seguidas'} e foi bloqueado no site. Para liberar, abra a ficha do cliente.` : 'A falta foi registrada no cadastro do cliente.', [{ r: 'Desfazer', fn: () => setStatus(id, prev, true) }]);
      } else if (s === 'cancelado') alerta('ok', 'Horário cancelado', `A vaga de ${diaTxt(x.date)} às ${x.time} ficou livre no site.`);
      else alerta('info', 'Voltou para aguardando', `${first(c.name)} · ${diaTxt(x.date)} às ${x.time}.`);
    });
  }
  function irPara(sec, extra) {
    if (V.sec === 'cfg' && sec !== 'cfg' && dirty()) {
      alerta('aviso', 'Você tem mudanças não salvas', 'Salve antes de sair das configurações para não perder o que mudou.', [
        { r: 'Salvar e sair', fn: async () => { if (await salvarCfg()) irPara(sec, extra); } },
        { r: 'Sair sem salvar', fn: () => { V.draft = null; irPara(sec, extra); } },
      ]);
      marcar('#salvarBarra', 'aviso');
      V.menu = false; render(); return;
    }
    if (sec !== 'cfg') V.draft = null;
    const de = V.sec; const gaveta = V.menu;
    V.sec = sec; V.menu = false; V.sino = false; V.lado = null; V.cancel = null; V.despAsk = null;
    if (extra) extra();
    const vai = () => { render(); window.scrollTo({ top: 0 }); };
    // no celular a gaveta fecha na hora; a tela atual sai para o lado e a nova entra
    if (de === sec) { vai(); return; }
    if (gaveta) $('#overlay').innerHTML = '';
    window.U.mov.trocaTela('.p-main', Math.sign(SECS.indexOf(sec) - SECS.indexOf(de)), vai);
  }

  document.addEventListener('submit', (e) => {
    const f = e.target; e.preventDefault();
    if (f.id === 'loginForm') {
      Som.unlock();
      const user = $('#l-user').value.trim(), pass = $('#l-pass').value; V.loginUser = user;
      if (!user || !pass) { alerta('erro', 'Preencha usuário e senha', !user ? 'O campo de usuário está vazio.' : 'O campo de senha está vazio.'); marcar(!user ? '#e-luser' : '#e-lpass'); return; }
      api('POST', '/api/admin/login', { user, pass })
        .then(async () => {
          V.logged = true; V.sec = 'inicio'; await reload(); connectLive(); render();
          const ag = S.appts.filter((x) => x.date === TODAY && x.status === 'agendado').length;
          alerta('ok', `Bem-vindo de volta, ${first(S.barber.name)}!`, ag ? `Você tem ${ag} cliente${ag > 1 ? 's' : ''} aguardando hoje.` : 'Nenhum cliente aguardando agora.');
        })
        .catch((err) => { alerta('erro', err.status === 429 ? 'Muitas tentativas' : 'Não deu para entrar', err.message); marcar('#e-lpass'); });
    }
    if (f.id === 'fechaForm') salvarFecha();
    if (f.id === 'despForm') {
      const t = $('#d-t').value.trim(); const v = parseFloat($('#d-v').value.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.'));
      const date = $('#d-d').value; const cat = $('#d-c').value;
      if (!t) { alerta('erro', 'Falta a descrição', 'Escreva o que foi comprado ou pago.'); marcar('#e-dt'); return; }
      if (!(v > 0)) { alerta('erro', 'Valor inválido', 'Digite um valor maior que zero. Ex.: 59,90'); marcar('#e-dv'); return; }
      if (!date) { alerta('erro', 'Falta a data', 'Escolha o dia em que foi pago.'); marcar('#e-dd'); return; }
      act(() => api('POST', '/api/admin/despesas', { desc: t, val: v, date, cat }), () => {
        V.despForm = false; const [de, ate] = faixaPer(); if (date < de || date > ate) V.per = 'mes';
        alerta('ok', 'Despesa lançada', `${t} · ${money(v)}`);
      });
    }
    if (f.id === 'cliForm') {
      const name = $('#cd-n').value.trim(), phone = digits($('#cd-p').value);
      const ne = A.nameError(name), pe = A.phoneError(phone);
      if (ne || pe) { alerta('erro', 'Confira os dados', ne || pe); marcar(ne ? '#e-cdn' : '#e-cdp'); return; }
      act(() => put('/api/admin/clientes/' + f.dataset.id, { name, phone }), () => alerta('ok', 'Cliente atualizado', `${name} · ${maskPhone(phone)}`));
    }
    if (f.id === 'nvForm') {
      const nv = V.nv; if (nv.step !== 4 || nv.busy) return;
      const l = nvSvcs(); const dur = nvDur(l);
      const body = { date: nv.date, time: nv.time, serviceIds: l.map((x) => x.id) }; let nome;
      if (nv.cid) { body.clientId = nv.cid; nome = cById(nv.cid).name; }
      else if (nv.isNew) {
        const ne = A.nameError(nv.name), pe = A.phoneError(nv.phone);
        if (ne || pe) { alerta('erro', 'Confira o cliente', ne || pe); marcar(ne ? '#e-nvn' : '#e-nvp'); return; }
        body.name = A.tidyName(nv.name); body.phone = A.phoneDigits(nv.phone); nome = body.name;
      } else { alerta('erro', 'Escolha o cliente', 'Digite o nome e toque nele na lista, ou cadastre um cliente novo.'); marcar('#e-nvq'); return; }
      if (!fits(nv.date, nv.time, dur)) { alerta('erro', `Não cabe mais às ${nv.time}`, 'Alguém marcou nesse meio tempo. Escolha outro horário.'); nv.time = ''; nvIr(2, -1); return; }
      nv.busy = true; const bt = f.querySelector('[type=submit]'); if (bt) { bt.disabled = true; bt.lastChild.textContent = 'Agendando…'; }
      api('POST', '/api/admin/agendamentos', body)
        .then(async () => { V.nv = null; await reload(); render(); alerta('ok', 'Agendamento criado', `${nome} · ${diaTxt(body.date)} às ${body.time} · ${nvNomes(l)}. O horário já aparece ocupado no site.`); })
        .catch(async (err) => {
          if (!V.nv) return; V.nv.busy = false;
          if (err.status === 409) { try { await reload(); } catch (e) { /* segue com o que tem */ } V.nv.time = ''; render(); nvIr(2, -1); alerta('erro', 'Esse horário acabou de ser ocupado', err.message); return; }
          paintNv(); alerta('erro', 'Não foi possível agendar', err.message);
        });
    }
    if (f.id === 'profForm') {
      const name = $('#pp-n').value.trim(), user = $('#pp-u').value.trim(), email = $('#pp-e').value.trim();
      if (!name) { alerta('erro', 'Falta o seu nome', 'Escreva como quer aparecer no painel.'); marcar('#e-ppn'); return; }
      if (!/^[a-z0-9._-]{3,30}$/i.test(user)) { alerta('erro', 'Usuário inválido', 'Use de 3 a 30 letras ou números, sem espaço.'); marcar('#e-ppu'); return; }
      act(() => put('/api/admin/perfil', { name, email, user }), () => alerta('ok', 'Dados salvos', 'Use o novo usuário no próximo login, se você trocou.'));
    }
    if (f.id === 'pwForm') {
      const cur = $('#ps-a').value, n1 = $('#ps-n').value, n2 = $('#ps-c').value;
      if (!cur) { alerta('erro', 'Falta a senha atual', 'Digite a senha que você usa hoje.'); marcar('#e-psa'); return; }
      if (n1.length < 6) { alerta('erro', 'Senha muito curta', 'A nova senha precisa ter pelo menos 6 caracteres.'); marcar('#e-psn'); return; }
      if (n1 !== n2) { alerta('erro', 'As senhas não são iguais', 'Digite a mesma senha nos dois campos.'); marcar('#e-psc'); return; }
      api('PUT', '/api/admin/senha', { cur, next: n1 })
        .then(() => { alerta('ok', 'Senha trocada', 'Use a nova senha no próximo login.'); ['#ps-a', '#ps-n', '#ps-c'].forEach((s) => { $(s).value = ''; }); })
        .catch((err) => { alerta('erro', 'Não deu para trocar a senha', err.message); marcar('#e-psa'); });
    }
  });

  document.addEventListener('click', (e) => {
    if (Som.enabled()) Som.unlock();
    const el = e.target.closest('[data-a]'); if (!el) return;
    // Card da agenda: abre os detalhes em qualquer parte, menos no link do WhatsApp e na área dos botões
    if (el.classList.contains('ag') && e.target.closest('a, .acoes, .confirma')) return;
    const a = el.dataset.a; const id = el.dataset.id; const v = el.dataset.v;
    switch (a) {
      case 'olho': { const i = $('#l-pass'); i.type = i.type === 'password' ? 'text' : 'password'; el.innerHTML = ic(i.type === 'password' ? 'eye' : 'eyeoff', 18); el.setAttribute('aria-label', i.type === 'password' ? 'Mostrar senha' : 'Esconder senha'); break; }
      case 'logout': api('POST', '/api/admin/logout').finally(() => { if (es) es.close(); V.logged = false; S = null; V.menu = false; V.lado = null; V.draft = null; render(); alerta('info', 'Você saiu do painel', 'Até logo!'); }); break;
      case 'sec': irPara(el.dataset.s); break;
      case 'menu': V.menu = !V.menu; render(); break;
      case 'sino':
        V.sino = !V.sino; V.nClearAsk = false; V.menu = false; render();
        if (V.sino && unread()) api('POST', '/api/admin/avisos/lidos').then(() => { setTimeout(() => { S.notifications.forEach((n) => (n.read = true)); render(); }, 2500); }).catch(() => {});
        break;
      case 'n-del': { S.notifications = S.notifications.filter((x) => x.id !== id); render(); api('DELETE', '/api/admin/avisos/' + id).catch((err) => { alerta('erro', 'Não deu certo', err.message); reload().then(render); }); break; }
      case 'n-clear-ask': V.nClearAsk = true; render(); break;
      case 'n-clear-no': V.nClearAsk = false; render(); break;
      case 'n-clear': V.nClearAsk = false; act(() => api('DELETE', '/api/admin/avisos'), () => alerta('ok', 'Avisos apagados', 'Os agendamentos continuam na agenda.')); break;
      case 'som-toggle': Som.setEnabled(!Som.enabled()); if (Som.enabled()) { Som.unlock(); setTimeout(() => Som.play('novo'), 100); } render(); break;
      case 'tema': window.U.tema.trocar(); render(); break;
      case 'ver-feitos': V.verFeitos = !V.verFeitos; render(); break;
      case 'som-on': Som.setEnabled(true); Som.unlock(); setTimeout(() => { Som.play('novo'); render(); }, 150); alerta('ok', 'Som ativado', 'É assim que vai tocar quando chegar agendamento novo.'); break;
      case 'ag-rola': { const el2 = $('#agCols'); if (el2) el2.scrollBy({ left: Number(v) * 628, behavior: 'smooth' }); break; }
      case 'pag': {
        const k = el.dataset.k; const de = V.pg[k] || 1;
        V.pg[k] = Number(el.dataset.p); render();
        // os cards da página nova entram do lado da seta tocada
        { const pg = document.querySelector(`.pag[data-k="${k}"]`); const lista = pg && (pg.previousElementSibling || (pg.parentElement && pg.parentElement.previousElementSibling)); window.U.mov.animaLista(lista, V.pg[k] - de, false); }
        if (k === 'avisos') break;
        if (el.dataset.k === 'hist') { const h = $('#histTopo'); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); break; }
        if (el.dataset.k === 'svc') { const l = $('.lado'); if (l) l.scrollTo({ top: 0, behavior: 'smooth' }); break; }
        const t = $('.p-main'); if (t) window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      }
      case 'ir-ag': irPara('agenda', () => { V.vista = 'lista'; V.ab = v; V.pg.ag = 1; }); break;
      case 'ir-cfg': irPara('cfg'); break;
      case 'ir-folga': irPara('cfg'); setTimeout(() => { const i = $('#cfg-folga'); if (i) { i.closest('.cartao').scrollIntoView({ behavior: 'smooth', block: 'center' }); marcar('#e-folga', 'aviso'); } }, 80); break;
      case 'ir-desp': irPara('fin', () => { V.despForm = true; }); setTimeout(() => { const c = $('#cartaoDesp'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); const i = $('#d-t'); if (i) i.focus({ preventScroll: true }); }, 80); break;
      case 'ir-sumidos': irPara('cli', () => { V.cliF = 'sumidos'; V.cliQ = ''; V.pg.cli = 1; }); break;
      case 'ag-ab': V.ab = v; V.vista = 'lista'; V.pg.ag = 1; V.cancel = null; render(); break;
      case 'vista': V.vista = v; if (v === 'lista' && V.ab === 'dia') V.ab = 'hoje'; render(); break;
      case 'ver-dia': V.ab = 'dia'; V.agDia = v; V.vista = 'lista'; V.pg.ag = 1; render(); window.scrollTo({ top: 0 }); break;
      case 'mes-n': { const n = Number(el.dataset.n); const m = A.parse(V.calMonth); V.calMonth = n === 0 ? TODAY.slice(0, 8) + '01' : A.iso(new Date(m.getFullYear(), m.getMonth() + n, 1)); render(); break; }
      case 'cancel-ask': V.cancel = id; render(); break;
      case 'cancel-no': V.cancel = null; render(); break;
      case 'st': e.stopPropagation(); if (el.dataset.s === 'realizado') abrirFecha(id); else setStatus(id, el.dataset.s); break;
      case 'fecha-edit': abrirFecha(id, true); break;
      case 'fecha-x': V.fecha = null; render(); break;
      case 'fi-add': {
        const sv = S.services.find((y) => y.id === id); if (!sv) break;
        const j = V.fecha.tirados.findIndex((t) => t.sid === sv.id); // era do agendado: volta como estava
        if (j >= 0) { const t = V.fecha.tirados.splice(j, 1)[0]; V.fecha.items.push({ sid: t.sid, name: t.name, price: num2(t.price), mot: '', orig: { sid: t.sid, name: t.name, price: t.price } }); }
        else V.fecha.items.push({ sid: sv.id, name: sv.name, price: num2(sv.price), mot: '', orig: null });
        render(); break;
      }
      case 'fi-outro': V.fecha.items.push({ sid: '', name: '', price: '', mot: '', orig: null }); render(); { const l = document.querySelectorAll('[data-fi][data-k="name"]'); const i = l[l.length - 1]; if (i) i.focus(); } break;
      case 'fi-del': if (V.fecha.items.length > 1) {
        const it = V.fecha.items.splice(Number(v), 1)[0];
        // Tirou algo que o cliente agendou: fica guardado como "tirado", com o motivo
        if (it.orig) V.fecha.tirados.push({ sid: it.orig.sid, name: it.orig.name, price: Number(it.orig.price), mot: 'Não foi feito' });
        render();
      } break;
      case 'ti-volta': { const t = V.fecha.tirados.splice(Number(v), 1)[0]; if (t) V.fecha.items.push({ sid: t.sid, name: t.name, price: num2(t.price), mot: '', orig: { sid: t.sid, name: t.name, price: t.price } }); render(); break; }
      case 'mot': {
        const k = el.dataset.k; const f = V.fecha;
        if (k === 'd') f.dMot = v; else if (k === 'e') f.edMot = v; else if (k[0] === 'i') f.items[Number(k.slice(1))].mot = v; else f.tirados[Number(k.slice(1))].mot = v;
        const box = $('#mot-' + k); if (box) { box.classList.remove('falta'); box.querySelector('input').value = v; box.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); }
        const av = $('#fechaAviso'); if (av) av.innerHTML = fechaAviso();
        break;
      }
      case 'fd-tipo': V.fecha.dTipo = v; V.fecha.dVal = ''; render(); { const i = $('#fd-val'); if (i) i.focus(); } break;
      case 'fd-rap': V.fecha.dTipo = el.dataset.t; V.fecha.dVal = v; render(); break;
      case 'svc-ver': V.pg.svc = 1; openLado('svc', v); break;
      case 'svc-ord': V.svcOrd = v; V.pg.svc = 1; render(); break;
      case 'lado-volta': { const p = V.ladoPrev; V.ladoPrev = null; V.lado = p; render(); break; }
      case 'ap': openLado('ap', id); break;
      case 'cli': openLado('cli', id); break;
      case 'lado-x': V.lado = null; V.ladoAsk = null; render(); break;
      case 'lado-ask': V.ladoAsk = v; render(); break;
      case 'lado-no': V.ladoAsk = null; render(); break;
      case 'bloq': V.ladoAsk = null;
        act(() => api('POST', `/api/admin/clientes/${id}/bloquear`, {}), (r) => alerta('aviso', 'Cliente bloqueado no site', `${first(cById(id).name)} não consegue mais marcar pelo site e foi avisado no sininho.${r && r.cancelled && r.cancelled.length ? ` ${r.cancelled.length === 1 ? '1 horário futuro foi cancelado' : `${r.cancelled.length} horários futuros foram cancelados`} e ficou livre.` : ''}`, [{ r: 'Desfazer', fn: () => act(() => api('POST', `/api/admin/clientes/${id}/desbloquear`, {}), () => alerta('info', 'Bloqueio desfeito', 'O cliente já pode marcar pelo site de novo.')) }]));
        break;
      case 'desbloq': e.stopPropagation(); act(() => api('POST', `/api/admin/clientes/${id}/desbloquear`, {}), () => alerta('ok', `${first(cById(id).name)} desbloqueado`, 'Já pode agendar pelo site de novo. Ele foi avisado no sininho.')); break;
      case 'cod-cli': {
        e.stopPropagation();
        act(() => api('POST', `/api/admin/clientes/${id}/codigo`, {}), (r) => { V.codCli = { id, codigo: r.codigo, ate: r.ate }; render(); alerta('ok', 'Código gerado', `Passe para ${first(cById(id).name)} pessoalmente ou pelo WhatsApp. Ele vale por 30 minutos.`); });
        break;
      }
      case 'fam': {
        e.stopPropagation(); const n = Number(v) || 0; const c = cById(id); const antes = famDe(c);
        if (n === antes) break;
        act(() => api('PUT', `/api/admin/clientes/${id}/limite`, { perDay: n || null }), () => alerta(n ? 'ok' : 'info',
          n ? `${first(c.name)} liberado para a família` : `${first(c.name)} voltou ao normal`,
          n ? `Pode marcar até ${n} horários no mesmo dia pelo site.` : `Segue a regra geral de ${baseDia()} por dia.`,
          [{ r: 'Desfazer', fn: () => act(() => api('PUT', `/api/admin/clientes/${id}/limite`, { perDay: antes || null }), () => alerta('info', 'Pronto, desfeito', 'Voltou como estava.')) }]));
        break;
      }
      case 'cli-f': V.cliF = v; V.pg.cli = 1; render(); if (el.dataset.rola) { const c = $('#cliSec'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } break;
      case 'cli-q-x': V.cliQ = ''; V.pg.cli = 1; render(); break;
      case 'rk': V.rk = v; render(); break;
      case 'rk-per': V.rkPer = v; render(); break;
      case 'per': V.per = v; V.finSel = null; V.pg.desp = 1; render(); break;
      case 'fin-dia': if (v !== faixaPer()[1]) { V.per = 'per'; V.de = v; V.ate = v; V.finSel = null; V.pg.desp = 1; render(); } break;
      case 'fin-sel': V.finSel = !v || V.finSel === v && el.classList.contains('g-bar') ? null : v; V.pg.desp = 1; render(); break;
      case 'desp-form': V.despForm = !V.despForm; render(); if (V.despForm) setTimeout(() => { const i = $('#d-t'); if (i) i.focus(); }, 30); break;
      case 'desp-ask': V.despAsk = id; render(); break;
      case 'desp-no': V.despAsk = null; render(); break;
      case 'desp-del': { const d = S.expenses.find((x) => x.id === id); V.despAsk = null;
        act(() => api('DELETE', '/api/admin/despesas/' + id), () => alerta('ok', 'Despesa excluída', d ? `${d.desc} · ${money(d.val)}` : '', d ? [{ r: 'Desfazer', fn: () => act(() => api('POST', '/api/admin/despesas', { desc: d.desc, val: d.val, date: d.date, cat: d.cat }), () => alerta('info', 'Despesa de volta', `${d.desc} · ${money(d.val)}`)) }] : []));
        break; }
      case 'novo': novoAg(); break;
      case 'nv-x': V.nv = null; render(); break;
      case 'nv-passo': nvIr(Number(el.dataset.n)); break;
      case 'nv-cm': { const m = A.parse(V.nv.cm); V.nv.cm = A.iso(new Date(m.getFullYear(), m.getMonth() + Number(el.dataset.n), 1)); paintNv(); break; }
      case 'nv-dia': { const d = el.dataset.d; const x = nvDia(d);
        if (x.st === 'fechado') { alerta('aviso', x.r === 'folga' ? 'Dia de folga' : 'A barbearia está fechada nesse dia', 'Escolha outro dia.'); break; }
        if (x.st === 'lotado') { alerta('aviso', 'Esse dia está cheio', 'Não tem horário livre. Escolha outro dia.'); break; }
        if (V.nv.date !== d) { V.nv.date = d; V.nv.time = ''; V.nv.svcs = []; }
        nvIr(2, 1); break; }
      case 'nv-hora': { if (V.nv.time !== el.dataset.t) { V.nv.time = el.dataset.t; V.nv.svcs = []; } nvIr(3, 1); break; }
      case 'nv-svc': {
        const nv = V.nv; const s = S.services.find((x) => x.id === id); if (!s) break;
        if (nv.svcs.includes(id)) { nv.svcs = nv.svcs.filter((x) => x !== id); paintNv(); break; }
        const l = nvSvcs();
        if (l.length >= NV_MAX_SVC) { alerta('aviso', `Até ${NV_MAX_SVC} serviços por horário`, 'Tire um para trocar por outro.'); break; }
        if (!fits(nv.date, nv.time, nvDur(l) + s.dur)) {
          const m = l.length ? `Somando ${s.name.toLowerCase()}, terminaria às ${endOf(nv.time, nvDur(l) + s.dur)}.` : (() => { const r = whyNot(nv.date, nv.time, s.dur) || {}; return r.m === 'fecha' ? `Terminaria às ${endOf(nv.time, s.dur)}, depois do fechamento.` : r.m === 'almoco' ? 'Entraria no horário de almoço.' : `Às ${r.t || 'esse horário'} já tem cliente.`; })();
          alerta('erro', l.length ? 'Não cabe junto' : `${s.name} não cabe às ${nv.time}`, `${m} Troque o horário ou o serviço.`, [{ r: 'Trocar horário', fn: () => nvIr(2, -1) }]); marcar(el); break;
        }
        nv.svcs.push(id); paintNv(); break;
      }
      case 'nv-seguir': if (!V.nv.svcs.length) { alerta('aviso', 'Falta o serviço', 'Toque em um ou mais serviços.'); marcar('.nv-svcs'); } else nvIr(4, 1); break;
      case 'nv-pick': V.nv.cid = id; V.nv.isNew = false; paintNv(); break;
      case 'nv-new': {
        const q = V.nv.q.trim(); V.nv.isNew = true; V.nv.cid = '';
        if (digits(q).length >= 8 && !/[a-zà-ú]/i.test(q)) V.nv.phone = q; else V.nv.name = q;
        paintNv(); const f = $(V.nv.name ? '#nv-phone' : '#nv-name'); if (f) f.focus();
        break;
      }
      case 'nv-clear': V.nv.cid = ''; V.nv.isNew = false; V.nv.q = ''; paintNv(); { const f = $('#nv-q'); if (f) f.focus(); } break;
      // configurações
      case 'cor': V.draft.color = v; render(); break;
      case 'fonte': V.draft.font = v; render(); break;
      case 'step': V.draft.step = Number(v) === 60 ? 60 : 30; render(); break;
      case 'dia-on': { const x = V.draft.days[Number(v)]; x.on = !x.on; render(); break; }
      case 'bk-quick': {
        const n = Number(el.dataset.n); V.draft.bookTo = A.iso(new Date(NOW.getFullYear(), NOW.getMonth() + n + 1, 0));
        if (V.draft.bookFrom > V.draft.bookTo || V.draft.bookFrom < TODAY) V.draft.bookFrom = TODAY;
        render(); alerta('info', `Agenda aberta até ${shortDate(V.draft.bookTo)}`, 'Toque em "Salvar alterações" para valer no site.', [], 4000); break;
      }
      case 'salvar': salvarCfg(); break;
      case 'wa-liga': V.draft.remindOn = !V.draft.remindOn; render(); break;
      case 'esp-liga': V.draft.waitOn = !V.draft.waitOn; render(); break;
      case 'esp-del-ask': V.espDel = id; render(); break;
      case 'esp-del-no': V.espDel = null; render(); break;
      case 'esp-del': V.espDel = null; act(() => api('DELETE', '/api/admin/espera/' + id), () => alerta('ok', 'Tirado da lista de espera', 'Ele não vai mais receber horário automático nesse dia.')); break;
      case 'wa-var': {
        const t = $('#cfg-wamsg'); if (!t) break;
        const a0 = t.selectionStart ?? t.value.length, b0 = t.selectionEnd ?? t.value.length;
        t.value = t.value.slice(0, a0) + v + t.value.slice(b0); t.focus(); t.setSelectionRange(a0 + v.length, a0 + v.length);
        V.draft.remindMsg = t.value; paintWaPrevia(); paintSave(); break;
      }
      case 'wa-padrao': V.draft.remindMsg = A.REMIND_MSG; render(); break;
      case 'wa-con': S.whats = { ...S.whats, state: 'conectando', error: '' }; paintWa(); api('POST', '/api/admin/whatsapp/conectar').then((w) => { S.whats = w; paintWa(); }).catch((err) => { alerta('erro', 'Não deu para conectar', err.message); reload().then(render); }); break;
      case 'wa-sair-ask': V.waSair = true; paintWa(); break;
      case 'wa-sair-no': V.waSair = false; paintWa(); break;
      case 'wa-sair': V.waSair = false; act(() => api('POST', '/api/admin/whatsapp/desconectar'), () => alerta('info', 'WhatsApp desconectado', 'Os lembretes ficam parados até você conectar de novo.')); break;
      case 'wa-teste': {
        const tel = digits($('#wa-tel') ? $('#wa-tel').value : '');
        if (A.phoneError(tel)) { alerta('erro', 'Confira o número do teste', A.phoneError(tel)); marcar('#e-watel'); break; }
        V.waTel = maskPhone(tel); V.waTestando = true; render();
        api('POST', '/api/admin/whatsapp/teste', { phone: tel }).then(() => alerta('ok', 'Teste enviado!', 'Confira o WhatsApp desse número.')).catch((err) => alerta('erro', 'O teste não foi', err.message)).finally(() => { V.waTestando = false; render(); });
        break;
      }
      case 'lembrar': act(() => api('POST', `/api/admin/agendamentos/${id}/lembrete`), () => alerta('ok', 'Lembrete enviado!', 'A mensagem saiu pelo WhatsApp dos lembretes.')); break;
      case 'ir-wa': irPara('cfg'); setTimeout(() => { const c = $('#cartaoWa'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80); break;
      case 'logo-rm': act(() => put('/api/admin/configuracoes', { logo: null }), () => { V.draft.logo = S.settings.logo; alerta('ok', 'Logo removida', 'No lugar dela aparecem as iniciais da barbearia.'); }); break;
      case 'svc-add': act(() => api('POST', '/api/admin/servicos', { name: 'Novo serviço', price: 30, dur: 30 }), (r) => {
        if (V.draft && r && r.service) V.draft.svcs.push({ id: r.service.id, name: r.service.name, price: String(r.service.price).replace('.', ','), dur: r.service.dur });
        alerta('ok', 'Serviço criado', 'Troque o nome, a duração e o preço, e depois salve.');
        setTimeout(() => { const l = document.querySelectorAll('[data-svc][data-k="name"]'); const i = l[l.length - 1]; if (i) { i.focus(); i.select(); } }, 60);
      }); break;
      case 'svc-del': {
        if (S.services.length <= 1) { alerta('erro', 'Precisa ter pelo menos 1 serviço', 'Sem serviço, o cliente não consegue agendar.'); return; }
        const s = S.services.find((x) => x.id === id);
        act(() => api('DELETE', '/api/admin/servicos/' + id), () => {
          if (V.draft) V.draft.svcs = V.draft.svcs.filter((x) => x.id !== id);
          alerta('aviso', `${s.name} removido`, 'Ele saiu do site. Atendimentos antigos continuam no financeiro.', [{ r: 'Desfazer', fn: () => act(() => api('POST', '/api/admin/servicos', { name: s.name, price: s.price, dur: s.dur }), (r) => { if (V.draft && r && r.service) V.draft.svcs.push({ id: r.service.id, name: r.service.name, price: String(r.service.price).replace('.', ','), dur: r.service.dur }); alerta('info', `${s.name} voltou`, 'O serviço aparece no site de novo.'); }) }]);
        });
        break;
      }
      case 'folga-del': act(() => api('DELETE', '/api/admin/bloqueios/' + v), () => alerta('ok', 'Dia liberado', `${shortDate(v)} voltou a aceitar agendamentos.`)); break;
      case 'folga-add': {
        const d = $('#cfg-folga').value; const why = $('#cfg-folga-r').value.trim() || 'Folga';
        if (!d) { alerta('erro', 'Escolha a data primeiro', 'Toque no campo de data e escolha o dia da folga.'); marcar('#e-folga'); return; }
        if (blockedOf(d)) { alerta('aviso', 'Esse dia já está bloqueado', `${shortDate(d)} já aparece como fechado no site.`); marcar('#e-folga', 'aviso'); return; }
        act(() => api('POST', '/api/admin/bloqueios', { date: d, why }), (r) => {
          if (r && r.existing) alerta('aviso', `Dia bloqueado, mas tem ${r.existing} cliente${r.existing > 1 ? 's' : ''} marcado${r.existing > 1 ? 's' : ''}`, 'Avise esses clientes para remarcar. Eles estão na agenda desse dia.', [{ r: 'Ver agenda do dia', fn: () => irPara('agenda', () => { V.ab = 'dia'; V.agDia = d; V.vista = 'lista'; V.pg.ag = 1; }) }]);
          else alerta('ok', 'Dia bloqueado', `${shortDate(d)} não aparece mais para agendar.`);
        });
        break;
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); }
    if (e.target.id === 'nv-q' && (e.key === 'Enter' || e.key === 'ArrowDown')) { e.preventDefault(); const f = $('#nvSug button'); if (f) { if (e.key === 'Enter') f.click(); else f.focus(); } }
    if (e.target.matches('#nvSug button') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const n = e.key === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling || $('#nv-q'); if (n) n.focus(); }
    if (e.key === 'Escape') {
      if (V.fecha) V.fecha = null; else if (V.nv) V.nv = null; else if (V.lado) V.lado = null; else if (V.sino) V.sino = false; else if (V.menu) V.menu = false; else return;
      render();
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (V.fecha && el.dataset.fi) { const it = V.fecha.items[Number(el.dataset.fi)]; if (it && el.dataset.k !== 'sid') { it[el.dataset.k] = el.value; paintFecha(); } return; }
    if (V.fecha && el.dataset.mot) {
      const k = el.dataset.mot; const f = V.fecha; const t = el.value;
      if (k === 'd') f.dMot = t; else if (k === 'e') f.edMot = t; else if (k[0] === 'i') f.items[Number(k.slice(1))].mot = t; else f.tirados[Number(k.slice(1))].mot = t;
      const box = el.closest('.motivo'); if (box) { if (t.trim()) box.classList.remove('falta'); box.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); }
      const av = $('#fechaAviso'); if (av) av.innerHTML = fechaAviso();
      return;
    }
    if (V.fecha && el.dataset.fd) { V.fecha.dVal = el.value; paintFecha(); document.querySelectorAll('.fecha-rap .chip').forEach((b) => b.classList.toggle('on', b.dataset.t === V.fecha.dTipo && pf(el.value) === Number(b.dataset.v))); return; }
    if (el.dataset.in) {
      const k = el.dataset.in;
      if (['mask', 'nv-phone'].includes(k)) el.value = maskPhone(el.value);
      if (k === 'nv-name') V.nv.name = el.value;
      if (k === 'nv-phone') V.nv.phone = el.value;
      if (k === 'nv-q') { V.nv.q = el.value; $('#nvSug').innerHTML = nvSug(el.value); }
      if (k === 'cli-q') { V.cliQ = el.value; V.pg.cli = 1; $('#cliLista').innerHTML = cliLista(); }
    }
    if (!V.draft) return;
    if (el.dataset.d) { if (el.dataset.mask) el.value = maskPhone(el.value); V.draft[el.dataset.d] = el.dataset.num ? Number(el.value) : el.value; paintSave(); if (el.dataset.d === 'remindMsg') paintWaPrevia(); }
    if (el.dataset.dia) { V.draft.days[Number(el.dataset.dia)][el.dataset.k] = el.value; paintSave(); }
    if (el.dataset.svc) { const s = V.draft.svcs[Number(el.dataset.svc)]; s[el.dataset.k] = el.dataset.k === 'dur' ? Number(el.value) : el.value; paintSave(); }
    if (el.dataset.ch === 'cor-custom') { V.draft.custom = el.value; V.draft.color = 'custom'; applyTheme(V.draft); paintSave(); }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (V.fecha && el.dataset.fi && el.dataset.k === 'sid') {
      const it = V.fecha.items[Number(el.dataset.fi)]; const sv = S.services.find((y) => y.id === el.value);
      if (it && sv) { it.sid = sv.id; it.name = sv.name; it.price = num2(ehOrig(it) ? it.orig.price : sv.price); it.mot = ''; render(); }
      return;
    }
    if (V.draft && (el.dataset.d === 'shopName' || el.dataset.d === 'tagline' || el.dataset.svc)) { const p = document.querySelector('.previa-cel'); if (p) p.outerHTML = previa(V.draft); }
    const k = el.dataset.ch; if (!k) return;
    if (k === 'cli-ord') { V.cliOrd = el.value; V.pg.cli = 1; $('#cliLista').innerHTML = cliLista(); return; }
    if (k === 'per-de' || k === 'per-ate') V.finSel = null;
    if (k === 'per-de') { V.de = el.value || V.de; V.pg.desp = 1; render(); }
    if (k === 'per-ate') { V.ate = el.value || V.ate; V.pg.desp = 1; render(); }
    if (k === 'cor-custom') render();
    if (k === 'logo') {
      const f = el.files[0]; if (!f) return;
      if (f.size > 1.5e6) { alerta('erro', 'Imagem muito grande', 'Use uma imagem de até 1,5 MB.'); return; }
      const fr = new FileReader();
      fr.onload = () => act(() => put('/api/admin/configuracoes', { logo: fr.result }), () => { if (V.draft) V.draft.logo = S.settings.logo; alerta('ok', 'Logo atualizada', 'Ela já aparece no site e no painel.'); });
      fr.readAsDataURL(f);
    }
  });

  // Atualiza a tela a cada minuto (horários que passaram, "próximo cliente")
  setInterval(() => {
    if (!V.logged || !S || V.lado || V.nv || V.fecha || document.activeElement?.matches('input,select')) return;
    if (A.todayIn() !== TODAY) reload().then(render).catch(() => {}); else render();
  }, 60000);

  // Avisa antes de fechar a aba com configurações não salvas
  window.addEventListener('beforeunload', (e) => { if (V.sec === 'cfg' && dirty()) { e.preventDefault(); e.returnValue = ''; } });

  // ----- iniciar: se já estiver logado (cookie), entra direto -----
  (async function start() {
    try {
      await reload(); V.logged = true; connectLive();
    } catch (e) {
      V.logged = false; S = null;
      if (!e.status) { if (window.Carregando) return window.Carregando.erro('Não conseguimos abrir o painel', 'Confira se a internet está ligada e tente de novo.'); }
      else if (e.status !== 401) setTimeout(() => alerta('erro', 'Não deu para carregar o painel', e.message), 50);
    }
    render();
    if (window.Carregando) window.Carregando.pronto();
  })();
})();
