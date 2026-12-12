-- ==============================================================================
-- HOT-M: MARKETPLACE DE TEMPLATES & AGENTES DE IA / SKILLS (8 PRODUTOS OFICIAIS)
-- 4 Templates Comerciais + 4 Agentes de IA & Skills prontos para faturar!
-- ==============================================================================

DO $$
DECLARE
    v_creator_id UUID;
    v_offer_id UUID;
BEGIN
    SELECT id INTO v_creator_id FROM public.user_profiles WHERE email = 'moisesdematos@gmail.com' LIMIT 1;
    IF v_creator_id IS NULL THEN
        SELECT id INTO v_creator_id FROM public.user_profiles ORDER BY created_at ASC LIMIT 1;
    END IF;
    IF v_creator_id IS NULL THEN
        RAISE EXCEPTION 'Nenhum utilizador encontrado em public.user_profiles.';
    END IF;

    -- ==========================================================================
    -- 4 TEMPLATES COMERCIAIS DE ALTA PROCURA
    -- ==========================================================================

    -- Template 1: Sistema Notion PME Angola
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000001', v_creator_id,
        '[TEMPLATE] Sistema Notion PME Angola — Finanças, Estoque & Vendas em Kz',
        'template-notion-pme-angola-financas-vendas',
        'Template completo e editável no Notion para controlar fluxo de caixa em Kwanzas, clientes, fornecedores, metas comerciais e estoque num único painel profissional.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000001', 'Licença Vitalícia Template Notion', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1290000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- Template 2: Pack 60 Templates Canva Editáveis
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000002', v_creator_id,
        '[TEMPLATE] Pack 60 Templates Canva Editáveis para Anúncios & Instagram',
        'template-pack-60-canva-anuncios-instagram',
        '60 artes profissionais 100% editáveis no Canva (Feed, Stories, Carrosséis e Criativos de Meta Ads) pensadas para negócios, lojas e infoprodutores venderem todos os dias.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000002', 'Pack Completo 60 Templates Canva', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 990000, TRUE), (v_offer_id, 'USD', 1200, TRUE);
    END IF;

    -- Template 3: Kit Planilhas Fluxo de Caixa & Lucro Real
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000003', v_creator_id,
        '[TEMPLATE] Kit Planilhas Profissionais: Fluxo de Caixa, Precificação & Lucro Real',
        'template-kit-planilhas-fluxo-caixa-precificacao',
        'Conjunto de planilhas automatizadas em Excel e Google Sheets com dashboards visuais para calcular margem de lucro, ponto de equilíbrio, impostos e precificação em Kz.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000003' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000003', 'Kit Planilhas Excel + Sheets', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1150000, TRUE), (v_offer_id, 'USD', 1400, TRUE);
    END IF;

    -- Template 4: Pack 10 Templates de Páginas de Vendas & Funil Multicaixa
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000004', v_creator_id,
        '[TEMPLATE] Pack 10 Templates de Páginas de Vendas & Funil Multicaixa',
        'template-pack-10-paginas-vendas-funil',
        'Estruturas de páginas de alta conversão prontas para copiar e colar (cursos, e-books, mentorias, combos e SaaS), com blocos de prova social, garantia e FAQ.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000004' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000004', 'Pack 10 Páginas de Vendas', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1450000, TRUE), (v_offer_id, 'USD', 1700, TRUE);
    END IF;

    -- ==========================================================================
    -- 4 AGENTES DE IA & SKILLS PRONTOS PARA VENDER
    -- ==========================================================================

    -- Agente 1: Agente Closer WhatsApp 24/7
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000002-0000-0000-0000-000000000001', v_creator_id,
        '[AGENTE IA] Agente Closer WhatsApp 24/7 para Lojas & Infoprodutores',
        'agente-ia-closer-whatsapp-24-7-vendas',
        'Blueprint completo + System Prompt + Skills de qualificação, quebra de objeções e envio de link Multicaixa Express para atender e fechar vendas automaticamente no WhatsApp.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000002-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000002-0000-0000-0000-000000000001', 'Licença Completa Agente Closer', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2490000, TRUE), (v_offer_id, 'USD', 2900, TRUE);
    END IF;

    -- Agente 2: Agente Secretária IA para Clínicas & Consultórios
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000002-0000-0000-0000-000000000002', v_creator_id,
        '[AGENTE IA] Agente Secretária 24/7 para Clínicas, Salões & Consultórios',
        'agente-ia-secretaria-clinicas-consultorios',
        'Agente de IA pronto para responder pacientes/clientes, informar preços de consultas/serviços, confirmar agendamentos e reduzir faltas com lembretes automáticos.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000002-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000002-0000-0000-0000-000000000002', 'Agente Secretária + Guia Setup', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2900000, TRUE), (v_offer_id, 'USD', 3400, TRUE);
    END IF;

    -- Agente 3: Agente Corretor Imobiliário IA
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000002-0000-0000-0000-000000000003', v_creator_id,
        '[AGENTE IA] Agente Corretor Imobiliário AI (Captação & Qualificação de Leads)',
        'agente-ia-corretor-imobiliario-leads',
        'Qualifica interessados em compra e arrendamento (orçamento, zona em Luanda/províncias, urgência), envia fichas de imóveis e agenda visitas apenas com leads quentes.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000002-0000-0000-0000-000000000003' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000002-0000-0000-0000-000000000003', 'Agente Imobiliário Completo', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 3200000, TRUE), (v_offer_id, 'USD', 3800, TRUE);
    END IF;

    -- Agente 4: Pack 20 Skills & Automações Executivas
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000002-0000-0000-0000-000000000004', v_creator_id,
        '[AGENTE IA] Pack 20 Skills & Automações Executivas (n8n, ChatGPT & HOT-M)',
        'agente-ia-pack-20-skills-automacoes-executivas',
        'Biblioteca profissional com 20 Skills reutilizáveis (atendimento, copywriting, cobrança amigável, análise financeira, RH e prospecção B2B) prontas para importar na sua operação.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000002-0000-0000-0000-000000000004' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000002-0000-0000-0000-000000000004', 'Biblioteca 20 Skills Executivas', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1990000, TRUE), (v_offer_id, 'USD', 2300, TRUE);
    END IF;
END $$;
