# Ligar o e-mail de verdade na Karen — guia para os pais

A Karen vai ganhar uma aba que mostra os e-mails recebidos de verdade, do Gmail do Francisco.

⚠️ **Isso dá acesso à conta de e-mail de verdade dele.** Por isso, esse passo é bom fazer junto com um adulto, mesmo sendo tudo de graça e sem senha guardada em lugar nenhum.

⏱️ Leva uns 15 minutos. É melhor fazer no computador, logado com a conta Google do Francisco (a mesma do e-mail que ele quer ver na Karen).

💰 **Grátis.** Não precisa de cartão.

---

## Por que não dá pra simplesmente "ligar"?

Pra um app ler e-mail de alguém, o Google exige um "crachá" (OAuth) que **só aquela pessoa concede, de propósito, clicando "permitir"**. Esse crachá é criado num projeto no Google Cloud. Como o código da Karen é público, ele **não guarda senha nem segredo nenhum** — ele só guarda um "número de identificação" do projeto (o Client ID), que sozinho não dá acesso a nada: quem acessa é sempre a pessoa que faz login e clica permitir.

---

## Passo 1 — Criar o projeto no Google Cloud

1. Entre em **https://console.cloud.google.com** com a conta Google do Francisco.
2. Aceite os termos, se aparecerem.
3. No topo, clique em **Select a project** → **New Project**.
4. Nome: **Karen** (ou outro nome). Clique em **Create**.
5. Espere uns segundos e selecione o projeto novo no topo.

## Passo 2 — Ligar a Gmail API

1. No menu da esquerda (ou busca no topo), vá em **APIs & Services** → **Library**.
2. Procure por **Gmail API** e clique nela.
3. Clique em **Enable**.

## Passo 3 — Tela de consentimento (o aviso que aparece ao fazer login)

1. Vá em **APIs & Services** → **OAuth consent screen**.
2. Tipo de usuário: **External**. Clique em **Create**.
3. Preencha **App name** (ex.: "Karen"), **User support email** (o do Francisco) e **Developer contact email** (o mesmo). Avança clicando em **Save and Continue** nas próximas telas, sem precisar preencher mais nada.
4. Na tela de **Scopes**, clique em **Add or Remove Scopes**, procure por `gmail.readonly` (ler e-mails, mas não apagar nem enviar) e marque ele. Salve.
5. Na tela de **Test users**, clique em **Add Users** e adicione o próprio e-mail do Francisco. **Isso é obrigatório** — sem isso o login vai dar erro.
6. Termine e volte pro painel. O app fica em modo **Testing**: só funciona pra quem foi adicionado na lista acima, e não precisa de aprovação do Google.

## Passo 4 — Criar a credencial (o Client ID)

1. Vá em **APIs & Services** → **Credentials**.
2. Clique em **Create Credentials** → **OAuth client ID**.
3. Tipo de aplicativo: **Web application**.
4. Nome: **Karen Web**.
5. Em **Authorized JavaScript origins**, clique em **Add URI** e cole exatamente:
   `https://franamaro1.github.io`
6. **Não precisa** preencher "Authorized redirect URIs" — deixe em branco.
7. Clique em **Create**. Vai aparecer um **Client ID**, parecido com
   `123456789-abc...xyz.apps.googleusercontent.com`.
8. Copie esse Client ID (não tem segredo nenhum junto — só esse número mesmo).

## Passo 5 — Me mandar o Client ID

Cole o Client ID aqui no chat (ele não é secreto, só identifica o projeto — quem autoriza de verdade é sempre o login do Francisco). Com ele, eu termino de montar a aba de E-mails na Karen: login com o Google, lista dos e-mails recebidos, só leitura.

---

## Dúvidas

**É seguro?** Sim. Nada de senha ou chave fica no código. Quem decide se a Karen pode ver os e-mails é sempre a pessoa fazendo login com a conta Google dela, numa tela do próprio Google — e dá pra revogar isso a qualquer momento.

**Como desligar depois?** Em **myaccount.google.com/permissions**, procure "Karen" e clique em remover acesso.

**Posso trocar pra outro e-mail depois?** Dá sim — é só adicionar o outro e-mail nos "Test users" do Passo 3 e fazer login com ele na Karen.

**O projeto expira?** Em modo "Testing", o Google pode pedir pra renovar o consentimento a cada 7 dias (é só clicar em permitir de novo). Se quiser sem esse aviso, dá pra publicar o app como produção depois — mas aí o Google pode pedir verificação, porque o escopo mexe com e-mail. Não precisa disso pra uso só do Francisco.
