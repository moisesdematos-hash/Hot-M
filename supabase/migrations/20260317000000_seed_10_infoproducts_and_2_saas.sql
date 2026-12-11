-- ==============================================================================
-- HOT-M: CATÁLOGO EXPANDIDO — 10 INFOPRODUTOS DE ALTA DEMANDA + 2 SAAS COMERCIAIS
-- Insere produtos reais, ofertas/preços em AOA & USD, cursos iniciais e planos
-- de assinatura SaaS sob a conta principal (moisesdematos@gmail.com).
-- ==============================================================================

DO $$
DECLARE
    v_creator_id UUID;
    v_offer_id UUID;
    v_course_id UUID;
    v_module_id UUID;
BEGIN
    SELECT id INTO v_creator_id FROM public.user_profiles WHERE email = 'moisesdematos@gmail.com' LIMIT 1;
    IF v_creator_id IS NULL THEN
        SELECT id INTO v_creator_id FROM public.user_profiles ORDER BY created_at ASC LIMIT 1;
    END IF;
    IF v_creator_id IS NULL THEN
        RAISE EXCEPTION 'Nenhum utilizador encontrado em public.user_profiles.';
    END IF;

    INSERT INTO public.user_roles (user_id, role_id)
    VALUES (v_creator_id, 'CREATOR')
    ON CONFLICT (user_id, role_id) DO NOTHING;

    -- Helper block: 10 Infoprodutos + 2 SaaS
    -- 1. Inteligência Artificial para Negócios & Produtividade (45.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000001', v_creator_id,
        'Domínio Total de Inteligência Artificial para Negócios & Produtividade',
        'ia-para-negocios-produtividade',
        'Aprenda a automatizar atendimento, marketing, relatórios e criação de conteúdos com ChatGPT, Groq e ferramentas de IA para multiplicar lucros em Angola.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000001', 'Acesso Vitalício', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 4500000, TRUE), (v_offer_id, 'USD', 4900, TRUE);
    END IF;

    -- 2. Contabilidade, Imposto Industrial & IRT na Prática em Angola (55.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000002', v_creator_id,
        'Contabilidade, Imposto Industrial & IRT na Prática em Angola',
        'contabilidade-imposto-industrial-irt-angola',
        'Formação prática sobre PGC angolano, apuramento de IVA, IRT, Segurança Social e fecho de contas junto da AGT com planilhas prontas.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000002', 'Curso + Planilhas AGT', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 5500000, TRUE), (v_offer_id, 'USD', 5900, TRUE);
    END IF;

    -- 3. Excel & Power BI Executivo para Gestores e Bancários (38.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000003', v_creator_id,
        'Excel & Power BI Executivo para Gestores e Bancários',
        'excel-power-bi-executivo',
        'Construa dashboards financeiros automatizados, KPIs comerciais e relatórios de diretoria em Excel Avançado e Power BI do zero ao profissional.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000003' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000003', 'Formação Completa + Templates', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 3800000, TRUE), (v_offer_id, 'USD', 4200, TRUE);
    END IF;

    -- 4. Fábrica de Conteúdo Viral: Reels, TikTok & YouTube com IA (28.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000004', v_creator_id,
        'Fábrica de Conteúdo Viral: Reels, TikTok & YouTube com IA',
        'fabrica-conteudo-viral-ia',
        'Método completo para roteirizar, produzir vídeos animados e monetizar perfis no Instagram, TikTok e YouTube mesmo sem aparecer na câmera.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000004' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000004', 'Acesso Completo', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2800000, TRUE), (v_offer_id, 'USD', 3200, TRUE);
    END IF;

    -- 5. Inglês Técnico & Corporativo para Petróleo, Gás e Multinacionais (42.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000005', v_creator_id,
        'Inglês Técnico & Corporativo para Petróleo, Gás e Multinacionais',
        'ingles-corporativo-oil-gas',
        'Domine entrevistas internacionais, reuniões executivas, e-mails formais e vocabulário técnico para conquistar vagas em petrolíferas e multinacionais.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000005' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000005', 'Programa Intensivo', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 4200000, TRUE), (v_offer_id, 'USD', 4500, TRUE);
    END IF;

    -- 6. Gestão de Vendas no WhatsApp Business & Fechamento de Alto Ticket (15.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000006', v_creator_id,
        'Gestão de Vendas no WhatsApp Business & Scripts de Fechamento',
        'vendas-whatsapp-business-scripts',
        'E-book prático com 50 scripts testados de abordagem, quebra de objeções e fechamento direto via Multicaixa Express pelo WhatsApp.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1611746872915-64382b5c76da?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000006' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000006', 'E-book + 50 Scripts', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1500000, TRUE), (v_offer_id, 'USD', 1900, TRUE);
    END IF;

    -- 7. Manual Jurídico de Contratos Comerciais & Abertura de Empresas (GUE) (22.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000007', v_creator_id,
        'Manual de Contratos Comerciais & Abertura de Empresas (GUE Angola)',
        'manual-contratos-comerciais-gue',
        'Pacote jurídico prático com minutas editáveis de contratos de prestação de serviços, sociedade por quotas, NDA e guia passo a passo no GUE.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000007' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000007', 'Guia + Minutas Editáveis', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2200000, TRUE), (v_offer_id, 'USD', 2500, TRUE);
    END IF;

    -- 8. Design Profissional com Canva & Branding para Empreendedores (20.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000008', v_creator_id,
        'Design Profissional com Canva & Branding para Empreendedores',
        'design-canva-branding-pro',
        'Crie identidades visuais memoráveis, carrosséis de alta conversão, capas de e-books e anúncios profissionais em minutos usando apenas o Canva.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1626785774573-4b799315345d?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000008' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000008', 'Curso + 100 Templates', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2000000, TRUE), (v_offer_id, 'USD', 2200, TRUE);
    END IF;

    -- 9. E-commerce & Dropshipping Local com Entregas em Luanda e Províncias (32.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000009', v_creator_id,
        'E-commerce & Dropshipping Local com Entregas em Luanda e Províncias',
        'ecommerce-dropshipping-angola',
        'Monte a sua loja online sem stock próprio, conecte fornecedores locais e internacionais e organize logística de entregas rápidas em Angola.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000009' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000009', 'Acesso Completo', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 3200000, TRUE), (v_offer_id, 'USD', 3500, TRUE);
    END IF;

    -- 10. Finanças para Casais & Liberdade Financeira em 12 Meses (14.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'b0000001-0000-0000-0000-000000000010', v_creator_id,
        'Finanças para Casais & Liberdade Financeira em 12 Meses',
        'financas-casais-liberdade-financeira',
        'E-book + Planilha familiar automatizada em Kwanzas para eliminar dívidas, criar fundo de emergência e investir com harmonia.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'b0000001-0000-0000-0000-000000000010' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('b0000001-0000-0000-0000-000000000010', 'E-book + Planilha Familiar', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1450000, TRUE), (v_offer_id, 'USD', 1700, TRUE);
    END IF;

    -- ==========================================================================
    -- SAAS 1: KwanzaFlow ERP & Faturação Inteligente SaaS (19.500 Kz/mês)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'c0000001-0000-0000-0000-000000000001', v_creator_id,
        '[SaaS] KwanzaFlow — Gestão Financeira, Stock & Faturação para PMEs',
        'saas-kwanzaflow-erp-pme',
        'Software na nuvem (SaaS) por assinatura mensal: controle fluxo de caixa em Kz/USD, gestão de clientes, orçamentos, alertas de stock e relatórios prontos para contabilistas.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'c0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('c0000001-0000-0000-0000-000000000001', 'Licença SaaS Mensal (Pro)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1950000, TRUE), (v_offer_id, 'USD', 2400, TRUE);
    END IF;
    INSERT INTO public.subscription_plans (product_id, name, description, interval, price_minor, currency, is_active)
    SELECT 'c0000001-0000-0000-0000-000000000001', 'Plano Mensal Pro', 'Acesso ilimitado ao KwanzaFlow SaaS + suporte prioritário', 'MONTHLY', 1950000, 'AOA', TRUE
    WHERE NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE product_id = 'c0000001-0000-0000-0000-000000000001');

    -- ==========================================================================
    -- SAAS 2: ZapVenda AI — CRM & Robô de Vendas no WhatsApp SaaS (24.900 Kz/mês)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'c0000001-0000-0000-0000-000000000002', v_creator_id,
        '[SaaS] ZapVenda AI — CRM & Assistente de Vendas 24h no WhatsApp',
        'saas-zapvenda-ai-crm-whatsapp',
        'Plataforma SaaS com Inteligência Artificial que qualifica leads no WhatsApp, envia links de pagamento Multicaixa Express, recupera carrinhos abandonados e organiza o seu funil CRM.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'c0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('c0000001-0000-0000-0000-000000000002', 'Licença SaaS Mensal (Growth)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2490000, TRUE), (v_offer_id, 'USD', 2900, TRUE);
    END IF;
    INSERT INTO public.subscription_plans (product_id, name, description, interval, price_minor, currency, is_active)
    SELECT 'c0000001-0000-0000-0000-000000000002', 'Plano Growth Mensal', 'CRM WhatsApp + IA 24h + Recuperação de Vendas Multicaixa', 'MONTHLY', 2490000, 'AOA', TRUE
    WHERE NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE product_id = 'c0000001-0000-0000-0000-000000000002');

    -- Garante estrutura inicial de curso para os novos cursos criados
    FOR v_course_id IN
        SELECT p.id FROM public.products p
        WHERE p.product_type = 'COURSE'
          AND p.id IN (
            'b0000001-0000-0000-0000-000000000001',
            'b0000001-0000-0000-0000-000000000002',
            'b0000001-0000-0000-0000-000000000003',
            'b0000001-0000-0000-0000-000000000004',
            'b0000001-0000-0000-0000-000000000005',
            'b0000001-0000-0000-0000-000000000008',
            'b0000001-0000-0000-0000-000000000009'
          )
          AND NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.product_id = p.id)
    LOOP
        INSERT INTO public.courses (product_id, title, description)
        SELECT id, title, description FROM public.products WHERE id = v_course_id
        RETURNING id INTO v_module_id;

        INSERT INTO public.modules (course_id, title, order_index)
        VALUES (v_module_id, 'Módulo 1: Fundamentos e Plano de Execução', 0)
        RETURNING id INTO v_module_id;

        INSERT INTO public.lessons (module_id, title, content_type, body_text, order_index)
        VALUES (v_module_id, 'Aula 1.1 — Boas-Vindas e Mapa Completo do Curso', 'TEXT', 'Bem-vindo! Use o Estúdio IA do HOT-M para expandir todos os módulos, criar vídeos Whiteboard e gerar o E-book oficial deste curso.', 0);
    END LOOP;
END $$;
