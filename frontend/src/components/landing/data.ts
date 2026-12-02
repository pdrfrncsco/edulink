import { PROVINCE_LIST } from '@/components/admin/onboarding/types';
import { getDisplayRootDomain } from '@/lib/siteUrls';

export type TutelaType = 'MED_K12' | 'MESCTI_HIGHER_ED';
export type PersonaKey = 'direcao' | 'docentes' | 'estudantes';

export const ROOT_DOMAIN = getDisplayRootDomain();
export const ADMIN_URL = process.env.NEXT_PUBLIC_ADMIN_URL || '/admin';
export const PORTAL_URL = process.env.NEXT_PUBLIC_PORTAL_URL || '/portal';
export const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_SALES_WHATSAPP || '244923000000').replace(/\D/g, '');
export { PROVINCE_LIST };

export const SIMULATOR_COLORS = [
  { hex: '#0F766E', label: 'Verde Institucional' },
  { hex: '#1D4ED8', label: 'Azul Académico' },
  { hex: '#1E3A5F', label: 'Azul Marinho' },
  { hex: '#991B1B', label: 'Bordô Clássico' },
  { hex: '#B45309', label: 'Âmbar Dourado' },
];

export const PERSONA_DATA: Record<
  PersonaKey,
  {
    title: string;
    subtitle: string;
    highlight: string;
    items: { title: string; desc: string }[];
  }
> = {
  direcao: {
    title: 'Para Direções Escolares e Secretarias',
    subtitle:
      'Entregue os documentos uma única vez e receba o domínio, o site institucional e as contas configuradas sem contratar agência web nem equipa técnica interna.',
    highlight: 'Pagamento em Kwanzas com Fatura Eletrónica AGT',
    items: [
      {
        title: 'Site Oficial e Domínio .edu.ao',
        desc: 'Submetemos o pedido na DNS.AO, configuramos o certificado SSL e publicamos o site com os requisitos exigidos nas verificações da Google e Microsoft.',
      },
      {
        title: 'Importação em Lote por Excel / CSV',
        desc: 'Registe 500 ou 2.000 estudantes de uma só vez. Ao anular uma matrícula, os acessos em nuvem e a validação do cartão QR são suspensos automaticamente.',
      },
      {
        title: 'Dossiê APD e Consentimentos (Lei n.º 22/11)',
        desc: 'Geração da documentação de notificação à Agência de Proteção de Dados e envio digital dos termos de consentimento aos encarregados de educação.',
      },
      {
        title: 'Identidade Própria perante as Famílias',
        desc: 'Apresente site institucional oficial, e-mails da escola para alunos e docentes e cartão académico verificável na portaria.',
      },
    ],
  },
  docentes: {
    title: 'Para Professores e Coordenação Pedagógica',
    subtitle:
      'Contas institucionais para lecionar, partilhar fichas com as turmas e aceder a ferramentas educativas reconhecidas pelo vínculo escolar.',
    highlight: 'Contas Faculty + Canva Educação gratuito no MED (K-12)',
    items: [
      {
        title: 'Canva para Educação Gratuito (MED)',
        desc: 'Acesso a apresentações, fichas didáticas e salas colaborativas para professores do ensino primário, secundário e técnico.',
      },
      {
        title: 'Google Classroom e Microsoft Teams',
        desc: 'Distribua trabalhos, corrija avaliações e organize ficheiros no Drive e OneDrive com palavra-passe única da instituição.',
      },
      {
        title: 'Credencial Docente Verificada',
        desc: 'Cartão digital que confirma o vínculo docente ativo para programas académicos como GitHub Teachers, Figma for Education e JetBrains.',
      },
      {
        title: 'Comunicação Formal Separada do WhatsApp Pessoal',
        desc: 'Use um endereço oficial da escola para comunicados pedagógicos e contacto com alunos e encarregados.',
      },
    ],
  },
  estudantes: {
    title: 'Para Estudantes e Encarregados de Educação',
    subtitle:
      'Cartão académico no telemóvel preparado para funcionar mesmo sem internet e abrir acesso a contas educativas reconhecidas.',
    highlight: 'Aplicação móvel leve para redes 3G/4G em Angola',
    items: [
      {
        title: 'E-mail Institucional Próprio (@escola.edu.ao)',
        desc: 'Endereço oficial da escola para usar Google Workspace, Microsoft 365 Web e plataformas de estudo.',
      },
      {
        title: 'Cartão de Estudante com Código QR',
        desc: 'Assinatura digital verificável na portaria ou em parceiros, mantendo a última versão guardada no telemóvel quando não houver rede.',
      },
      {
        title: 'Programas Académicos Internacionais',
        desc: 'Elegibilidade para GitHub Student Developer Pack, Figma for Education, JetBrains e verificações universitárias conforme o nível de ensino.',
      },
      {
        title: 'Proteção de Dados para Menores',
        desc: 'Consentimento registado pelo encarregado de educação e verificação pública que confirma apenas se a matrícula está ativa ou suspensa.',
      },
    ],
  },
};

export const PLANS = [
  {
    code: 'ESSENCIAL',
    name: 'EduLink Essencial',
    badge: 'Colégios até 400 alunos',
    price: 240000,
    period: '/ ano',
    setupNote: 'Arranque único: 150.000 Kz (50% a 100% isento nos colégios piloto)',
    featured: false,
    features: [
      'Até 500 e-mails institucionais (.edu.ao)',
      'Site oficial da escola pronto para verificação Google e Microsoft',
      'Acompanhamento de aprovação Google Workspace e Canva gratuito (MED)',
      'Cartão Digital do estudante no telemóvel com código QR',
      'Dossiê de notificação APD (Lei n.º 22/11) e consentimentos parentais',
      'Fatura eletrónica AGT com pagamento em MCX, KWiK ou IBAN',
    ],
  },
  {
    code: 'PRO',
    name: 'EduLink Pro',
    badge: 'Mais escolhido · Acima de 400 alunos',
    price: 480000,
    period: '/ ano',
    setupNote: 'Arranque único: 150.000 Kz · cerca de 533 Kz por aluno em 900 alunos',
    featured: true,
    features: [
      'Contas de e-mail para alunos, docentes e direção',
      'Google Workspace e Microsoft 365 A1 configurados em simultâneo',
      'Palavra-passe única (SSO) e Canva para Educação gratuito (MED)',
      'Importação de turmas via Excel/CSV e revogação ao anular matrícula',
      'Dossiê APD e página pública de Privacidade no site da escola',
      'Preparado para sincronização futura com sistema da secretaria',
    ],
  },
  {
    code: 'CAMPUS',
    name: 'EduLink Campus',
    badge: 'Universidades e Institutos Superiores (MESCTI)',
    price: 1200000,
    period: '/ ano',
    setupNote: 'Implementação acompanhada para instituições acreditadas pelo MESCTI',
    featured: false,
    features: [
      'Estrutura por faculdades, polos e departamentos',
      'Contas académicas Google Workspace e Microsoft 365 (Faculty e Estudantes)',
      'Preparação para GitHub Campus, SheerID e UNiDAYS (Canva em plano pago IES)',
      'Ligação ao sistema académico da IES e validação na portaria por QR',
      'Dossiê completo APD, termos de dados e faturação certificada AGT',
      'Cartão digital e site institucional com as cores da universidade',
    ],
  },
];

export const FAQ_ITEMS = [
  {
    q: 'O nosso colégio ainda não tem site nem domínio .edu.ao. Podemos aderir na mesma?',
    a: 'Sim. Esse é precisamente o caso mais comum. Na demonstração criamos um endereço provisório (escola.edulink.ao) e, após validar o Alvará MED/MESCTI, NIF e BI do diretor, submetemos o pedido do domínio .edu.ao e publicamos o site oficial.',
  },
  {
    q: 'E se a escola já tiver um site em .co.ao ou .com?',
    a: 'Existem duas opções sem perder o endereço atual: manter o site comercial e registar o .edu.ao dedicado às contas académicas, ou aprovar o Google Workspace e Microsoft 365 diretamente no domínio .co.ao ou .com já utilizado.',
  },
  {
    q: 'O Canva para Educação é gratuito para todas as instituições?',
    a: 'O Canva para Educação é gratuito para escolas acreditadas pelo MED (ensino primário, secundário e técnico-profissional, K-12). Para universidades e institutos superiores (MESCTI), o Canva disponibiliza o plano pago Canva para Universidades, mantendo-se gratuitos o Google Workspace Fundamentals, Microsoft 365 A1 e GitHub Education.',
  },
  {
    q: 'As contas e o domínio ficam em nome da EduLink ou da escola?',
    a: 'A titularidade legal do domínio .edu.ao, do ambiente Google/Microsoft e dos dados académicos pertence integralmente à instituição de ensino. A EduLink atua como administradora técnica autorizada mediante Mandato Técnico assinado pela direção.',
  },
  {
    q: 'Como é que a EduLink ajuda a cumprir a Lei n.º 22/11 (APD)?',
    a: 'A plataforma recolhe apenas os dados académicos estritamente necessários, publica a Política de Privacidade no domínio da escola, gera o dossiê de notificação à Agência de Proteção de Dados e disponibiliza consentimento parental digital para menores.',
  },
  {
    q: 'Os pagamentos são feitos em Dólares ou em Kwanzas?',
    a: 'Integralmente em Kwanzas (AOA), via Multicaixa Express, KWiK ou transferência IBAN, com emissão automática de fatura com IVA (14%) e exportação SAF-T (AO) conforme as normas da AGT.',
  },
];

export const PROBLEM_HIGHLIGHTS = [
  {
    tag: 'DNS.AO e Site Oficial',
    title: 'Domínio próprio sem agência web',
    desc: 'Tratamos do registo .edu.ao na DNS.AO e publicamos o site institucional da escola com certificado SSL incluído.',
  },
  {
    tag: 'Google · Microsoft · Canva',
    title: 'Contas aprovadas em nome da escola',
    desc: 'Preparamos e acompanhamos a aprovação oficial com o Alvará MED ou MESCTI mantendo a titularidade na instituição.',
  },
  {
    tag: 'APD · Lei n.º 22/11',
    title: 'Dossiê e autorizações parentais',
    desc: 'Notificação à APD pronta a entregar, política pública de privacidade e consentimentos digitais para estudantes menores.',
  },
  {
    tag: 'Kwanzas · Fatura AGT',
    title: 'Pagamento integral em Kwanzas',
    desc: 'Sem cartões em dólares: liquide por Multicaixa Express, KWiK ou IBAN com fatura eletrónica e ficheiro SAF-T (AO).',
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: 'Dia 1',
    title: 'Documentação e Site Provisório',
    desc: 'A secretaria envia Alvará MED/MESCTI, NIF, BI do diretor e Mandato Técnico. O site de demonstração fica acessível de imediato.',
  },
  {
    step: 'Dias 2–4',
    title: 'Registo do Domínio .edu.ao',
    desc: 'Submetemos o pedido na DNS.AO e configuramos o alojamento seguro com certificado SSL e registos de proteção de correio.',
  },
  {
    step: 'Dias 5–14',
    title: 'Google, Microsoft, Canva e APD',
    desc: 'Acompanhamos a verificação académica junto dos provedores e geramos o dossiê legal de proteção de dados da escola.',
  },
  {
    step: 'Entrega',
    title: 'Importação CSV e Cartão QR',
    desc: 'Carregamento das turmas por Excel/CSV, ativação das contas de e-mail e entrega do Cartão Digital aos alunos e professores.',
  },
];
