package br.com.inkstock.service;

import br.com.inkstock.model.Backup;
import br.com.inkstock.model.Categoria;
import br.com.inkstock.model.Configuracao;
import br.com.inkstock.model.ItemOrcamento;
import br.com.inkstock.model.Loja;
import br.com.inkstock.model.Movimentacao;
import br.com.inkstock.model.Orcamento;
import br.com.inkstock.model.Produto;
import br.com.inkstock.repository.CategoriaRepository;
import br.com.inkstock.repository.ConfiguracaoRepository;
import br.com.inkstock.repository.LojaRepository;
import br.com.inkstock.repository.MovimentacaoRepository;
import br.com.inkstock.repository.OrcamentoRepository;
import br.com.inkstock.repository.ProdutoRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.boot.CommandLineRunner;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cuida dos dados do sistema como um todo:
 * - na primeira vez que o sistema sobe (banco vazio), cadastra dados de exemplo;
 * - backup, restaurar backup e "limpar tudo" da tela de Configurações.
 */
@Service
public class DadosService implements CommandLineRunner {

    private final ProdutoRepository produtos;
    private final MovimentacaoRepository movimentacoes;
    private final OrcamentoRepository orcamentos;
    private final ConfiguracaoRepository configuracoes;
    private final CategoriaRepository categorias;
    private final LojaRepository lojas;

    @PersistenceContext
    private EntityManager entityManager;

    private final JdbcTemplate jdbc;

    public DadosService(ProdutoRepository produtos, MovimentacaoRepository movimentacoes,
                        OrcamentoRepository orcamentos, ConfiguracaoRepository configuracoes,
                        CategoriaRepository categorias, LojaRepository lojas, JdbcTemplate jdbc) {
        this.produtos = produtos;
        this.movimentacoes = movimentacoes;
        this.orcamentos = orcamentos;
        this.configuracoes = configuracoes;
        this.categorias = categorias;
        this.lojas = lojas;
        this.jdbc = jdbc;
    }

    /** Executado automaticamente quando a aplicação inicia. */
    @Override
    public void run(String... args) {
        removerSkuUnicoAntigo();
        boolean primeiraExecucao = configuracoes.count() == 0;
        if (primeiraExecucao) {
            cadastrarDadosDeExemplo();
        }
        garantirCategoriasELoja();
    }

    /**
     * Garante que exista pelo menos uma loja e que as categorias usadas pelos produtos estejam cadastradas
     * (útil para bancos criados por versões antigas do sistema).
     */
    @Transactional
    public void garantirCategoriasELoja() {
        if (categorias.count() == 0) {
            for (String nome : List.of("Tinta Acrílica", "Esmalte Sintético", "Tinta Látex PVA", "Textura e Massa",
                    "Verniz e Stain", "Impermeabilizante", "Acessórios de Pintura")) {
                categorias.save(new Categoria(nome));
            }
        }
        for (Produto p : produtos.findAll()) {
            if (p.getCategory() != null && !p.getCategory().isBlank()
                    && !categorias.existsByNameIgnoreCase(p.getCategory())) {
                categorias.save(new Categoria(p.getCategory()));
            }
        }

        if (lojas.count() == 0) {
            lojas.save(new Loja("Casa das Tintas InkStock", "12.345.678/0001-90", "(11) 3489-2210",
                    "Av. dos Pigmentos, 420 — Centro"));
        }
        Configuracao config = configuracoes.findById(Configuracao.ID_UNICO).orElseGet(Configuracao::new);
        if (config.getLojaAtualId() == null || !lojas.existsById(config.getLojaAtualId())) {
            config.setLojaAtualId(lojas.findAll().get(0).getId());
            configuracoes.save(config);
        }

        // Registros sem loja (dados de exemplo ou de versões antigas) passam a ser da loja em uso
        Long lojaId = config.getLojaAtualId();
        List<Produto> semLojaP = produtos.findByLojaId(null);
        semLojaP.forEach(p -> p.setLojaId(lojaId));
        produtos.saveAll(semLojaP);

        List<Movimentacao> semLojaM = movimentacoes.findByLojaId(null, Sort.unsorted());
        semLojaM.forEach(m -> m.setLojaId(lojaId));
        movimentacoes.saveAll(semLojaM);

        List<Orcamento> semLojaO = orcamentos.findByLojaId(null, Sort.unsorted());
        semLojaO.forEach(o -> o.setLojaId(lojaId));
        orcamentos.saveAll(semLojaO);
    }

    /**
     * Na versão anterior o SKU era único no banco inteiro. Agora ele é único por loja,
     * então apagamos o índice antigo (só existe em bancos criados pela versão anterior).
     */
    private void removerSkuUnicoAntigo() {
        List<String> indices = jdbc.queryForList(
                "SELECT INDEX_NAME FROM information_schema.STATISTICS "
                        + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produto' AND NON_UNIQUE = 0 "
                        + "AND INDEX_NAME <> 'PRIMARY' GROUP BY INDEX_NAME "
                        + "HAVING COUNT(*) = 1 AND MAX(COLUMN_NAME) = 'sku'",
                String.class);
        for (String indice : indices) {
            jdbc.execute("ALTER TABLE produto DROP INDEX `" + indice + "`");
        }
    }

    /** Monta o objeto de backup com tudo que está no banco. */
    public Backup gerarBackup() {
        Backup backup = new Backup();
        backup.setExportedAt(Instant.now());
        backup.setCategories(categorias.findAllByOrderByNameAsc());
        backup.setStores(lojas.findAll());
        backup.setProducts(produtos.findAll());
        backup.setMovements(movimentacoes.findAll(Sort.by(Sort.Direction.DESC, "createdAt")));
        backup.setQuotes(orcamentos.findAll(Sort.by(Sort.Direction.DESC, "createdAt")));
        backup.setSettings(configuracoes.findById(Configuracao.ID_UNICO).orElseGet(Configuracao::new));
        return backup;
    }

    /** Apaga tudo e coloca no lugar os dados do backup. Se der erro no meio, nada é alterado (@Transactional). */
    @Transactional
    public void restaurarBackup(Backup backup) {
        orcamentos.deleteAll();
        movimentacoes.deleteAll();
        produtos.deleteAll();
        categorias.deleteAll();
        lojas.deleteAll();
        // Executa os DELETEs agora e "esquece" os objetos apagados, para poder salvar de novo os mesmos ids
        entityManager.flush();
        entityManager.clear();

        for (Categoria c : backup.getCategories()) {
            categorias.save(new Categoria(c.getName()));
        }

        // As lojas ganham ids novos no banco, então guardamos "id antigo -> id novo"
        Map<Long, Long> novosIds = new HashMap<>();
        for (Loja loja : backup.getStores()) {
            Long idAntigo = loja.getId();
            loja.setId(null);
            novosIds.put(idAntigo, lojas.save(loja).getId());
        }

        // Cada produto/movimentação/orçamento aponta para o id novo da sua loja
        for (Produto p : backup.getProducts()) {
            p.setLojaId(novosIds.get(p.getLojaId()));
        }
        for (Movimentacao m : backup.getMovements()) {
            m.setLojaId(novosIds.get(m.getLojaId()));
        }
        for (Orcamento o : backup.getQuotes()) {
            o.setLojaId(novosIds.get(o.getLojaId()));
        }
        produtos.saveAll(backup.getProducts());
        movimentacoes.saveAll(backup.getMovements());
        orcamentos.saveAll(backup.getQuotes());

        Configuracao config = backup.getSettings() != null ? backup.getSettings() : new Configuracao();
        config.setId(Configuracao.ID_UNICO);
        config.setLojaAtualId(novosIds.get(config.getLojaAtualId()));
        configuracoes.save(config);

        garantirCategoriasELoja();
    }

    /** Apaga os produtos, movimentações e orçamentos de uma loja. */
    @Transactional
    public void limparLoja(Long lojaId) {
        orcamentos.deleteAll(orcamentos.findByLojaId(lojaId, Sort.unsorted()));
        movimentacoes.deleteAll(movimentacoes.findByLojaId(lojaId, Sort.unsorted()));
        produtos.deleteAll(produtos.findByLojaId(lojaId));
    }

    @Transactional
    public void cadastrarDadosDeExemplo() {
        configuracoes.save(new Configuracao());

        produtos.saveAll(List.of(
                produto("prod_1", "Tinta Acrílica Fosca Toque de Seda", "SUV-ACF-18L", "Tinta Acrílica", "Suvinil",
                        "Acabamento fosco aveludado de alta cobertura e baixo odor para paredes internas e externas.",
                        "Branco Neve", "#F5F6F2", "18 L", 289.0, 419.9, 24, 8,
                        "/src/assets/images/paint_can_matte_white_1796003043036.jpg", 42, 120, 24),
                produto("prod_2", "Acrílico Acetinado Lavável Alabastro", "COR-ACS-36L", "Tinta Acrílica", "Coral",
                        "Fácil limpeza com toque acetinado sofisticado, resistente a manchas e mofo.",
                        "Alabastro Quente", "#DDD4C3", "3,6 L", 112.5, 169.0, 14, 6,
                        "/src/assets/images/paint_can_acrylic_satin_1796003044305.jpg", 31, 96, 18),
                produto("prod_3", "Esmalte Sintético Brilhante Madeiras e Metais", "SHE-ESM-900", "Esmalte Sintético", "Sherwin-Williams",
                        "Esmalte de secagem rápida, alta durabilidade e proteção anticorrosiva para portas, janelas e portões.",
                        "Preto Grafite", "#23272E", "900 ml", 34.0, 54.9, 4, 6,
                        "/src/assets/images/paint_enamel_wood_metal_1796003045226.jpg", 27, 72, 10),
                produto("prod_4", "Revestimento Elastomérico Fachada Protegida", "LUK-FCH-18L", "Impermeabilizante", "Lukscolor",
                        "Membrana elástica impermeável que previne fissuras e infiltrações em fachadas expostas.",
                        "Cinza Mineral", "#9E9B93", "18 L", 318.0, 468.0, 0, 4,
                        "/src/assets/images/paint_textured_facade_1796003045268.jpg", 19, 50, 5),
                produto("prod_5", "Kit Rolo Microfibra 23cm + Trincha Angular + Bandeja", "ATL-KIT-001", "Acessórios de Pintura", "Atlas",
                        "Conjunto profissional anti-respingo com rolo de lã microfibra 9mm, trincha 2\" e bandeja reforçada.",
                        "Azul Cobalto", "#1D4ED8", "Unidade", 42.0, 74.5, 32, 10,
                        "/src/assets/images/paint_roller_brush_kit_1796003044979.jpg", 38, 36, 4),
                produto("prod_6", "Tinta Acrílica Azul Cobalto Profundo", "SUV-COB-36L", "Tinta Acrílica", "Suvinil",
                        "Pigmentação intensa com acabamento fosco completo para paredes de destaque.",
                        "Azul Cobalto", "#1E40AF", "3,6 L", 124.0, 185.0, 3, 5, "", 16, 20, 3),
                produto("prod_7", "Verniz Marítimo Filtro Solar Acet. Natural", "COR-VRN-36L", "Verniz e Stain", "Coral",
                        "Proteção UV contra sol e chuva para decks, pergolados e esquadrias de madeira.",
                        "Cedro Natural", "#9C5E31", "3,6 L", 98.0, 149.9, 9, 4, "", 14, 12, 2),
                produto("prod_8", "Massa Corrida PVA Interior Nivelamento Rápido", "LUK-MSC-18L", "Textura e Massa", "Lukscolor",
                        "Fácil lixamento e alto poder de enchimento para regularização de reboco e gesso interno.",
                        "Branco Fosco", "#F8FAFC", "18 L", 58.0, 89.9, 0, 8, "", 22, 6, 1)));

        movimentacoes.saveAll(List.of(
                movimentacao("mov_1", "prod_1", "Tinta Acrílica Fosca Toque de Seda", "SUV-ACF-18L", "entrada", 30, 0, 30,
                        "Nota Fiscal #8410 — Distribuidora Central", 70),
                movimentacao("mov_2", "prod_1", "Tinta Acrílica Fosca Toque de Seda", "SUV-ACF-18L", "saida", 6, 30, 24,
                        "Orçamento #ORC-1001 — Construtora Horizonte", 26),
                movimentacao("mov_3", "prod_3", "Esmalte Sintético Brilhante Madeiras e Metais", "SHE-ESM-900", "saida", 5, 9, 4,
                        "Venda balcão — Serralheria Silva", 10),
                movimentacao("mov_4", "prod_4", "Revestimento Elastomérico Fachada Protegida", "LUK-FCH-18L", "saida", 4, 4, 0,
                        "Saída para obra residencial Jardim Europa", 5)));

        Orcamento orcamento = new Orcamento();
        orcamento.setId("orc_1001");
        orcamento.setNumber("ORC-1001");
        orcamento.setClientName("Construtora Horizonte Ltda.");
        orcamento.setClientPhone("(11) 98422-1190");
        orcamento.setNotes("Entrega programada para quarta-feira no período da manhã.");
        orcamento.setDiscountType("percent");
        orcamento.setDiscountValue(5);
        orcamento.getItems().add(new ItemOrcamento("prod_1", "Tinta Acrílica Fosca Toque de Seda", "SUV-ACF-18L",
                "18 L", "Branco Neve", 6, 419.9));
        orcamento.getItems().add(new ItemOrcamento("prod_5", "Kit Rolo Microfibra 23cm + Trincha Angular + Bandeja",
                "ATL-KIT-001", "Unidade", "Azul Cobalto", 4, 74.5));
        orcamento.calcularTotais();
        orcamento.setCreatedAt(horasAtras(28));
        orcamentos.save(orcamento);
    }

    private static Instant horasAtras(long horas) {
        return Instant.now().minus(Duration.ofHours(horas));
    }

    private static Produto produto(String id, String nome, String sku, String categoria, String marca, String descricao,
                                   String cor, String corHex, String volume, double custo, double venda,
                                   int quantidade, int minimo, String imagem, int vendidos,
                                   long criadoHaHoras, long atualizadoHaHoras) {
        Produto p = new Produto();
        p.setId(id);
        p.setName(nome);
        p.setSku(sku);
        p.setCategory(categoria);
        p.setBrand(marca);
        p.setDescription(descricao);
        p.setColorName(cor);
        p.setColorHex(corHex);
        p.setVolume(volume);
        p.setCostPrice(custo);
        p.setSalePrice(venda);
        p.setQuantity(quantidade);
        p.setMinStock(minimo);
        p.setImage(imagem);
        p.setDemoSoldCount(vendidos);
        p.setCreatedAt(horasAtras(criadoHaHoras));
        p.setUpdatedAt(horasAtras(atualizadoHaHoras));
        return p;
    }

    private static Movimentacao movimentacao(String id, String produtoId, String nome, String sku, String tipo,
                                             int quantidade, int anterior, int resultante, String motivo,
                                             long horas) {
        Movimentacao m = new Movimentacao();
        m.setId(id);
        m.setProductId(produtoId);
        m.setProductName(nome);
        m.setProductSku(sku);
        m.setType(tipo);
        m.setQuantity(quantidade);
        m.setPreviousStock(anterior);
        m.setResultingStock(resultante);
        m.setReason(motivo);
        m.setOperator("Gerente de Loja");
        m.setCreatedAt(horasAtras(horas));
        return m;
    }
}
