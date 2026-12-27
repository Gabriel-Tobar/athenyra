# Padrão visual

Status: aplicado em `src/app/estilos.css`. A marca é só o nome Athenyra, sem símbolo. O ícone da aba do navegador é uma estrela amarela sobre preto.

## Conceito

Claro, com espaço e cara de aplicativo: superfícies brancas sobre cinza claro, preto para contraste e amarelo como único destaque. Três temas, escolhidos em Configurações: claro (padrão), escuro e automático, que segue o aparelho. O escuro só troca os valores dos tokens.

## Cores

Valores do tema claro. Os do escuro ficam em `:root[data-tema=escuro]`, repetidos no automático.

| Uso | Token | Valor |
|---|---|---|
| Fundo | `--bg` | `#f2f2f0` |
| Painel | `--card` | `#fff` |
| Painel de apoio | `--card2` | `#ececea` |
| Linha | `--line` | `#e1e1de` |
| Borda de campo | `--field` | `#85847f` |
| Texto | `--ink` | `#141413` |
| Texto de apoio | `--mut` | `#5c5b57` |
| Destaque | `--pri` | `#ffcb05` |
| Destaque suave | `--soft` | `#fff3bf` |
| Superfície escura | `--noite` | `#141413` |
| Gráfico, séries 1 e 2 | `--c1`, `--c2` | `#f7c000`, `#3a3a37` |
| Sucesso, atenção e erro | `--ok`, `--warn`, `--bad` | `#17683f`, `#7a4f00`, `#a92b20` |

- **O amarelo é sempre preenchimento, com texto preto por cima.** A cor do texto é `--onpri`, igual nos dois temas. Nunca amarelo como texto sobre fundo claro: não dá leitura.
- Componentes usam só tokens. Estados sempre têm texto, nunca só cor.

## Tipografia

- Títulos e números grandes: **Source Serif 4**. Todo o resto: **Instrument Sans**. As duas são livres e servidas pelo próprio sistema.
- Elas seguem o estilo da Anthropic, cujas fontes são de uso exclusivo e não podem ser copiadas.
- Texto em 16px; o menor tamanho é 13px.

## Layout

- **Em cima:** logo à esquerda; notificações e perfil à direita. O menu do perfil guarda as páginas menos usadas.
- **Notificações:** quadro pequeno logo abaixo do sino, que fecha ao clicar fora ou com Esc.
- **Agenda:** mês pequeno e agendas coloridas ao lado; dia, semana, mês e lista no quadro principal. Clicar em um horário vazio cria um evento.
- **Ver como cliente:** faixa preta fixa em cima, com o nome do cliente e a saída.
- **Embaixo:** barra flutuante só com ícones. O nome aparece ao passar o mouse ou focar, e sempre existe para leitores de tela.
- **Clientes:** quadros agrupados em "Precisam de atenção", "Tudo certo" e "Suspensos". Dentro de cada um, as seções daquele cliente ficam em uma barra lateral; no tablet e no celular, viram botões em cima. É o único lugar com barra lateral.
- **Criar:** botão amarelo no topo da área do cliente, com o que aquela pessoa pode criar.
- **Relatórios:** o mais recente em destaque e os outros em cartões, com filtros de nome, mês e semana. O PDF abre dentro do sistema.
- **Hoje:** quatro números, as consultas do dia e, ao lado, as filas de quem precisa de mensagem.
- **Páginas de cada cliente:** ordem e nomes em Personalizar. A barra leva até 7; as demais vão para o menu do perfil. Regras em `src/modules/quadros.ts`.
- **Modelos:** aba dentro de Clientes.
- Toda página reserva espaço embaixo para a barra não cobrir o conteúdo.
- Onde cada página aparece é definido em `src/modules/menus.ts`.

## Medidas

- Cantos: botões e seletores redondos, 12px em campos, 22px em painéis, 26px em janelas.
- Botões e campos com pelo menos 44px de altura; seletores, pelo menos 38px.

- Setas de botões e seletores ficam a pelo menos 14px da borda.
- **Nunca usar `<select>` do navegador:** toda lista de escolha usa `Seletor`.

## Movimento

- Página: sai em 0,13s e entra em 0,5s. Janelas têm entrada e saída. Cartões entram em sequência.
- Números contam até o valor. Botões sobem e recebem um brilho ao passar o mouse.
- Entrada e carregamento usam um fundo desfocado que segue o mouse (`fundo.tsx`).
- Tudo fica parado para quem prefere menos movimento.

## Componentes

Em `src/componentes`: `ui.tsx` (base), `fundo.tsx`, `lista.tsx` (listas, formulários e conversas), `modulos.tsx` (telas), `paineis.tsx` (início, clientes, automações e pessoas), `casca.tsx` (moldura), `seletor.tsx` (listas de escolha), `criar.tsx` (menu Criar), `relatorios.tsx` (relatórios e leitor de PDF), `clinica.tsx` (Hoje, pacientes e avisos), `modelos.tsx` (personalizar e modelos) e `acesso.tsx` (login).

## Textos

- Frases curtas e palavras do dia a dia. "Pausar", e não "Suspender execução".
- O botão diz o que acontece: "Enviar link", e não "OK".
- Mensagem de erro explica o que houve e o que fazer.

## Acessibilidade

- Contraste mínimo de 4,5:1 em textos e 3:1 em bordas de campos.
- Tudo funciona pelo teclado, com foco visível.
- Todo campo tem rótulo. Todo gráfico tem versão em tabela.
