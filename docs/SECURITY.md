# Segurança

## Em funcionamento

- **Isolamento em duas camadas:** o servidor confere a sessão e o banco aplica RLS em toda consulta. A `service_role` não é usada.
- **Menor privilégio:** o usuário do banco não lê tabelas sozinho. Funções privadas são liberadas uma a uma.
- **2FA:** obrigatório para a equipe, exigido também pelo banco. Cliente que ativa não entra mais só com a senha.
- **Sessão:** cookies inacessíveis a scripts; troca de senha encerra as outras sessões. O banco confere a sessão a cada requisição: ao sair, uma cópia do acesso deixa de valer na hora. Duração máxima: 12 horas para a equipe e 30 dias para clientes.
- **Senhas:** pelo menos 10 caracteres; as mais óbvias são recusadas.
- **Visitante sem login:** nenhum acesso a tabelas ou funções. Tabela nova nasce fechada.
- **Rastreadores:** nenhum. Fontes servidas pelo próprio sistema, sem propaganda, medição ou conteúdo de terceiros; as páginas pedem para não aparecer em buscadores.
- **Entrada:** todo campo é validado e os desconhecidos são recusados.
- **Origem e conteúdo:** requisições de outros sites são recusadas; política de conteúdo com código único por resposta.
- **Tentativas:** 10 logins por conta e 40 por endereço a cada 15 minutos.
- **Conta criada na tela de login:** nasce sem vínculo com nenhuma organização e não vê dado algum. Só Super Admin e Administrador, com 2FA, veem a fila e liberam para um cliente, e só contas com e-mail confirmado.
- **CPF da pessoa:** fica em `profile_documents`, que só ela lê. Colegas e equipe interna não veem, e a auditoria não guarda o número. É cifrado antes de chegar ao banco, e a chave fica só no servidor.
- **Troca de e-mail:** pede a senha atual e só vale depois de abrir o link enviado ao endereço novo.
- **Tipo de conta:** o banco recusa mudança de cargo, ou convite acima de Colaborador, feito por quem não é da equipe.
- **Ver como cliente:** o acesso continua sendo o do administrador; o servidor retira documentos internos, detalhes técnicos e dados da equipe. O bloqueio de alterações é da tela, para evitar enganos: não é uma barreira de segurança contra o próprio administrador.
- **Webhook:** assinatura HMAC, validade de 5 minutos e proteção contra repetição.
- **Credenciais de integrações:** AES-256-GCM, sem leitura pela tela.
- **Auditoria:** registra autor e campos alterados, sem valores pessoais. Ninguém edita nem apaga.
- **Alertas de criação:** dizem o tipo, a empresa e o login. Nome de paciente e conteúdo não entram.
- **Relatórios:** só a equipe envia, e o banco confere. O leitor de PDF é do próprio sistema, sem serviço de terceiros.
- **Arquivos:** pasta privada por organização, tipos permitidos, conferidos também pelo conteúdo, e limite de 20 MB.

## Limites conhecidos

- Os testes usam PostgreSQL real, mas login e arquivos simulados. É preciso repetir a conferência no Supabase real.
- Arquivos enviados não passam por antivírus.
- Suspeitas são registradas, mas ainda não geram alerta.
- Registros de acesso com mais de 12 meses são apagados sozinhos. A exclusão de contas e empresas ainda depende de ação manual.
- Telefones, contatos, conversas e documentos não são cifrados campo a campo: contam com o isolamento por empresa e com a cifra do disco do Supabase.
- Não há proteção própria contra ataques de volume; ela depende da hospedagem.
- Falta a revisão de segurança independente antes do lançamento.
