# Karen: guia técnico do projeto

Karen é uma assistente pessoal de voz que roda no navegador do celular (PWA). Antes se chamava **Jarvis**. Ela fala no **feminino**.

- Site: https://franamaro1.github.io/Jarvis/ (GitHub Pages, branch `main`)
- O dono do projeto está aprendendo a programar: explique em português, de forma simples e curta.

## Arquivos
- `index.html`: o app inteiro (HTML, CSS e JS num arquivo só)
- `sw.js`: service worker. **A cada mudança, aumente a versão `jarvis-vN`** para o celular pegar a atualização
- `manifest.webmanifest`: nome e ícone do app instalado
- `worker/karen-ia.js`: "cofre" (Cloudflare Worker) que guarda a chave da IA na nuvem (Gemini com busca no Google, ou Claude)
- `CONFIGURAR-IA.md`: passo a passo para um adulto configurar a IA na nuvem
- `data/`, `icons/`, `vendor/`, `tools/`: dados, ícones e bibliotecas

## Cuidados
- **Nunca renomeie as chaves `jarvis_*` do localStorage** (ex.: `jarvis_config`). Isso apagaria os dados salvos do usuário.
- Teste antes de enviar: extraia os `<script>` do index.html e rode `node --check`; teste as frases alteradas digitando no campo `#typeInput` (Playwright com o Chrome do sistema funciona).
- Respostas da Karen são faladas: curtas, sem markdown. Emojis são removidos na fala.
- Conteúdo sempre apropriado para um público jovem.

## Como a Karen escolhe a resposta (`responderA`)
jogo ativo → contas (`responderConta`) → easter eggs → gírias (`responderGirias`) → heróis (`responderHerois`) → famosos (`responderFamosos`) → cumprimentos (`responderCumprimento`) → comandos (agenda, lembretes, tarefas, gastos, notas, carrinho, timer…) → respostas antigas → `SEM_RESPOSTA` (vai pra IA).

Antes de tudo, `trocarTuPorVoce` troca tu/vc/cê/contigo/teu/tua por você/seu/sua.

## Funções
- Voz (reconhecimento e fala), rosto animado com expressões. Com a IA na nuvem, a Karen grava o áudio (MediaRecorder) e o cofre transcreve com o Gemini (`gravarComIA`), pra o iPhone não pedir a permissão de reconhecimento de fala toda vez; se falhar, volta pro SpeechRecognition
- Lembretes com notificação, agenda, tarefas, timer, gastos, notas, lista de compras
- Notícias (aba "Notícias"): o cofre (`worker/karen-ia.js`) busca uns feeds RSS grátis (`FEEDS_NOTICIAS`: Adrenaline e IGN Brasil pra jogos/Marvel/CCXP, Globo Esporte pro futebol — todos confirmados funcionando) com `GET cfg.iaUrl + '?noticias=1'` e devolve `{itens:[{titulo,link,fonte,data,imagem}]}`. `?noticias=1&debug=1` (sem precisar vir do app) mostra um relatório feed por feed (status, quantos itens, erro) — usar sempre que trocar algo em `FEEDS_NOTICIAS`, porque vários feeds "óbvios" (Omelete, Jovem Nerd, ESPN Brasil, G1 Futebol, Google Notícias) na prática não funcionam (sem RSS próprio, ou o Google bloqueia pedido de Cloudflare com 503). Cada item usa a fonte real (tag `<source>`, quando o feed informa) ou o nome da lista; `imagem` vem de `<enclosure>`/`<media:content>`/primeira `<img>` da descrição, pode vir `null`. Funciona mesmo sem `GEMINI_API_KEY`/`ANTHROPIC_API_KEY`, só precisa do endereço do cofre configurado. Cache de 15 min no `localStorage` (`jarvis_noticias_cache`). Pedir "Karen, quais as notícias" na conversa chama `responderManchetes()`, que fala um resumo e manda abrir a aba
- E-mails (aba "E-mails"): login com Google direto no navegador (Google Identity Services, `accounts.google.com/gsi/client`), sem backend nenhum. `GMAIL_CLIENT_ID` é o Client ID do projeto OAuth do Francisco (não é segredo, fica fixo no código); escopo só leitura `gmail.readonly`. Token de acesso fica só em `localStorage` (`jarvis_gmail_token`), nunca commitado; **a "chave secreta" (client secret) do Google Cloud nunca é usada no app**. Lista os últimos e-mails da caixa de entrada (`gmail.googleapis.com/gmail/v1/users/me/messages`) com remetente, assunto e um trecho; clicar abre o e-mail no site do Gmail. Cache de 2 min (`jarvis_mail_cache`); botão "Sair" revoga o acesso local (pra revogar de verdade: myaccount.google.com/permissions)
- Contas (operadores, números por extenso, raiz, potência, porcentagem)
- Gírias e easter eggs (67, aura, sigma, papo reto, GG, sextou, rizz, NPC, brainrot…)
- Heróis da Marvel e famosos (esportes, música, internet, ciência)
- Jogos: pedra-papel-tesoura, adivinhar o número, par ou ímpar, cara ou coroa, dado
- Clima (`pareceClima`/`responderClima`): Open-Meteo, grátis e sem chave. Usa a cidade falada, a cidade dos Ajustes (`cfg.cidade`) ou a localização do aparelho. Uma resposta curta tipo "e no Rio de Janeiro" (sem palavra de clima) também funciona como continuação, mas só logo depois de uma pergunta de clima (`pareceClimaContinuacao` + variável `ultimoFoiClima`)

## IA
Quando não sabe responder (`SEM_RESPOSTA`):
1. IA na nuvem pelo cofre (`cfg.iaUrl` + `cfg.iaSenha`). Status: funcionando com Gemini grátis (variável `SEM_BUSCA=1`; sem `MODELO` o cofre troca de modelo quando um acaba a cota; sem notícias no plano grátis). Erros 429/503 viram mensagens amigáveis (`erroIAamigavel`). Perguntas difíceis (`perguntaDificil` no cofre) vão primeiro pro `gemini-4-hydrogen` com limite de 4096 tokens (o "pensamento" do modelo gasta desse limite)
2. IA no celular (WebLLM, `Llama-3.2-1B-Instruct-q4f16_1-MLC`, `cfg.iaLocal`). Não responde notícias (`pareceNoticia`): avisa que precisa da IA na nuvem
3. Senão, `respostaNaoSei()`

O histórico das últimas ~12 mensagens vai junto (`historicoConversa`).

## Ideias pendentes
Voz feminina por padrão, mais jogos (quiz, forca, charadas), visual novo, IA maior no celular (3B), pulseira ESP32 (sem Bluetooth no Safari do iPhone).

## Gmail (implementado)
O Francisco criou o projeto no Google Cloud (modo "Testing", só ele como usuário de teste) e o Client ID OAuth: `234184787751-4gqqnu5qvkbltj8dqpga8mbp9rjk09bn.apps.googleusercontent.com` (tipo "Web application", só com `https://franamaro1.github.io` em Authorized JavaScript origins, sem redirect URI e sem client secret usado no app). Ele usa o Gmail mesmo não sendo seu e-mail principal (o principal é iCloud); se quiser ver o e-mail do iCloud na Karen, dá pra configurar encaminhamento do iCloud pro Gmail depois (ainda não feito).
