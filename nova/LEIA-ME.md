# NOVA: controle financeiro pessoal

Aplicativo web instalável (PWA) com assistente por voz, para uma única pessoa. Usa só planos gratuitos: Supabase (login e banco) e Cloudflare (hospedagem).

## Publicar (uma única vez, sem programar)

### 1. Banco de dados: supabase.com
1. Crie uma conta e um projeto gratuito. Região sugerida: **South America (São Paulo)**.
2. Abra **SQL Editor**, cole todo o conteúdo de [`supabase/migrations/20260101000000_nova.sql`](supabase/migrations/20260101000000_nova.sql) e clique em **Run**. Execute só uma vez.
3. Em **Authentication → Users → Add user → Create new user**, informe seu e-mail e uma senha forte e marque **Auto Confirm User**.
4. Em **Authentication → Sign In / Providers**, desligue **Allow new users to sign up**. Mesmo que você esqueça, o banco recusa uma segunda conta.
5. Em **Project Settings → API Keys**, copie a chave **publishable** (ou **anon**). Copie também a **Project URL**, em **Data API**. Nunca use a chave *secret* nem a *service_role*.

### 2. Hospedagem: dash.cloudflare.com
1. **Workers & Pages → Create application → From Git repository → GitHub** e escolha este repositório.
2. Preencha:

| Campo | Valor |
|---|---|
| Project name | `nova-vitor` (igual ao `name` de `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Path / Root directory | `nova` |
| Variável de **build** `VITE_SUPABASE_URL` | a Project URL |
| Variável de **build** `VITE_SUPABASE_KEY` | a chave publishable |

3. Em **Settings → Build → Branch control**, escolha como produção a branch onde está a pasta `nova` e publique de novo.
4. O endereço termina em `.workers.dev`. No Supabase, em **Authentication → URL Configuration**, coloque-o em **Site URL**. É o que faz o "Esqueci minha senha" funcionar.

### 3. Instalar no iPhone
1. Abra o endereço no **Safari**.
2. Toque em **Compartilhar → Adicionar à Tela de Início → Adicionar**.
3. Abra o NOVA pelo ícone e entre com seu e-mail e senha.

**Voz no iPhone:** o iOS 27 tem um defeito que pode interromper o reconhecimento de voz em apps abertos pela Tela de Início (WebKit 321436). Quando isso acontece, o NOVA avisa e o microfone verde passa a abrir o teclado: toque no microfone do teclado, fale e envie. As respostas em voz alta ficam desligadas no iPhone porque tocar som também trava o microfone.

**Anotar falando ou digitando, sem abrir o app:** execute também [`supabase/migrations/20260102000000_siri.sql`](supabase/migrations/20260102000000_siri.sql) e, em seguida, [`supabase/migrations/20260103000000_desfazer.sql`](supabase/migrations/20260103000000_desfazer.sql) no SQL Editor, depois abra Configurações → Anotar sem abrir o app → Ativar e cole cada texto no seu atalho. A frase é interpretada em `/api/siri` (no seu próprio Cloudflare), sem IA externa, e **salva direto, sem confirmação**. A chave não lê saldo nem transações e pode ser cancelada no app. Dizer ou escrever "desfazer" apaga o último lançamento feito por atalho (24 h). No Apple Pay, a automação Transação do iPhone manda valor, loja e cartão, e o atalho pergunta só o que foi; se o cartão tiver o mesmo nome de um cadastrado, entra na fatura.

## Como o NOVA faz as contas
- **Crédito:** a compra é despesa no dia em que acontece (cada parcela, no seu mês) e só mexe no saldo quando você paga a fatura. O pagamento da fatura não é despesa.
- **Metas:** aportes saem do saldo disponível, mas não são despesa. Excluir a meta devolve o valor ao saldo.
- **Contas:** ao tocar em Pagar, a despesa é criada sozinha. Não lance de novo.
- **Compra no dia do fechamento** entra na fatura seguinte.
- Tudo é calculado em centavos inteiros.

## Limites dos planos gratuitos
- O Supabase **pausa** projetos gratuitos após cerca de 7 dias sem uso. Os dados são mantidos; reative no painel.
- Não há backup automático. Exporte o JSON em **Configurações → Backup** de vez em quando.

## Privacidade
- Os comandos são interpretados no aparelho por regras locais, sem IA externa.
- O áudio é transcrito pelo serviço de voz do navegador (Google no Chrome, Apple no Safari). Quem não quiser usar esse serviço pode digitar.
- Uma cópia dos últimos dados fica no aparelho para consulta sem internet e é apagada ao sair da conta.

## Desenvolvimento
```bash
npm ci
cp .env.example .env.local           # preencha as duas variáveis
npm run dev
npm test                             # regras financeiras e assistente
dev/stack.sh /tmp/nova-stack         # PostgreSQL 16 + GoTrue + PostgREST locais (Linux x86-64, root)
NOVA_TEST_DB=1 npm test              # inclui RLS, faturas, recorrência e backup no banco real
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_KEY=sb_publishable_teste npm run build
node dev/e2e.cjs dist /tmp           # navegador, desktop e iPhone (requer Playwright)
```
`dev/` e `tests/` nunca são publicados. O app começa sem nenhuma movimentação.
