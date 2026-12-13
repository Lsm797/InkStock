package br.com.inkstock.controller;

import br.com.inkstock.model.Configuracao;
import br.com.inkstock.repository.ConfiguracaoRepository;
import org.springframework.web.bind.annotation.*;

/**
 * Endpoints REST das configurações da loja: /api/configuracoes
 */
@RestController
@RequestMapping("/api/configuracoes")
public class ConfiguracaoController {

    private final ConfiguracaoRepository repository;

    public ConfiguracaoController(ConfiguracaoRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public Configuracao buscar() {
        return repository.findById(Configuracao.ID_UNICO)
                .orElseGet(Configuracao::new); // ainda não salvo: devolve os valores padrão
    }

    @PutMapping
    public Configuracao salvar(@RequestBody Configuracao configuracao) {
        configuracao.setId(Configuracao.ID_UNICO);
        return repository.save(configuracao);
    }
}
