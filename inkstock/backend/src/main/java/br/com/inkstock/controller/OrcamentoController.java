package br.com.inkstock.controller;

import br.com.inkstock.model.Orcamento;
import br.com.inkstock.repository.OrcamentoRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Endpoints REST de orçamentos: /api/orcamentos
 */
@RestController
@RequestMapping("/api/orcamentos")
public class OrcamentoController {

    private final OrcamentoRepository repository;

    public OrcamentoController(OrcamentoRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<Orcamento> listar(@RequestParam(required = false) Long lojaId) {
        Sort maisRecentes = Sort.by(Sort.Direction.DESC, "createdAt");
        return lojaId == null ? repository.findAll(maisRecentes) : repository.findByLojaId(lojaId, maisRecentes);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Orcamento criar(@RequestBody Orcamento orcamento) {
        if (orcamento.getLojaId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe a loja.");
        }
        if (orcamento.getItems() == null || orcamento.getItems().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O orçamento precisa ter itens.");
        }
        if (orcamento.getId() == null || orcamento.getId().isBlank()) {
            orcamento.setId("orc_" + UUID.randomUUID());
        }
        if (orcamento.getCreatedAt() == null) {
            orcamento.setCreatedAt(Instant.now());
        }
        orcamento.calcularTotais();
        return repository.save(orcamento);
    }

    @PutMapping("/{id}")
    public Orcamento atualizar(@PathVariable String id, @RequestBody Orcamento orcamento) {
        orcamento.setId(id);
        orcamento.calcularTotais();
        return repository.save(orcamento);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable String id) {
        repository.deleteById(id);
    }
}
