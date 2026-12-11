-- ==============================================================================
-- HOT-M: +10 E-BOOKS COMERCIAIS DE ALTA DEMANDA (DIGITAL_DOWNLOAD)
-- Insere 10 e-books reais, publicados, com ofertas e preços em AOA & USD
-- sob a conta principal do produtor (moisesdematos@gmail.com).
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

    INSERT INTO public.user_roles (user_id, role_id)
    VALUES (v_creator_id, 'CREATOR')
    ON CONFLICT (user_id, role_id) DO NOTHING;

    -- E-BOOK 1: Agronegócio Lucrativo em Angola (16.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000001', v_creator_id,
        'E-book: Guia Prático de Agricultura Comercial & Agronegócio em Angola',
        'ebook-agricultura-agronegocio-angola',
        'Manual passo a passo sobre culturas de retorno rápido, gestão de fazendas, escoamento para mercados de Luanda e acesso a crédito agrícola.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000001', 'E-book PDF + Planilha de Custos', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1600000, TRUE), (v_offer_id, 'USD', 1900, TRUE);
    END IF;

    -- E-BOOK 2: Como Abrir e Gerir uma Farmácia ou Clínica Privada (24.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000002', v_creator_id,
        'E-book: Como Abrir e Gerir uma Farmácia ou Clínica Privada em Angola',
        'ebook-gestao-farmacia-clinica-angola',
        'Guia completo de licenciamento, controlo de stock de medicamentos, gestão de atendimento e rentabilidade para empreendedores da área da saúde.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000002', 'E-book Completo PDF', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2400000, TRUE), (v_offer_id, 'USD', 2700, TRUE);
    END IF;

    -- E-BOOK 3: Receitas Saudáveis & Marmitas Fit para Empreender em Casa (11.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000003', v_creator_id,
        'E-book: 60 Receitas Saudáveis & Marmitas Fit para Empreender em Casa',
        'ebook-marmitas-fit-empreender-casa',
        'Cardápios equilibrados com ingredientes locais acessíveis, tabela de precificação em Kwanzas e guia para vender marmitas por encomenda no WhatsApp.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000003' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000003', 'E-book + Tabela de Preços', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1150000, TRUE), (v_offer_id, 'USD', 1400, TRUE);
    END IF;

    -- E-BOOK 4: Manual de Liderança, Gestão de Equipas & RH Moderno (18.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000004', v_creator_id,
        'E-book: Manual de Liderança, Gestão de Equipas & RH Moderno',
        'ebook-lideranca-gestao-equipas-rh',
        'Ferramentas práticas de recrutamento, avaliação de desempenho, metas KPI e cultura organizacional para diretores e gestores de PMEs.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000004' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000004', 'E-book Executivo PDF', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1800000, TRUE), (v_offer_id, 'USD', 2100, TRUE);
    END IF;

    -- E-BOOK 5: 100 Prompts de IA para Vendas, Marketing e Escritório (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000005', v_creator_id,
        'E-book: 100 Prompts de Inteligência Artificial para Vendas & Produtividade',
        'ebook-100-prompts-ia-vendas',
        'Biblioteca pronta a copiar e colar de 100 prompts profissionais para criar anúncios, e-mails, propostas comerciais, relatórios e aulas em segundos.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000005' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000005', 'E-book + Biblioteca de Prompts', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- E-BOOK 6: Guia de Construção Civil Económica & Gestão de Obras (21.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000006', v_creator_id,
        'E-book: Guia de Construção Civil Económica & Gestão de Obras em Angola',
        'ebook-construcao-civil-gestao-obras',
        'Aprenda a orçamentar materiais, evitar desperdícios, fiscalizar empreiteiros e concluir a sua casa ou obra comercial dentro do prazo e orçamento.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1503387762-592deb58ef4e?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000006' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000006', 'E-book + Planilha de Obra', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 2100000, TRUE), (v_offer_id, 'USD', 2400, TRUE);
    END IF;

    -- E-BOOK 7: Oratória Executiva & Apresentações Persuasivas em Público (14.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000007', v_creator_id,
        'E-book: Oratória Executiva & Apresentações Persuasivas em Público',
        'ebook-oratoria-executiva-persuasao',
        'Elimine o medo de falar em público, estruture discursos memoráveis e domine técnicas de comunicação para reuniões, palestras e vídeos.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000007' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000007', 'E-book Completo PDF', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1400000, TRUE), (v_offer_id, 'USD', 1600, TRUE);
    END IF;

    -- E-BOOK 8: Como Conseguir Bolsas de Estudo Internacionais (15.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000008', v_creator_id,
        'E-book: Como Conseguir Bolsas de Estudo Internacionais (Europa, EUA & Canadá)',
        'ebook-bolsas-estudo-internacionais',
        'Mapa completo de bolsas integrais (Chevening, Erasmus+, Fulbright e mais), modelos de carta de motivação vencedoras e preparação para entrevistas.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000008' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000008', 'E-book + Modelos de Cartas', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1550000, TRUE), (v_offer_id, 'USD', 1800, TRUE);
    END IF;

    -- E-BOOK 9: Segurança Digital & Anti-Fraude no Multicaixa (10.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000009', v_creator_id,
        'E-book: Segurança Digital, Proteção Bancária & Anti-Fraude no Multicaixa',
        'ebook-seguranca-digital-antifraude',
        'Proteja a sua conta bancária, WhatsApp, redes sociais e empresa contra golpes de engenharia social, phishing e clonagem de cartões.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000009' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000009', 'E-book + Checklist de Segurança', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1050000, TRUE), (v_offer_id, 'USD', 1200, TRUE);
    END IF;

    -- E-BOOK 10: Guia Prático de Imobiliário em Angola (19.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000010', v_creator_id,
        'E-book: Guia Prático de Imobiliário — Comprar, Arrendar e Lucrar com Imóveis',
        'ebook-guia-pratico-imobiliario-angola',
        'Como avaliar terrenos e apartamentos, verificar documentação legal (Direito de Superfície / Registo Predial) e gerar renda mensal com arrendamento.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000010' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000010', 'E-book + Checklists Jurídicos', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1950000, TRUE), (v_offer_id, 'USD', 2200, TRUE);
    END IF;
END $$;
