import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-orange-500 selection:text-white">
      {/* 1. Header / Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black text-xl shadow-md shadow-orange-500/25 group-hover:scale-105 transition">
                H
              </div>
              <span className="font-extrabold text-2xl tracking-tight bg-gradient-to-r from-orange-600 via-amber-600 to-slate-900 dark:to-white bg-clip-text text-transparent">
                HOT-M
              </span>
            </Link>
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 dark:bg-orange-950/80 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
              Angola &amp; CPLP • IA Nativa
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-600 dark:text-slate-400">
            <Link
              href="/marketplace"
              className="text-orange-600 dark:text-orange-400 font-bold flex items-center gap-1 hover:opacity-80 transition"
            >
              <span>🔥</span> Hotplace
            </Link>
            <a href="#como-funciona" className="hover:text-orange-600 dark:hover:text-orange-400 transition">
              Como Funciona
            </a>
            <a href="#brand-dna" className="hover:text-orange-600 dark:hover:text-orange-400 transition">
              Estúdio IA &amp; Brand DNA
            </a>
            <a href="#ecossistema" className="hover:text-orange-600 dark:hover:text-orange-400 transition">
              Recursos
            </a>
            <a href="#planos" className="hover:text-orange-600 dark:hover:text-orange-400 transition">
              Planos
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/auth/login"
              className="text-sm font-semibold px-3.5 py-2 text-slate-700 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 transition"
            >
              Entrar
            </Link>
            <Link
              href="/auth/signup"
              className="text-sm font-bold px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white shadow-md shadow-orange-600/25 transition transform active:scale-95"
            >
              Criar Conta Grátis
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden pt-14 pb-20 lg:pt-24 lg:pb-28">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_80%_75%_at_50%_-20%,rgba(249,115,22,0.18),rgba(255,255,255,0))] dark:bg-[radial-gradient(ellipse_80%_75%_at_50%_-20%,rgba(249,115,22,0.14),rgba(0,0,0,0))]" />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-7">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 text-xs font-bold uppercase tracking-wider shadow-xs">
            <span>🇦🇴</span>
            <span>IA Criativa + Brand DNA 360° + Pagamento Automático em Kwanzas</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-[64px] font-black tracking-tight leading-[1.08]">
            Crie, ilustre e venda produtos digitais com IA e liquidação{' '}
            <span className="bg-gradient-to-r from-orange-600 via-amber-500 to-rose-600 bg-clip-text text-transparent">
              Multicaixa Express
            </span>
          </h1>

          <p className="max-w-3xl mx-auto text-base sm:text-xl text-slate-600 dark:text-slate-400 leading-relaxed">
            Do zero à primeira venda em minutos. Na <strong>HOT-M</strong>, você gera e-books ilustrados, cursos estilo Netflix, vídeos Whiteboard e softwares SaaS licenciados — e recebe 24/7 via <strong>Multicaixa Express, Referência ProxyPay, PayPay África e PayPal</strong>.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <Link
              href="/auth/signup"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-black text-base shadow-xl shadow-orange-600/30 transition transform hover:-translate-y-0.5 active:translate-y-0"
            >
              🚀 Começar Grátis Agora (0 Kz) →
            </Link>
            <Link
              href="/marketplace"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl border-2 border-orange-500/35 bg-white dark:bg-slate-900 text-orange-700 dark:text-orange-300 font-bold text-base hover:bg-orange-50 dark:hover:bg-slate-800 transition"
            >
              🔥 Explorar o Hotplace
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-500 dark:text-slate-400 pt-1">
            <span>✅ 30 créditos IA grátis ao criar conta</span>
            <span>✅ 65 Templates oficiais a 0 Kz</span>
            <span>✅ Sem cartão para começar</span>
            <Link href="/library" className="text-orange-600 dark:text-orange-400 underline hover:opacity-80">
              Já comprou um curso? Ir para Minha Biblioteca ↗
            </Link>
          </div>

          {/* Proof Strip */}
          <div className="pt-10 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto border-t border-slate-200 dark:border-slate-800/80">
            <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-2xl font-black text-slate-900 dark:text-white">0 Kz</div>
              <div className="text-xs text-slate-500">Para criar conta + 30 cr. IA</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-2xl font-black text-orange-600 dark:text-orange-400">65+</div>
              <div className="text-xs text-slate-500">Templates prontos a vender</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">4 Gateways</div>
              <div className="text-xs text-slate-500">Express, ProxyPay, PayPay, PayPal</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">24/7</div>
              <div className="text-xs text-slate-500">Entrega &amp; Saque Express 24h</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. How It Works in 3 Steps */}
      <section id="como-funciona" className="py-16 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-black text-orange-600 uppercase tracking-widest">
              Simples do Início ao Saque
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Da ideia ao dinheiro na sua conta em 3 passos
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-orange-600 text-white font-black text-base">
                1
              </span>
              <h3 className="text-lg font-black">Crie com o Estúdio IA</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Escolha um dos <strong>65 Templates Oficiais</strong>, transforme um vídeo do YouTube em e-book completo, crie cursos em vídeo ou cadastre o seu software SaaS.
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-amber-600 text-white font-black text-base">
                2
              </span>
              <h3 className="text-lg font-black">Gere o Brand DNA 360°</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Em 1 clique, a IA cria <strong>Capa 3D Oficial, Banner da Página de Vendas, Capa do E-book e Criativos para Instagram &amp; WhatsApp</strong> com identidade cultural angolana, CPLP ou global.
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-600 text-white font-black text-base">
                3
              </span>
              <h3 className="text-lg font-black">Venda 24/7 &amp; Receba em Kz</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Publique no <strong>Hotplace</strong>, ative afiliados e receba automaticamente. O cliente recebe acesso na hora e você saca para qualquer banco em Angola (IBAN <code className="font-mono text-xs">AO06</code>).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Flagship Showcase: Estúdio IA + Brand DNA 360° */}
      <section id="brand-dna" className="py-20 bg-slate-950 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,rgba(249,115,22,0.22),transparent)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 relative z-10">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-black uppercase tracking-wider">
              👑 Exclusivo HOT-M • Superpoderes de IA
            </span>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
              Substitua Canva, designer e horas de escrita por 1 único clique
            </h2>
            <p className="text-slate-300 text-sm sm:text-base">
              Alimentado por infraestrutura multi-nuvem (Groq + Google Gemini + OpenRouter) para velocidade extrema e disponibilidade contínua.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-6 rounded-3xl bg-slate-900/90 border border-amber-500/40 space-y-3">
              <div className="text-2xl">👑</div>
              <h3 className="font-black text-base text-amber-300">Kit Brand DNA 360°</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                5 peças coordenadas com a mesma direção de arte em 1 clique: <strong>Capa 3D</strong>, <strong>Banner de Vendas</strong>, <strong>Capa E-book</strong>, <strong>Feed 1:1</strong> e <strong>WhatsApp/Stories 4:5</strong>.
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="text-2xl">📘</div>
              <h3 className="font-black text-base text-white">E-books Realistas em 1 Clique</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Escreva até <strong>12.000 palavras por capítulo</strong> (expansão 1x–5x), ative <strong>Auto-Ilustrar Livro Completo</strong> e exporte PDF/EPUB/DOCX pronto para vender.
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="text-2xl">🎬</div>
              <h3 className="font-black text-base text-white">Capas Estilo Netflix &amp; Whiteboard</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Gere miniaturas cinematográficas 16:9 para todas as aulas do curso + vídeos animados no <strong>Whiteboard Studio 2.0</strong> com <strong>258 ilustrações</strong> em 12 nichos.
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="text-2xl">📚</div>
              <h3 className="font-black text-base text-white">65 Templates Prontos (0 Kz)</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Catálogo oficial pronto para personalizar e faturar: <strong>20 IA</strong>, <strong>15 Software</strong>, <strong>15 E-books</strong> e <strong>15 Web Design</strong> — carregamento instantâneo sem gastar créditos.
              </p>
            </div>
          </div>

          <div className="text-center">
            <Link
              href="/auth/signup"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-base shadow-2xl shadow-orange-600/30 transition transform hover:-translate-y-0.5"
            >
              ✨ Experimentar o Estúdio IA Grátis →
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Complete Ecosystem Features */}
      <section id="ecossistema" className="py-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-xs font-black text-orange-600 uppercase tracking-widest">
              Infraestrutura Completa de Vendas
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Tudo num só lugar — sem pagar 5 ferramentas separadas
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div id="multicaixa" className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-orange-500/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-950 flex items-center justify-center text-2xl">
                💳
              </div>
              <h3 className="text-lg font-black">4 Gateways + Saque Express 24h</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Receba via <strong>Multicaixa Express, Referência ProxyPay, PayPay África e PayPal</strong> em AOA, USD, EUR e BRL. Saque Padrão (0%) ou Express em 24h direto para o seu IBAN <code className="font-mono text-xs">AO06</code>.
              </p>
            </div>

            <div id="lms" className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-orange-500/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-2xl">
                🎓
              </div>
              <h3 className="text-lg font-black">Área de Membros Estilo Netflix</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Episódios com capas cinematográficas, Tutor IA 24h por aula, caderno pessoal do aluno, proteção DRM e <strong>Certificado PDF com QR Code verificável</strong>.
              </p>
            </div>

            <div id="saas" className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-orange-500/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-cyan-100 dark:bg-cyan-950 flex items-center justify-center text-2xl">
                🔑
              </div>
              <h3 className="text-lg font-black">Licenças SaaS + HOT-M AI Cloud</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Venda softwares com chaves <code className="font-mono text-xs">HOTM-XXXX</code> emitidas automaticamente na venda, revogação em reembolsos e <strong>IA Híbrida pronta</strong> via API para os seus clientes.
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-orange-500/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-2xl">
                🤖
              </div>
              <h3 className="text-lg font-black">12 Agentes IA + 12 Automações</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Super Agente CEO, Copywriter, Radar de Nichos, Recuperador de Vendas e Tráfego Pago ligados aos dados reais da sua conta para multiplicar resultados.
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-orange-500/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-950 flex items-center justify-center text-2xl">
                ⚡
              </div>
              <h3 className="text-lg font-black">Funis, Order Bumps &amp; Upsell 1-Clique</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Aumente o ticket médio em até 40% com ofertas complementares no checkout, páginas de vendas automáticas, cupons, pixels e recuperação de carrinhos por WhatsApp.
              </p>
            </div>

            <div id="afiliados" className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-orange-500/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-2xl">
                🤝
              </div>
              <h3 className="text-lg font-black">Hotplace, Afiliados &amp; Co-produção</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Exponha os seus produtos no <strong>Hotplace</strong> (com Ofertas Relâmpago e Favoritos) e deixe afiliados e sócios venderem por si com divisão automática no Ledger bancário.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Comparison Section */}
      <section className="py-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center space-y-3">
          <h2 className="text-3xl font-black tracking-tight">
            Jeito Manual Antigo vs. Plataforma HOT-M
          </h2>
          <p className="text-sm text-slate-500">
            Veja porque os criadores e empreendedores digitais de Angola escolhem a HOT-M
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-7 rounded-3xl border border-red-200 dark:border-red-950 bg-red-50/50 dark:bg-red-950/20 space-y-4">
            <h3 className="text-lg font-black text-red-600 dark:text-red-400 flex items-center gap-2">
              <span>✕</span> Sem a HOT-M
            </h3>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">❌ Comprovativos falsos e horas perdidas no WhatsApp.</li>
              <li className="flex items-start gap-2">❌ Pagar 50.000+ Kz a designers por cada capa e anúncio.</li>
              <li className="flex items-start gap-2">❌ Links de Google Drive partilhados e pirataria sem controlo.</li>
              <li className="flex items-start gap-2">❌ Sem vendas de madrugada nem controlo de afiliados.</li>
              <li className="flex items-start gap-2">❌ Pagar 4 ou 5 ferramentas estrangeiras em dólares.</li>
            </ul>
          </div>

          <div className="p-7 rounded-3xl border border-emerald-200 dark:border-emerald-950 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-4">
            <h3 className="text-lg font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <span>✓</span> Com a HOT-M
            </h3>
            <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 font-medium">
              <li className="flex items-start gap-2">✅ Pagamento automático Multicaixa Express, PayPay e PayPal.</li>
              <li className="flex items-start gap-2">✅ Brand DNA 360°, capas 3D e criativos realistas em 1 clique.</li>
              <li className="flex items-start gap-2">✅ Área de Membros estilo Netflix protegida com DRM e certificados.</li>
              <li className="flex items-start gap-2">✅ Vendas 24/7 no piloto automático + afiliados no Ledger.</li>
              <li className="flex items-start gap-2">✅ Tudo integrado em Kwanzas — comece grátis hoje mesmo.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 7. Pricing Section */}
      <section id="planos" className="py-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-black text-orange-600 uppercase tracking-widest">
              Planos Transparentes em Kwanzas
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Comece grátis. Escale quando faturar.
            </h2>
            <p className="text-sm text-slate-500">
              Zero mensalidade obrigatória para vender. Assine um plano IA apenas se quiser produzir em escala.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {/* Starter */}
            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="text-xs font-black uppercase tracking-wider text-slate-500">Starter</div>
                <div className="text-4xl font-black">
                  0 Kz <span className="text-sm font-semibold text-slate-500">/ mês</span>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                  <li>✅ Produtos, cursos e vendas ilimitadas</li>
                  <li>✅ <strong>30 créditos IA / mês</strong> grátis</li>
                  <li>✅ 65 Templates Oficiais (0 créditos)</li>
                  <li>✅ Multicaixa Express, PayPay &amp; PayPal</li>
                  <li>✅ Hotplace, Afiliados e Área de Membros</li>
                </ul>
              </div>
              <Link
                href="/auth/signup"
                className="block text-center w-full py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm hover:border-orange-500 transition"
              >
                Criar Conta Grátis
              </Link>
            </div>

            {/* PRO */}
            <div className="p-7 rounded-3xl bg-gradient-to-b from-orange-600 to-amber-600 text-white shadow-2xl shadow-orange-600/25 flex flex-col justify-between space-y-6 relative">
              <span className="absolute -top-3 right-6 px-3 py-1 rounded-full bg-slate-950 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                ⭐ Mais Popular
              </span>
              <div className="space-y-4">
                <div className="text-xs font-black uppercase tracking-wider text-orange-100">HOT-M PRO</div>
                <div className="text-4xl font-black">
                  9.900 Kz <span className="text-sm font-semibold text-orange-100">/ mês</span>
                </div>
                <ul className="space-y-2.5 text-sm text-orange-50 font-medium">
                  <li>✅ Tudo do plano Starter</li>
                  <li>✅ <strong>300 créditos IA / mês</strong></li>
                  <li>✅ Brand DNA 360° &amp; Imagens Realistas IA</li>
                  <li>✅ Capas Estilo Netflix &amp; Auto-Ilustrar E-books</li>
                  <li>✅ Marketing 360° + 12 Agentes IA</li>
                </ul>
              </div>
              <Link
                href="/auth/signup"
                className="block text-center w-full py-3 rounded-xl bg-white text-orange-600 font-black text-sm hover:bg-orange-50 shadow-lg transition"
              >
                Começar Agora →
              </Link>
            </div>

            {/* Studio */}
            <div className="p-7 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Studio &amp; Agência
                </div>
                <div className="text-4xl font-black">
                  24.900 Kz <span className="text-sm font-semibold text-slate-500">/ mês</span>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                  <li>✅ Tudo do plano HOT-M PRO</li>
                  <li>✅ <strong>1.200 créditos IA / mês</strong></li>
                  <li>✅ Produção em escala para múltiplos produtos</li>
                  <li>✅ Licenças SaaS &amp; HOT-M AI Cloud Híbrido</li>
                  <li>✅ Recargas extras a partir de 2.500 Kz</li>
                </ul>
              </div>
              <Link
                href="/auth/signup"
                className="block text-center w-full py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm hover:opacity-90 transition"
              >
                Criar Conta Studio
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Final CTA Banner */}
      <section className="py-16 bg-gradient-to-r from-orange-600 via-amber-600 to-rose-600 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
            O seu próximo produto digital pode estar pronto nos próximos 5 minutos
          </h2>
          <p className="text-base sm:text-lg text-orange-50 max-w-2xl mx-auto">
            Crie a sua conta gratuita, ganhe 30 créditos de IA na hora e publique no maior ecossistema digital de Angola.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/auth/signup"
              className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-white text-orange-600 font-black text-base hover:bg-orange-50 shadow-2xl transition transform hover:scale-105"
            >
              🚀 Criar Conta Gratuita Agora →
            </Link>
            <Link
              href="/marketplace"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-black/20 hover:bg-black/30 border border-white/30 text-white font-bold text-base transition"
            >
              Ver Produtos no Hotplace
            </Link>
          </div>
        </div>
      </section>

      {/* 9. Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-12 text-sm text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-orange-600 flex items-center justify-center text-white font-bold text-sm">
              H
            </div>
            <span className="font-extrabold text-lg text-slate-900 dark:text-white">HOT-M</span>
            <span className="text-xs text-slate-400">© 2026. Todos os direitos reservados.</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <Link href="/marketplace" className="hover:text-orange-600 transition">
              Hotplace
            </Link>
            <Link href="/dashboard" className="hover:text-orange-600 transition">
              Painel de Criador
            </Link>
            <Link href="/library" className="hover:text-orange-600 transition">
              Área do Aluno
            </Link>
            <Link href="/dashboard/finance" className="hover:text-orange-600 transition">
              Carteira Financeira
            </Link>
            <Link href="/terms" className="hover:text-orange-600 transition">
              Termos de Uso
            </Link>
            <Link href="/privacy" className="hover:text-orange-600 transition">
              Privacidade
            </Link>
            <Link href="/refund-policy" className="hover:text-orange-600 transition">
              Garantia &amp; Reembolso
            </Link>
            <Link href="/dashboard/support" className="hover:text-orange-600 transition">
              Central de Atendimento
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
