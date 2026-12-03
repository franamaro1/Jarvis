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
- Notícias (aba "Notícias"): o cofre (`worker/karen-ia.js`) busca uns feeds RSS grátis (`FEEDS_NOTICIAS`, sem chave nenhuma) com `GET cfg.iaUrl + '?noticias=1'` e devolve `{itens:[{titulo,link,fonte,data}]}`. Funciona mesmo sem `GEMINI_API_KEY`/`ANTHROPIC_API_KEY`, só precisa do endereço do cofre configurado. Cache de 15 min no `localStorage` (`jarvis_noticias_cache`). Pedir "Karen, quais as notícias" na conversa chama `responderManchetes()`, que fala um resumo e manda abrir a aba
- Contas (operadores, números por extenso, raiz, potência, porcentagem)
- Gírias e easter eggs (67, aura, sigma, papo reto, GG, sextou, rizz, NPC, brainrot…)
- Heróis da Marvel e famosos (esportes, música, internet, ciência)
- Jogos: pedra-papel-tesoura, adivinhar o número, par ou ímpar, cara ou coroa, dado
- Clima (`pareceClima`/`responderClima`): Open-Meteo, grátis e sem chave. Usa a cidade falada, a cidade dos Ajustes (`cfg.cidade`) ou a localização do aparelho

## IA
Quando não sabe responder (`SEM_RESPOSTA`):
1. IA na nuvem pelo cofre (`cfg.iaUrl` + `cfg.iaSenha`). Status: funcionando com Gemini grátis (variável `SEM_BUSCA=1`; sem `MODELO` o cofre troca de modelo quando um acaba a cota; sem notícias no plano grátis). Erros 429/503 viram mensagens amigáveis (`erroIAamigavel`). Perguntas difíceis (`perguntaDificil` no cofre) vão primeiro pro `gemini-4-hydrogen` com limite de 4096 tokens (o "pensamento" do modelo gasta desse limite)
2. IA no celular (WebLLM, `Llama-3.2-1B-Instruct-q4f16_1-MLC`, `cfg.iaLocal`). Não responde notícias (`pareceNoticia`): avisa que precisa da IA na nuvem
3. Senão, `respostaNaoSei()`

O histórico das últimas ~12 mensagens vai junto (`historicoConversa`).

## Ideias pendentes
Voz feminina por padrão, mais jogos (quiz, forca, charadas), visual novo, IA maior no celular (3B), pulseira ESP32 (sem Bluetooth no Safari do iPhone).

## Gmail (planejado, ainda não implementado)
O Francisco quer uma aba de e-mails de verdade (Gmail). Vai precisar de:
1. Um Google Cloud Project (o Francisco cria, com login Google próprio) com a Gmail API ligada e uma tela de consentimento OAuth em modo "Testing" (não precisa de verificação do Google pra uso só dele).
2. Um OAuth Client ID do tipo "Web application", **sem client secret no app** (fluxo Authorization Code + PKCE, ou Google Identity Services), porque o repositório é público.
3. O token de acesso guardado só no navegador (localStorage), nunca commitado.
4. Escopo mínimo: `gmail.readonly` (só ler, não precisa de escrita).
Combinamos de orientar o Francisco a criar o projeto/credencial (com os pais cientes, já que acessa a conta de e-mail de verdade dele) antes de implementar o código da aba.
