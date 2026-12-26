'use client';
import { EMPRESA } from '@/modules/empresa';
import { t, usePronto } from './idioma';
import { Marca } from './ui';
// Ao mudar o sentido do texto, atualize a versão e a data abaixo e a versão do aceite (tabela consents).
const PARTES: [string, string[]][] = [
  ['Quem cuida dos seus dados', [
    'A Athenyra decide como usar os dados da sua conta de acesso: cadastro, login e segurança.',
    'Os dados de clientes e pacientes registrados aqui pertencem à empresa que os atende. Ela decide o que registrar e por quê; a Athenyra só guarda e processa esses dados a pedido dela.',
  ]],
  ['O que guardamos', [
    'Cadastro: nome, sobrenome, e-mail, telefone e, se você informar, CPF.',
    'Segurança: datas e horários de acesso, endereço de internet, tipo de navegador, tentativas de login e registro de quem alterou cada informação.',
    'Registros da empresa: contatos, conversas, agenda, tarefas, documentos e cobranças.',
    'Dados de saúde são sensíveis. A empresa só deve registrá-los quando forem necessários ao atendimento e a lei permitir.',
  ]],
  ['Para que usamos', [
    'Para dar acesso e prestar o serviço contratado (execução de contrato).',
    'Para proteger contas e investigar acessos indevidos (legítimo interesse e prevenção a fraudes).',
    'Para cumprir a lei, como guardar registros de acesso e documentos fiscais (obrigação legal).',
    'Não vendemos dados, não os usamos em propaganda e não tomamos decisões automáticas sobre você.',
  ]],
  ['Quem pode ver', [
    'As pessoas da sua empresa, conforme o cargo de cada uma, e a equipe Athenyra que atende a sua empresa. Uma empresa nunca vê os dados de outra.',
    'O CPF informado no perfil é cifrado e, no sistema, só aparece para você.',
    'Fornecedores que fazem o sistema funcionar: Supabase (banco de dados, login e arquivos), a hospedagem do sistema e o serviço de envio de e-mails. Eles não podem usar os dados para outros fins.',
    'Se a sua empresa conectar outros serviços, como canais de mensagem, os dados necessários passam por eles.',
    'Autoridades, quando a lei ou uma ordem judicial exigir.',
  ]],
  ['Dados fora do Brasil', [
    'Alguns fornecedores são estrangeiros e podem tratar dados em outros países. Nesses casos, seguimos as regras da LGPD para transferência internacional.',
  ]],
  ['Por quanto tempo', [
    'Conta e registros da empresa: enquanto o serviço estiver ativo. Depois, são excluídos ou devolvidos, exceto o que a lei mandar guardar.',
    'Registros de acesso: 12 meses.',
    'Histórico de alterações: enquanto o serviço estiver ativo e pelo prazo necessário para defesa em processos.',
  ]],
  ['Como protegemos', [
    'Os dados de cada empresa ficam separados no próprio banco, a conexão é cifrada e cada ação confere a permissão da pessoa.',
    'A equipe Athenyra usa verificação em duas etapas, e as alterações ficam registradas.',
    'Nenhum sistema é totalmente livre de riscos. Se houver um incidente que possa causar dano relevante, avisaremos os afetados e a autoridade de proteção de dados (ANPD).',
  ]],
  ['Cookies e rastreadores', [
    'Usamos só os cookies necessários: manter você conectado e lembrar o tema e o idioma.',
    'Não há cookies de propaganda, medição de audiência nem rastreadores de outras empresas.',
  ]],
  ['Seus direitos', [
    'Em Meu perfil você pode ver, corrigir e baixar os seus dados, e pedir a exclusão da conta.',
    'Você também pode pedir informações sobre o uso e o compartilhamento, a transferência dos dados e se opor a um uso.',
    'Se você é cliente ou paciente de uma empresa que usa a Athenyra, faça o pedido a ela. Nós a ajudamos a responder.',
    'Se a resposta não resolver, você pode reclamar à ANPD.',
  ]],
  ['Menores de idade', [
    'As contas são para maiores de 18 anos. Dados de crianças e adolescentes atendidos por uma empresa exigem os cuidados e autorizações previstos em lei, sob responsabilidade dela.',
  ]],
  ['Mudanças nesta política', [
    'Quando algo importante mudar, avisaremos antes, por e-mail ou dentro do sistema.',
  ]],
];
export function Politica() {
  if (!usePronto()) return null; const e = EMPRESA;
  return <article className="politica"><Marca /><h1>{t('Política de privacidade')}</h1><p className="mut">{t('Como a Athenyra cuida dos seus dados.')} {t('Versão 1, de 26 de dezembro de 2026.')}</p>
    {PARTES.map(([n, ps]) => <section key={n}><h2>{t(n)}</h2><ul>{ps.map((p) => <li key={p}>{t(p)}</li>)}</ul></section>)}
    <section><h2>{t('Contato')}</h2>
      {(e.razaoSocial || e.cnpj || e.endereco) && <p>{[e.razaoSocial, e.cnpj && t('CNPJ {0}', e.cnpj), e.endereco].filter(Boolean).join(' · ')}</p>}
      {e.encarregado && <p>{t('Responsável por privacidade: {0}', e.encarregado)}</p>}
      {e.emailPrivacidade && <p><a href={`mailto:${e.emailPrivacidade}`}>{e.emailPrivacidade}</a></p>}
      <p>{t('Dúvidas sobre privacidade podem ser enviadas pelo Suporte, dentro do sistema.')}</p></section></article>;
}
