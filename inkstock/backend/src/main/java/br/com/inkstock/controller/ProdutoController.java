package br.com.inkstock.controller;

import br.com.inkstock.model.Produto;
import br.com.inkstock.repository.ProdutoRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Endpoints REST de produtos: /api/produtos
 */
@RestController
@RequestMapping("/api/produtos")
public class ProdutoController {

    private final ProdutoRepository repository;

    public ProdutoController(ProdutoRepository repository) {
        this.repository = repository;
    }

    /** GET /api/produtos?lojaId=1 lista os produtos da loja (sem lojaId, lista todos). */
    @GetMapping
    public List<Produto> listar(@RequestParam(required = false) Long lojaId) {
        return lojaId == null ? repository.findAll() : repository.findByLojaId(lojaId);
    }

    @GetMapping("/{id}")
    public Produto buscar(@PathVariable String id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Produto não encontrado"));
    }

    /** Produtos com estoque igual ou abaixo do mínimo. */
    @GetMapping("/alertas")
    public List<Produto> alertas(@RequestParam(required = false) Long lojaId) {
        return listar(lojaId).stream().filter(Produto::isEstoqueBaixo).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Produto criar(@RequestBody Produto produto) {
        if (produto.getId() == null || produto.getId().isBlank()) {
            produto.setId("prod_" + UUID.randomUUID());
        }
        validar(produto);
        if (produto.getCreatedAt() == null) {
            produto.setCreatedAt(Instant.now());
        }
        produto.setUpdatedAt(Instant.now());
        return repository.save(produto);
    }

    @PutMapping("/{id}")
    public Produto atualizar(@PathVariable String id, @RequestBody Produto produto) {
        Produto existente = buscar(id);
        produto.setId(id);
        validar(produto);
        produto.setCreatedAt(existente.getCreatedAt());
        produto.setUpdatedAt(Instant.now());
        return repository.save(produto);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable String id) {
        repository.deleteById(id);
    }

    private void validar(Produto produto) {
        if (produto.getName() == null || produto.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome do produto.");
        }
        if (produto.getSku() == null || produto.getSku().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o SKU.");
        }
        if (produto.getLojaId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe a loja do produto.");
        }
        if (repository.existsBySkuIgnoreCaseAndLojaIdAndIdNot(produto.getSku(), produto.getLojaId(), produto.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Já existe um produto com o SKU \"" + produto.getSku() + "\" nesta loja.");
        }
        if (produto.getQuantity() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Quantidade não pode ser negativa.");
        }
    }
}
