-- ==============================================================================
-- HOT-M: COLEÇÃO GASTRONOMIA MUNDIAL — 10 E-BOOKS DE RECEITAS DE 10 PAÍSES
-- Angola, Portugal, Rússia, China, Brasil, Cabo Verde, USA, África do Sul,
-- Moçambique e Inglaterra (DIGITAL_DOWNLOAD, PUBLISHED, AOA & USD)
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

    -- 1. ANGOLA (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000001', v_creator_id,
        'E-book de Receitas: Sabores Autênticos de Angola (35 Pratos Tradicionais)',
        'ebook-receitas-angola',
        'Livro ilustrado com 35 receitas passo a passo da gastronomia angolana: Muamba de Galinha, Calulu de Peixe e Carne Seca, Funge perfeito, Mufete da Ilha, Kizaca, Moamba de Ginguba e Cocada Amarela.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000001', 'E-book Gastronomia Angolana', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- 2. PORTUGAL (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000002', v_creator_id,
        'E-book de Receitas: Cozinha Tradicional de Portugal (35 Clássicos Lusos)',
        'ebook-receitas-portugal',
        'Domine os clássicos da culinária portuguesa: Bacalhau à Brás, Bacalhau com Natas, Arroz de Marisco, Cozido à Portuguesa, Caldo Verde, Francesinha do Porto e Pastéis de Nata.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000002', 'E-book Gastronomia Portuguesa', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- 3. RÚSSIA (12.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000003', v_creator_id,
        'E-book de Receitas: Cozinha Imperial & Caseira da Rússia (30 Pratos)',
        'ebook-receitas-russia',
        'Descubra os sabores marcantes da culinária russa: Strogonoff Original de Carne, Sopa Borscht, Pelmeni recheados, Panquecas Blini, Salada Olivier e Bolo de Mel Medovik.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000003' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000003', 'E-book Gastronomia Russa', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1200000, TRUE), (v_offer_id, 'USD', 1400, TRUE);
    END IF;

    -- 4. CHINA (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000004', v_creator_id,
        'E-book de Receitas: Segredos da Culinária da China (35 Pratos no Wok)',
        'ebook-receitas-china',
        'Prepare em casa pratos chineses com sabor de restaurante: Frango Kung Pao, Arroz Frito Cantonês, Rolinhos Primavera, Dim Sum no vapor, Chow Mein e Carne com Brócolos.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000004' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000004', 'E-book Gastronomia Chinesa', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- 5. BRASIL (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000005', v_creator_id,
        'E-book de Receitas: O Melhor da Gastronomia do Brasil (35 Pratos)',
        'ebook-receitas-brasil',
        'Receitas irresistíveis de todas as regiões do Brasil: Feijoada Completa, Moqueca Baiana, Bobó de Camarão, Picanha na Brasa com Farofa, Coxinha Crocante, Pão de Queijo e Brigadeiro Gourmet.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000005' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000005', 'E-book Gastronomia Brasileira', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- 6. CABO VERDE (12.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000006', v_creator_id,
        'E-book de Receitas: Sabores das Ilhas de Cabo Verde (30 Pratos Crioulos)',
        'ebook-receitas-cabo-verde',
        'A riqueza da cozinha cabo-verdiana explicada em detalhe: Cachupa Rica e Cachupa Refogada, Búzio Guisado, Pastel com Diabo Dentro, Xerém de Festa, Caldo de Peixe e Pudim de Queijo.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000006' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000006', 'E-book Gastronomia Cabo-Verdiana', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1200000, TRUE), (v_offer_id, 'USD', 1400, TRUE);
    END IF;

    -- 7. ESTADOS UNIDOS / USA (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000007', v_creator_id,
        'E-book de Receitas: Clássicos da Culinária dos Estados Unidos (USA)',
        'ebook-receitas-estados-unidos-usa',
        'Os grandes sucessos da cozinha americana: Costelinha BBQ do Texas, Smash Burger Artesanal, Mac & Cheese Cremoso, Frango Frito Sulista, Panquecas Americanas e Cheesecake de Nova Iorque.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000007' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000007', 'E-book Gastronomia Americana', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- 8. ÁFRICA DO SUL (12.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000008', v_creator_id,
        'E-book de Receitas: Sabores da África do Sul — Braai & Tradição (30 Pratos)',
        'ebook-receitas-africa-do-sul',
        'Explore a vibrante gastronomia sul-africana: Bobotie tradicional do Cabo, Bunny Chow de Durban, Churrasco Braai com Boerewors, Chakalaka picante, Pap cremoso e Malva Pudding.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000008' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000008', 'E-book Gastronomia Sul-Africana', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1200000, TRUE), (v_offer_id, 'USD', 1400, TRUE);
    END IF;

    -- 9. MOÇAMBIQUE (12.500 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000009', v_creator_id,
        'E-book de Receitas: Sabores Tropicais de Moçambique (35 Pratos)',
        'ebook-receitas-mocambique',
        'Cozinha moçambicana autêntica com coco, amendoim e piri-piri: Frango à Zambeziana, Matapa de Caranguejo e Camarão, Camarão Grelhado Piri-Piri, Caril de Amendoim, Xima e Badjias.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000009' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000009', 'E-book Gastronomia Moçambicana', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1250000, TRUE), (v_offer_id, 'USD', 1500, TRUE);
    END IF;

    -- 10. INGLATERRA (12.000 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'f0000001-0000-0000-0000-000000000010', v_creator_id,
        'E-book de Receitas: Cozinha Clássica da Inglaterra (30 Pratos Britânicos)',
        'ebook-receitas-inglaterra',
        'Os pratos mais famosos da mesa britânica: Fish & Chips crocante, Sunday Roast com Yorkshire Pudding, Shepherd''s Pie, Beef Wellington, Full English Breakfast e Sticky Toffee Pudding.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;
    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'f0000001-0000-0000-0000-000000000010' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('f0000001-0000-0000-0000-000000000010', 'E-book Gastronomia Inglesa', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1200000, TRUE), (v_offer_id, 'USD', 1400, TRUE);
    END IF;
END $$;
