-- ==============================================================================
-- HOT-M: PROMOVER OS 5 INFOPRODUTOS OFICIAIS DA VITRINE PARA PRODUTOS REAIS
-- Cria produtos, ofertas, preços em AOA e estrutura inicial de cursos/aulas
-- sob a conta principal do produtor (moisesdematos@gmail.com).
-- ==============================================================================

DO $$
DECLARE
    v_creator_id UUID;
    v_offer_id UUID;
    v_course_id UUID;
    v_module_id UUID;
BEGIN
    -- 1. Localiza a conta principal do produtor (ou primeira conta existente)
    SELECT id INTO v_creator_id
    FROM public.user_profiles
    WHERE email = 'moisesdematos@gmail.com'
    LIMIT 1;

    IF v_creator_id IS NULL THEN
        SELECT id INTO v_creator_id
        FROM public.user_profiles
        ORDER BY created_at ASC
        LIMIT 1;
    END IF;

    IF v_creator_id IS NULL THEN
        RAISE EXCEPTION 'Nenhum utilizador encontrado em public.user_profiles. Faça login primeiro no HOT-M.';
    END IF;

    -- Garante role de CREATOR
    INSERT INTO public.user_roles (user_id, role_id)
    VALUES (v_creator_id, 'CREATOR')
    ON CONFLICT (user_id, role_id) DO NOTHING;

    -- ==========================================================================
    -- PRODUTO 1: Mestrado em Tráfego Pago & Vendas no Multicaixa Express (35.000 Kz)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'a0000001-0000-0000-0000-000000000001',
        v_creator_id,
        'Mestrado em Tráfego Pago & Vendas no Multicaixa Express',
        'mestrado-trafego-pago-multicaixa',
        'Aprenda a estruturar campanhas no Facebook, Instagram e TikTok Ads com conversão direta para pagamentos Multicaixa Express e referência ProxyPay em Angola.',
        'COURSE',
        'PUBLISHED',
        'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80'
    )
    ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'a0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active)
        VALUES ('a0000001-0000-0000-0000-000000000001', 'Acesso Vitalício', TRUE, TRUE)
        RETURNING id INTO v_offer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.prices WHERE offer_id = v_offer_id AND currency = 'AOA') THEN
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 3500000, TRUE);
    END IF;

    SELECT id INTO v_course_id FROM public.courses WHERE product_id = 'a0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_course_id IS NULL THEN
        INSERT INTO public.courses (product_id, title, description)
        VALUES ('a0000001-0000-0000-0000-000000000001', 'Mestrado em Tráfego Pago & Vendas no Multicaixa Express', 'Formação oficial completa.')
        RETURNING id INTO v_course_id;
        INSERT INTO public.modules (course_id, title, order_index)
        VALUES (v_course_id, 'Módulo 1: Fundamentos de Tráfego Pago em Angola', 0)
        RETURNING id INTO v_module_id;
        INSERT INTO public.lessons (module_id, title, content_type, body_text, order_index)
        VALUES (v_module_id, 'Aula 1.1 — Boas-vindas e Estrutura de Campanhas', 'TEXT', 'Bem-vindo ao Mestrado em Tráfego Pago! Edite esta aula ou use o Estúdio IA para gerar todos os módulos e vídeos com avatar.', 0);
    END IF;

    -- ==========================================================================
    -- PRODUTO 2: Guia Definitivo de Importação da China para Angola (18.500 Kz)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'a0000001-0000-0000-0000-000000000002',
        v_creator_id,
        'Guia Definitivo de Importação da China para Angola',
        'guia-importacao-china-angola',
        'Manual prático e direto para importar mercadorias do Alibaba, Taobao e 1688 para Luanda com frete marítimo e aéreo seguro sem taxas abusivas.',
        'DIGITAL_DOWNLOAD',
        'PUBLISHED',
        'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=800&auto=format&fit=crop&q=80'
    )
    ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'a0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active)
        VALUES ('a0000001-0000-0000-0000-000000000002', 'E-book + Planilha de Custos', TRUE, TRUE)
        RETURNING id INTO v_offer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.prices WHERE offer_id = v_offer_id AND currency = 'AOA') THEN
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1850000, TRUE);
    END IF;

    -- ==========================================================================
    -- PRODUTO 3: Finanças Pessoais & Investimentos em Títulos do Tesouro BODIVA (25.000 Kz)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'a0000001-0000-0000-0000-000000000003',
        v_creator_id,
        'Finanças Pessoais & Investimentos em Títulos do Tesouro (BODIVA)',
        'financas-investimentos-bodiva',
        'Descubra como proteger suas economias da inflação e gerar renda passiva com Obrigações e Bilhetes do Tesouro na Bolsa de Dívida e Valores de Angola.',
        'COURSE',
        'PUBLISHED',
        'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=800&auto=format&fit=crop&q=80'
    )
    ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'a0000001-0000-0000-0000-000000000003' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active)
        VALUES ('a0000001-0000-0000-0000-000000000003', 'Acesso Completo BODIVA', TRUE, TRUE)
        RETURNING id INTO v_offer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.prices WHERE offer_id = v_offer_id AND currency = 'AOA') THEN
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2500000, TRUE);
    END IF;

    SELECT id INTO v_course_id FROM public.courses WHERE product_id = 'a0000001-0000-0000-0000-000000000003' LIMIT 1;
    IF v_course_id IS NULL THEN
        INSERT INTO public.courses (product_id, title, description)
        VALUES ('a0000001-0000-0000-0000-000000000003', 'Finanças Pessoais & Investimentos BODIVA', 'Guia oficial de renda fixa em Angola.')
        RETURNING id INTO v_course_id;
        INSERT INTO public.modules (course_id, title, order_index)
        VALUES (v_course_id, 'Módulo 1: Como Funciona a BODIVA e Títulos do Tesouro', 0)
        RETURNING id INTO v_module_id;
        INSERT INTO public.lessons (module_id, title, content_type, body_text, order_index)
        VALUES (v_module_id, 'Aula 1.1 — Bilhetes vs. Obrigações do Tesouro', 'TEXT', 'Nesta aula inaugural apresentamos o passo a passo para abrir conta de custódia e investir com segurança.', 0);
    END IF;

    -- ==========================================================================
    -- PRODUTO 4: Automação de Negócios e Atendimento com IA (42.000 Kz)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'a0000001-0000-0000-0000-000000000004',
        v_creator_id,
        'Automação de Negócios e Atendimento com Inteligência Artificial (WhatsApp + IA)',
        'automacao-negocios-ia-whatsapp',
        'Crie assistentes virtuais de vendas 24/7 no WhatsApp para responder clientes angolanos, enviar tabelas de preços e fechar pedidos automaticamente.',
        'COURSE',
        'PUBLISHED',
        'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800&auto=format&fit=crop&q=80'
    )
    ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'a0000001-0000-0000-0000-000000000004' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active)
        VALUES ('a0000001-0000-0000-0000-000000000004', 'Formação Completa + Templates', TRUE, TRUE)
        RETURNING id INTO v_offer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.prices WHERE offer_id = v_offer_id AND currency = 'AOA') THEN
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 4200000, TRUE);
    END IF;

    SELECT id INTO v_course_id FROM public.courses WHERE product_id = 'a0000001-0000-0000-0000-000000000004' LIMIT 1;
    IF v_course_id IS NULL THEN
        INSERT INTO public.courses (product_id, title, description)
        VALUES ('a0000001-0000-0000-0000-000000000004', 'Automação de Negócios com IA no WhatsApp', 'Automatize atendimento e vendas 24h.')
        RETURNING id INTO v_course_id;
        INSERT INTO public.modules (course_id, title, order_index)
        VALUES (v_course_id, 'Módulo 1: Arquitetura de Agentes de Vendas 24h', 0)
        RETURNING id INTO v_module_id;
        INSERT INTO public.lessons (module_id, title, content_type, body_text, order_index)
        VALUES (v_module_id, 'Aula 1.1 — Configurando seu Primeiro Bot WhatsApp + IA', 'TEXT', 'Descubra como estruturar fluxos de atendimento inteligente conectados ao checkout Multicaixa.', 0);
    END IF;

    -- ==========================================================================
    -- PRODUTO 5: Inglês para Negócios e Entrevistas Internacionais (28.000 Kz)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'a0000001-0000-0000-0000-000000000005',
        v_creator_id,
        'Inglês para Negócios e Entrevistas Internacionais',
        'ingles-para-negocios-entrevistas',
        'Desenvolva fluência corporativa, escreva emails formais de alta persuasão e passe em entrevistas de trabalho para trabalhar remotamente recebendo em moeda forte.',
        'COURSE',
        'PUBLISHED',
        'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80'
    )
    ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'a0000001-0000-0000-0000-000000000005' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active)
        VALUES ('a0000001-0000-0000-0000-000000000005', 'Curso Completo + Certificado', TRUE, TRUE)
        RETURNING id INTO v_offer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.prices WHERE offer_id = v_offer_id AND currency = 'AOA') THEN
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2800000, TRUE);
    END IF;

    SELECT id INTO v_course_id FROM public.courses WHERE product_id = 'a0000001-0000-0000-0000-000000000005' LIMIT 1;
    IF v_course_id IS NULL THEN
        INSERT INTO public.courses (product_id, title, description)
        VALUES ('a0000001-0000-0000-0000-000000000005', 'Inglês para Negócios e Entrevistas Internacionais', 'Fluência corporativa prática.')
        RETURNING id INTO v_course_id;
        INSERT INTO public.modules (course_id, title, order_index)
        VALUES (v_course_id, 'Módulo 1: Apresentação Pessoal e Entrevistas em Inglês', 0)
        RETURNING id INTO v_module_id;
        INSERT INTO public.lessons (module_id, title, content_type, body_text, order_index)
        VALUES (v_module_id, 'Aula 1.1 — Como Responder "Tell me about yourself"', 'TEXT', 'Estruture sua apresentação executiva em inglês com confiança e clareza.', 0);
    END IF;
END $$;
