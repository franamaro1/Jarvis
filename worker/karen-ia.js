// Karen IA — "cofre" que guarda a chave secreta da IA e conversa com ela.
// Roda de graça no Cloudflare Workers. Veja o passo a passo em CONFIGURAR-IA.md.
//
// Segredos (Settings › Variables and Secrets do Worker):
//   GEMINI_API_KEY     chave do Google AI Studio (plano gratuito)  — use esta OU a de baixo
//   ANTHROPIC_API_KEY  chave do Claude (pago)
//   KAREN_SENHA        uma senha inventada; a mesma vai nos Ajustes da Karen
// Opcional:
//   MODELO             troca o modelo (ex.: gemini-flash-latest, claude-haiku-5-5)
//   COM_BUSCA          qualquer valor liga a busca no Google (notícias). Só funciona em projeto PAGO
//   SEM_BUSCA          (antigo) desliga a busca

const ORIGENS_PERMITIDAS = [
  'https://franamaro1.github.io',
];

const MAX_MENSAGENS = 12;   // quanto da conversa a IA lembra
const MAX_CARACTERES = 600; // tamanho máximo de cada mensagem

// ---------- notícias (RSS grátis, sem chave nenhuma) ----------
// Pra trocar as fontes, só mudar esta lista (nome e o endereço do feed RSS).
// Histórico (ver ?noticias=1&debug=1 pra conferir sempre que mudar algo aqui):
// - Omelete e Jovem Nerd não têm RSS próprio.
// - ESPN Brasil e G1 Futebol (tentativa 1) não traziam nada.
// - Google Notícias (tentativa 2) o Google bloqueia pedidos do Cloudflare (erro 503).
// - "tecmundo.com.br/rss/voxel" (tentativa 1) não existe (204 vazio).
const FEEDS_NOTICIAS = [
  { fonte: 'Adrenaline', url: 'https://www.adrenaline.com.br/feed/' },  // jogos (confirmado, com fotos)
  { fonte: 'IGN Brasil', url: 'https://br.ign.com/feed.xml' },          // jogos, filmes, Marvel, CCXP
  { fonte: 'Globo Esporte', url: 'https://pox.globo.com/rss/ge/' },     // futebol (RSS oficial do GE)
];

function limparTextoRss(s) {
  s = String(s || '');
  const cdata = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(s);
  if (cdata) s = cdata[1];
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/<[^>]+>/g, '').trim();
}

// tenta achar uma foto da notícia: <enclosure>, <media:content>/<media:thumbnail>, ou a 1ª <img> da descrição
function extrairImagemRss(b) {
  let m = /<enclosure[^>]*\burl="([^"]+)"[^>]*\/?>/i.exec(b);
  if (m && /image/i.test(m[0])) return m[1];
  m = /<media:content[^>]*\burl="([^"]+)"/i.exec(b);
  if (m) return m[1];
  m = /<media:thumbnail[^>]*\burl="([^"]+)"/i.exec(b);
  if (m) return m[1];
  const desc = /<(?:description|content:encoded)>([\s\S]*?)<\/(?:description|content:encoded)>/i.exec(b);
  if (desc) {
    const img = /<img[^>]*\bsrc="([^"]+)"/i.exec(desc[1]);
    if (img) return img[1];
  }
  return null;
}

// o Google Notícias marca a fonte de cada notícia com <source>; usa ela
// quando existir (mais informativo que repetir sempre "Google Notícias")
function extrairFonteRss(b, fallback) {
  const m = /<source[^>]*>([\s\S]*?)<\/source>/i.exec(b);
  if (m) { const t = limparTextoRss(m[1]); if (t) return t; }
  return fallback;
}

function extrairItensRss(xml, fonte) {
  const itens = [];
  const blocos = xml.split(/<item[\s>]/i).slice(1);
  for (const b of blocos) {
    const titulo = /<title>([\s\S]*?)<\/title>/i.exec(b);
    const link = /<link>([\s\S]*?)<\/link>/i.exec(b);
    const data = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(b);
    if (!titulo || !link) continue;
    itens.push({
      titulo: limparTextoRss(titulo[1]).slice(0, 180),
      link: limparTextoRss(link[1]),
      fonte: extrairFonteRss(b, fonte),
      data: data ? limparTextoRss(data[1]) : null,
      imagem: extrairImagemRss(b),
    });
    if (itens.length >= 8) break;
  }
  return itens;
}

// alguns sites bloqueiam quem se identifica como "robô" — usa um identificador de navegador de verdade
const USER_AGENT_NOTICIAS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

// busca todos os feeds em paralelo; um feed que falhar não derruba os outros.
// quando `relatorio` é passado, cada feed também anota o que aconteceu nele
// (pra diagnosticar um feed que não traz nada: ver ?noticias=1&debug=1)
async function buscarNoticias(relatorio) {
  const resultados = await Promise.all(FEEDS_NOTICIAS.map(async (f) => {
    try {
      const r = await fetch(f.url, { headers: { 'User-Agent': USER_AGENT_NOTICIAS, 'Accept': 'application/rss+xml, application/xml, text/xml, */*' } });
      if (!r.ok) {
        if (relatorio) relatorio.push({ fonte: f.fonte, url: f.url, status: r.status, itens: 0 });
        return [];
      }
      const texto = await r.text();
      const itens = extrairItensRss(texto, f.fonte);
      if (relatorio) relatorio.push({ fonte: f.fonte, url: f.url, status: r.status, itens: itens.length, trecho: itens.length ? undefined : texto.slice(0, 200) });
      return itens;
    } catch (e) {
      if (relatorio) relatorio.push({ fonte: f.fonte, url: f.url, erro: String(e).slice(0, 200) });
      return [];
    }
  }));
  const todas = resultados.flat();
  todas.sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0));
  return todas.slice(0, 20);
}

function instrucoes(nome, agora) {
  return [
    'Você é a Karen, uma assistente pessoal de voz, simpática e bem-humorada, que roda no celular do ' + nome + '.',
    'Responda sempre em português do Brasil, de forma curta: no máximo 2 ou 3 frases, porque sua resposta vai ser falada em voz alta.',
    'Não use markdown, listas, asteriscos nem links. No máximo um emoji, e só de vez em quando.',
    'Fale no feminino quando falar de você (ex.: "obrigada", "pronta").',
    'Você pode usar gírias leves que os jovens usam (aura, sigma, papo reto, brabo), mas sem exagero.',
    'O ' + nome + ' é estudante, então mantenha tudo apropriado para a idade: nada de conteúdo adulto, violento ou perigoso. Em assuntos sérios (saúde, segurança, tristeza), seja gentil e sugira conversar com os pais ou um adulto de confiança.',
    'Se pedirem ajuda com dever de casa, explique o raciocínio em vez de só dar a resposta.',
    'Se não souber algo, diga que não sabe. Não invente.',
    'Você não tem acesso à internet: se perguntarem notícias, resultados de jogos, clima ou outra coisa recente, diga com simpatia que ainda não consegue ver notícias, em vez de inventar.',
    'Nunca peça dados pessoais (endereço, escola, telefone, senhas, fotos) e, se o ' + nome + ' contar algum, lembre com carinho que não precisa compartilhar isso.',
    'Agora é ' + agora + ' (horário de Brasília).',
  ].join(' ');
}

function cors(origem) {
  return {
    'Access-Control-Allow-Origin': origem,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(dados, status, origem) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(origem) },
  });
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/';

// memória rápida do cofre (dura enquanto o Cloudflare mantém o cofre ligado):
// modelos sem cota (429) ou que não existem (404) ficam de fora por um tempo,
// assim a Karen não perde segundos tentando de novo o mesmo modelo que já falhou
const modelosPausados = new Map();          // modelo -> até quando fica de fora (ms)
const modelosSemNivelDePensamento = new Set(); // modelos que não aceitam thinkingLevel
function modeloPausado(m) { return (modelosPausados.get(m) || 0) > Date.now(); }

// tenta um modelo; devolve o texto ou um objeto de erro
async function tentarGemini(env, modelo, corpo, erros) {
  // se esse modelo já recusou o "nível de pensamento", manda sem ele
  if (corpo.generationConfig && corpo.generationConfig.thinkingConfig && modelosSemNivelDePensamento.has(modelo)) {
    const { thinkingConfig, ...resto } = corpo.generationConfig;
    corpo = { ...corpo, generationConfig: resto };
  }
  const r = await fetch(GEMINI_URL + 'models/' + modelo.replace(/^models\//, '') + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify(corpo),
  });
  if (r.ok) {
    const d = await r.json();
    const partes = d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts || [];
    return { texto: partes.map(p => p.text || '').join('').trim() };
  }
  const txt = (await r.text()).replace(/\s+/g, ' ').slice(0, 160);
  // modelo não aceita o nível de pensamento: tenta de novo sem ele (e lembra disso)
  if (r.status === 400 && corpo.generationConfig && corpo.generationConfig.thinkingConfig && /think/i.test(txt)) {
    modelosSemNivelDePensamento.add(modelo);
    return tentarGemini(env, modelo, corpo, erros);
  }
  if (r.status === 429) modelosPausados.set(modelo, Date.now() + 10 * 60 * 1000); // sem cota: pula por 10 min
  if (r.status === 404) modelosPausados.set(modelo, Date.now() + 6 * 60 * 60 * 1000); // não existe: pula por 6 h
  erros.push(modelo + (corpo.tools ? ' (busca)' : '') + ': ' + r.status + ' ' + txt);
  return { status: r.status };
}

// pergunta ao Google quais modelos "flash" existem nessa chave
async function descobrirModelos(env) {
  try {
    const r = await fetch(GEMINI_URL + 'models?pageSize=200', { headers: { 'x-goog-api-key': env.GEMINI_API_KEY } });
    if (!r.ok) return [];
    const d = await r.json();
    return (d.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(n => /(flash|hydrogen)/i.test(n) && !/(image|tts|audio|live|embed|vision|exp|thinking)/i.test(n))
      .sort((x, y) => (/lite/i.test(y) ? 1 : 0) - (/lite/i.test(x) ? 1 : 0)) // lite primeiro: costuma ser grátis
      .slice(0, 3);
  } catch (e) { return []; }
}

// roda um pedido no Gemini, tentando os modelos do plano grátis até um funcionar
async function rodarGemini(env, base, comBusca, ordem) {
  const erros = [];
  const testar = async (modelo) => {
    if (comBusca) {
      const r1 = await tentarGemini(env, modelo, comBusca, erros);
      if (r1.texto !== undefined) return r1.texto;
      if (r1.status === 404) return null; // modelo não existe
    }
    const r2 = await tentarGemini(env, modelo, base, erros); // tenta sem busca
    return r2.texto !== undefined ? r2.texto : null;
  };

  // modelos do plano grátis (nov/2026), do melhor pro mais simples
  const primeiros = env.MODELO ? [env.MODELO] : (ordem || ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  // primeiro os modelos que não estão pausados; os pausados só se nenhum outro der certo
  const fila = primeiros.filter(m => !modeloPausado(m)).concat(primeiros.filter(modeloPausado));
  for (const m of fila) { const t = await testar(m); if (t !== null) return t; }
  if (!env.MODELO) {
    for (const m of await descobrirModelos(env)) {
      if (primeiros.includes(m) || modeloPausado(m)) continue;
      const t = await testar(m); if (t !== null) return t;
    }
  }
  throw new Error('Gemini: ' + (erros.slice(-2).join(' | ') || 'nenhum modelo disponível'));
}

// pergunta difícil? (explicações, contas, ciência, matéria da escola, perguntas longas)
function perguntaDificil(texto) {
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (t.length > 90) return true;
  return /\b(explica|explique|por que|porque|como funciona|qual a diferenca|diferenca entre|compare|resolve|resolva|calcula|calcule|equacao|formula|demonstr|prova que|fisica|quimica|biologia|matematica|historia|geografia|filosofia|redacao|teoria|significa|o que acontece|como (e|seria) possivel|e se)\b/.test(t);
}

async function perguntarGemini(env, sistema, mensagens) {
  const ultima = mensagens.length ? mensagens[mensagens.length - 1].texto : '';
  const dificil = perguntaDificil(ultima);
  const base = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: mensagens.map(m => ({ role: m.papel === 'karen' ? 'model' : 'user', parts: [{ text: m.texto }] })),
    // limite grande: os modelos novos "pensam" antes de responder, e o pensamento gasta desse limite.
    // Pensar demora: pergunta simples pensa o mínimo (resposta rápida); difícil pensa pouco.
    generationConfig: {
      maxOutputTokens: dificil ? 4096 : 2048,
      temperature: dificil ? 0.5 : 0.8,
      thinkingConfig: { thinkingLevel: dificil ? 'low' : 'minimal' },
    },
  };
  // pergunta difícil: começa pelo modelo mais esperto dos grátis
  const ordem = dificil ? ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'] : null;
  // a busca no Google (notícias) não existe no plano grátis: só liga com COM_BUSCA
  const comBusca = (env.COM_BUSCA && !env.SEM_BUSCA) ? { ...base, tools: [{ google_search: {} }] } : null;
  return rodarGemini(env, base, comBusca, ordem);
}

// transforma o áudio gravado pela Karen em texto (assim o iPhone não pede a permissão de "reconhecimento de fala")
async function transcreverGemini(env, audioBase64, mime) {
  const base = {
    contents: [{ role: 'user', parts: [
      { text: 'Transcreva exatamente o que a pessoa falou neste áudio, em português do Brasil. Responda só com a transcrição, sem aspas e sem comentários. Se não tiver fala nenhuma, responda vazio.' },
      { inline_data: { mime_type: mime, data: audioBase64 } },
    ] }],
    // transcrever não precisa pensar: nível mínimo e modelo "lite" (o mais rápido) primeiro
    generationConfig: { maxOutputTokens: 1024, temperature: 0, thinkingConfig: { thinkingLevel: 'minimal' } },
  };
  return rodarGemini(env, base, null, ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-4-hydrogen']);
}

async function perguntarClaude(env, sistema, mensagens) {
  // a API do Claude exige que a conversa comece com o usuário e alterne os papéis
  const msgs = [];
  for (const m of mensagens) {
    const role = m.papel === 'karen' ? 'assistant' : 'user';
    if (!msgs.length && role !== 'user') continue;
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + m.texto;
    else msgs.push({ role, content: m.texto });
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: env.MODELO || 'claude-haiku-5-5', max_tokens: 1024, system: sistema, messages: msgs }),
  });
  if (!r.ok) throw new Error('Claude: ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const d = await r.json();
  return (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
}

export default {
  async fetch(request, env) {
    const origem = request.headers.get('Origin') || '';
    const origemOk = ORIGENS_PERMITIDAS.includes(origem);
    const origemResposta = origemOk ? origem : ORIGENS_PERMITIDAS[0];

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origemResposta) });
    if (request.method === 'GET') {
      const url = new URL(request.url);
      if (url.searchParams.has('noticias')) {
        // ?noticias=1&debug=1 : abre direto no navegador (sem precisar do app) pra ver
        // feed por feed o que aconteceu (status, quantos itens, ou o erro) — não tem
        // nada secreto aqui, por isso não exige vir do app da Karen como o uso normal
        const debug = url.searchParams.has('debug');
        if (!origemOk && !debug) return json({ erro: 'origem' }, 403, origemResposta);
        try {
          if (debug) {
            const relatorio = [];
            const itens = await buscarNoticias(relatorio);
            return json({ relatorio, total_itens: itens.length }, 200, origemResposta);
          }
          return json({ itens: await buscarNoticias() }, 200, origemResposta);
        } catch (e) {
          console.log(String(e));
          return json({ erro: 'noticias', detalhe: String(e).slice(0, 200) }, 502, origemResposta);
        }
      }
      return new Response('Cofre da Karen funcionando. ✅', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    if (request.method !== 'POST') return json({ erro: 'metodo' }, 405, origemResposta);
    if (!origemOk) return json({ erro: 'origem' }, 403, origemResposta);

    let corpo;
    try { corpo = await request.json(); } catch (e) { return json({ erro: 'json' }, 400, origem); }

    if (!env.KAREN_SENHA || corpo.senha !== env.KAREN_SENHA) return json({ erro: 'senha' }, 401, origem);
    if (!env.GEMINI_API_KEY && !env.ANTHROPIC_API_KEY) return json({ erro: 'sem_chave' }, 500, origem);

    // pedido de transcrição de voz
    if (typeof corpo.audio === 'string') {
      if (!env.GEMINI_API_KEY) return json({ erro: 'sem_gemini' }, 400, origem);
      if (corpo.audio.length > 3000000) return json({ erro: 'audio_grande' }, 413, origem);
      const mime = (/^audio\/[\w.+-]+/.exec(String(corpo.mime || '')) || ['audio/mp4'])[0];
      try {
        const texto = await transcreverGemini(env, corpo.audio, mime);
        return json({ texto: texto.replace(/^["'“]|["'”]$/g, '').trim() }, 200, origem);
      } catch (e) {
        console.log(String(e));
        return json({ erro: 'ia', detalhe: String(e).slice(0, 200) }, 502, origem);
      }
    }

    const mensagens = (Array.isArray(corpo.mensagens) ? corpo.mensagens : [])
      .filter(m => m && typeof m.texto === 'string' && m.texto.trim())
      .slice(-MAX_MENSAGENS)
      .map(m => ({ papel: m.papel === 'karen' ? 'karen' : 'voce', texto: m.texto.slice(0, MAX_CARACTERES) }));
    if (!mensagens.length || mensagens[mensagens.length - 1].papel !== 'voce') return json({ erro: 'vazio' }, 400, origem);

    const nome = String(corpo.nome || 'Francisco').slice(0, 40);
    const agora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const sistema = instrucoes(nome, agora);

    try {
      const resposta = env.GEMINI_API_KEY
        ? await perguntarGemini(env, sistema, mensagens)
        : await perguntarClaude(env, sistema, mensagens);
      return json({ resposta: resposta || 'Hmm, me deu um branco. Pergunta de novo?' }, 200, origem);
    } catch (e) {
      console.log(String(e));
      return json({ erro: 'ia', detalhe: String(e).slice(0, 200) }, 502, origem);
    }
  },
};
