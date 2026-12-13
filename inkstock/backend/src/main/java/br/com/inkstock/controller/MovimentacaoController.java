package br.com.inkstock.controller;

import br.com.inkstock.model.Movimentacao;
import br.com.inkstock.repository.MovimentacaoRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Endpoints REST do histórico de movimentações: /api/movimentacoes
 */
@RestController
@RequestMapping("/api/movimentacoes")
public class MovimentacaoController {

    private final MovimentacaoRepository repository;

    public MovimentacaoController(MovimentacaoRepository repository) {
        this.repository = repository;
    }

    /** Lista da mais recente para a mais antiga. */
    @GetMapping
    public List<Movimentacao> listar(@RequestParam(required = false) Long lojaId) {
        Sort maisRecentes = Sort.by(Sort.Direction.DESC, "createdAt");
        return lojaId == null ? repository.findAll(maisRecentes) : repository.findByLojaId(lojaId, maisRecentes);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Movimentacao criar(@RequestBody Movimentacao movimentacao) {
        if (movimentacao.getLojaId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe a loja.");
        }
        if (!"entrada".equals(movimentacao.getType()) && !"saida".equals(movimentacao.getType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tipo deve ser 'entrada' ou 'saida'.");
        }
        if (movimentacao.getQuantity() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Quantidade deve ser maior que zero.");
        }
        if (movimentacao.getId() == null || movimentacao.getId().isBlank()) {
            movimentacao.setId("mov_" + UUID.randomUUID());
        }
        if (movimentacao.getCreatedAt() == null) {
            movimentacao.setCreatedAt(Instant.now());
        }
        return repository.save(movimentacao);
    }

    @PutMapping("/{id}")
    public Movimentacao atualizar(@PathVariable String id, @RequestBody Movimentacao movimentacao) {
        movimentacao.setId(id);
        return repository.save(movimentacao);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable String id) {
        repository.deleteById(id);
    }
}
