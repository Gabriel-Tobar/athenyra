# Integração com o n8n

## Pronto: receber execuções

Ao terminar, o fluxo envia `POST /api/webhooks/n8n`:

```json
{ "evento": "id-unico-da-execucao", "automacao": "uuid", "sucesso": true, "inicio": "2026-01-01T12:00:00Z", "clientes": 1, "erro": "texto simples para o cliente", "detalhe": "erro técnico, só para a equipe" }
```

Cabeçalhos:

- `x-athenyra-momento`: segundos desde 1970
- `x-athenyra-assinatura`: HMAC-SHA256, em hexadecimal, de `momento.corpo`, com `N8N_WEBHOOK_SECRET`

O mesmo `evento` enviado de novo é ignorado.

## Pronto: receber mensagens do WhatsApp

A cada mensagem, do contato ou da IA, o fluxo envia `POST /api/webhooks/mensagens`, com os mesmos cabeçalhos de assinatura:

```json
{ "evento": "id-unico-da-mensagem", "automacao": "uuid", "telefone": "5511999999999", "nome": "Ana", "autor": "contato", "texto": "Quanto custa a limpeza?", "etapa": "Em conversa" }
```

- `autor`: `contato` ou `ia`. `nome` e `etapa` são opcionais.
- Telefone novo vira contato e entra na primeira etapa do funil. `etapa` move o interessado para a etapa com esse nome.
- A resposta traz `responder`. Quando for `false`, a IA não deve responder: por exemplo, uma pessoa da equipe assumiu a conversa.
- A empresa é a dona da automação; o fluxo não escolhe a empresa. Automação de demonstração é recusada.

## Automações de demonstração

Têm `automations.demo = true` e aparecem com a etiqueta "Demonstração". O mapa, os números e as conversas de exemplo ficam só em `src/modules/fluxos.ts`: não vão para o banco nem para os relatórios. O mapa é um desenho por tipo de automação, não uma leitura do fluxo real.

## Falta

Conectar um número de WhatsApp e uma IA: o endereço acima está pronto, mas nada o chama ainda.


Ativar e pausar pela Athenyra **muda só a situação no sistema; ainda não liga nem desliga o fluxo no n8n**. Também falta importar fluxos direto do n8n (hoje, a equipe cola o JSON exportado).
