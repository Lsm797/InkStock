package br.com.inkstock.controller;

import br.com.inkstock.model.Configuracao;
import br.com.inkstock.model.Loja;
import br.com.inkstock.model.RegistroDaLoja;
import br.com.inkstock.repository.MovimentacaoRepository;
import br.com.inkstock.repository.OrcamentoRepository;
import br.com.inkstock.repository.ProdutoRepository;
import java.util.ArrayList;
import org.springframework.data.domain.Sort;
import br.com.inkstock.repository.ConfiguracaoRepository;
import br.com.inkstock.repository.LojaRepository;
import br.com.inkstock.service.DadosService;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Endpoints REST de lojas: /api/lojas
 */
@RestController
@RequestMapping("/api/lojas")
public class LojaController {

    private final LojaRepository repository;
    private final ConfiguracaoRepository configuracoes;
    private final DadosService dados;
    private final ProdutoRepository produtos;
    private final MovimentacaoRepository movimentacoes;
    private final OrcamentoRepository orcamentos;

    public LojaController(LojaRepository repository, ConfiguracaoRepository configuracoes, DadosService dados,
                          ProdutoRepository produtos, MovimentacaoRepository movimentacoes,
                          OrcamentoRepository orcamentos) {
        this.repository = repository;
        this.configuracoes = configuracoes;
        this.dados = dados;
        this.produtos = produtos;
        this.movimentacoes = movimentacoes;
        this.orcamentos = orcamentos;
    }

    /**
     * GET /api/lojas/{id}/resumo — exemplo de POLIMORFISMO.
     * Produtos, movimentações e orçamentos vão para a mesma lista do tipo RegistroDaLoja (a superclasse).
     * Ao chamar registro.descrever(), o Java executa a versão da classe real de cada objeto.
     */
    @GetMapping("/{id}/resumo")
    public List<String> resumo(@PathVariable Long id) {
        buscar(id);
        List<RegistroDaLoja> registros = new ArrayList<>();
        registros.addAll(produtos.findByLojaId(id));
        registros.addAll(movimentacoes.findByLojaId(id, Sort.by(Sort.Direction.DESC, "createdAt")));
        registros.addAll(orcamentos.findByLojaId(id, Sort.by(Sort.Direction.DESC, "createdAt")));

        List<String> linhas = new ArrayList<>();
        for (RegistroDaLoja registro : registros) {
            linhas.add(registro.descrever());
        }
        return linhas;
    }

    @GetMapping
    public List<Loja> listar() {
        return repository.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Loja criar(@RequestBody Loja loja) {
        validar(loja);
        loja.setId(null);
        return repository.save(loja);
    }

    @PutMapping("/{id}")
    public Loja atualizar(@PathVariable Long id, @RequestBody Loja loja) {
        buscar(id);
        validar(loja);
        loja.setId(id);
        return repository.save(loja);
    }

    /**
     * Exclui a loja junto com os produtos, movimentações e orçamentos dela.
     * Não deixa apagar a última loja. Se apagar a loja em uso, passa a usar outra.
     */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable Long id) {
        Loja loja = buscar(id);
        if (repository.count() <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "É preciso ter pelo menos uma loja cadastrada.");
        }
        dados.limparLoja(id);
        repository.delete(loja);

        Configuracao config = configuracoes.findById(Configuracao.ID_UNICO).orElseGet(Configuracao::new);
        if (id.equals(config.getLojaAtualId())) {
            config.setLojaAtualId(repository.findAll().get(0).getId());
            configuracoes.save(config);
        }
    }

    private Loja buscar(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Loja não encontrada."));
    }

    private void validar(Loja loja) {
        if (loja.getName() == null || loja.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome da loja.");
        }
    }
}
