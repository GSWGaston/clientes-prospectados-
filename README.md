# Prospecção de clientes

Site estático (HTML/CSS/JS puro, sem build) para salvar estabelecimentos que podem virar clientes: nome, local, se tem site, tópicos do que pode melhorar com prints, e uma print principal mostrada no card.

- Os dados ficam **no navegador** (IndexedDB). Celular e computador têm dados separados: use **Backup → Exportar/Importar** para levar de um para o outro.
- Limpar os dados do navegador apaga tudo: exporte um backup de vez em quando.

## Deploy no Vercel
Importe o repositório no Vercel, framework **Other**, sem comando de build. Pronto.

## Teste
`node tests/smoke.mjs` (precisa do `playwright` instalado e de `python3`).
