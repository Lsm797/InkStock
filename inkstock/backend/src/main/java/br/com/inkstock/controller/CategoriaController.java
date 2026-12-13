package br.com.inkstock.controller;

import br.com.inkstock.model.Categoria;
import br.com.inkstock.model.Produto;
import br.com.inkstock.repository.CategoriaRepository;
import br.com.inkstock.repository.ProdutoRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Endpoints REST de categorias: /api/categorias
 */
@RestController
@RequestMapping("/api/categorias")
public class CategoriaController {

    private final CategoriaRepository repository;
    private final ProdutoRepository produtos;

    public CategoriaController(CategoriaRepository repository, ProdutoRepository produtos) {
        this.repository = repository;
        this.produtos = produtos;
    }

    @GetMapping
    public List<Categoria> listar() {
        return repository.findAllByOrderByNameAsc();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Categoria criar(@RequestBody Categoria categoria) {
        String nome = validarNome(categoria.getName());
        if (repository.existsByNameIgnoreCase(nome)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe a categoria \"" + nome + "\".");
        }
        return repository.save(new Categoria(nome));
    }

    /** Renomeia a categoria e também atualiza os produtos que estavam nela. */
    @PutMapping("/{id}")
    @Transactional
    public Categoria atualizar(@PathVariable Long id, @RequestBody Categoria dados) {
        Categoria categoria = buscar(id);
        String novoNome = validarNome(dados.getName());
        String nomeAntigo = categoria.getName();

        if (!novoNome.equalsIgnoreCase(nomeAntigo) && repository.existsByNameIgnoreCase(novoNome)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe a categoria \"" + novoNome + "\".");
        }

        for (Produto produto : produtos.findByCategory(nomeAntigo)) {
            produto.setCategory(novoNome);
        }
        categoria.setName(novoNome);
        return repository.save(categoria);
    }

    /** Só deixa excluir se nenhum produto estiver usando a categoria. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable Long id) {
        Categoria categoria = buscar(id);
        int emUso = produtos.findByCategory(categoria.getName()).size();
        if (emUso > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "A categoria \"" + categoria.getName() + "\" tem " + emUso
                            + " produto(s). Mude esses produtos de categoria antes de excluir.");
        }
        repository.delete(categoria);
    }

    private Categoria buscar(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    }

    private String validarNome(String nome) {
        if (nome == null || nome.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome da categoria.");
        }
        return nome.trim();
    }
}
