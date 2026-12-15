# Backend do PaiTutor (para outras pessoas usarem sem chave própria)

Este Worker guarda a chave Gemini como **segredo no servidor**. Com ele
publicado e o endereço colado em `src/agent/backendConfig.ts`
(`PAITUTOR_BACKEND_URL`), o site do GitHub Pages usa o backend por padrão:
ninguém precisa configurar chave no aparelho.

## Publicar (uma vez)

Pré-requisito: conta gratuita no [Cloudflare](https://dash.cloudflare.com/sign-up).

Na pasta `worker/`:

```bash
npx wrangler login
npx wrangler secret put GEMINI_API_KEY   # cole a chave quando pedir
npx wrangler deploy
```

O deploy mostra o endereço, algo como
`https://paitutor-api.SEU-USUARIO.workers.dev`. Passe esse endereço para a
Tomoko colar em `backendConfig.ts` e republicar o site — ou cole você mesmo
e faça o commit.

## Família ou público? (decisão de configuração)

- **Só família (recomendado):** defina também um código de acesso:

  ```bash
  npx wrangler secret put ACCESS_CODE    # invente um código e guarde
  ```

  Cada aparelho salva o código uma vez no Painel do Agente do PaiTutor.
  Sem o código certo, o backend recusa (HTTP 401).

- **Público:** não defina `ACCESS_CODE`. Qualquer pessoa com o link usa —
  e consome a cota da sua chave. Os limites abaixo continuam valendo.

Para trocar de ideia depois, basta definir ou apagar o segredo
(`npx wrangler secret delete ACCESS_CODE`); não precisa mexer no código.

## Proteções embutidas

- Só aceita chamadas dos endereços em `ALLOWED_ORIGINS` (CORS).
- Envio máximo de ~6 MB por missão (o app já limita a ~4 MB).
- No máximo 30 chamadas por hora por IP (melhor esforço por instância).
- Só os dois modelos que o app usa; anexos só imagem ou PDF.
- A chave nunca aparece no código, no repositório nem nas respostas.

## Conferir se está no ar

Abra `https://paitutor-api.SEU-USUARIO.workers.dev/api/health` no navegador
(a partir do site do PaiTutor a resposta é JSON com `geminiConfigured: true`;
acesso direto pela barra de endereços é recusado pelo CORS, o que é
esperado).
