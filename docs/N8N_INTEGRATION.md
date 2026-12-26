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

## Falta

Ativar e pausar pela Athenyra **muda só a situação no sistema; ainda não liga nem desliga o fluxo no n8n**. Também falta importar fluxos direto do n8n (hoje, a equipe cola o JSON exportado).
