package br.com.inkstock.controller;

import br.com.inkstock.model.Backup;
import br.com.inkstock.service.DadosService;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/**
 * Ações da tela de Configurações: backup, restaurar backup e apagar tudo.
 */
@RestController
@RequestMapping("/api/dados")
public class DadosController {

    private final DadosService service;

    public DadosController(DadosService service) {
        this.service = service;
    }

    /** Baixa uma cópia de todos os dados. */
    @GetMapping("/backup")
    public Backup backup() {
        return service.gerarBackup();
    }

    /** Substitui todos os dados pelo conteúdo do backup enviado. */
    @PostMapping("/restaurar")
    public Map<String, String> restaurar(@RequestBody Backup backup) {
        service.restaurarBackup(backup);
        return Map.of("mensagem", "Backup restaurado com sucesso.");
    }

    /** Apaga produtos, movimentações e orçamentos da loja informada (mantém lojas e categorias). */
    @PostMapping("/limpar")
    public Map<String, String> limpar(@RequestParam Long lojaId) {
        service.limparLoja(lojaId);
        return Map.of("mensagem", "Dados da loja apagados.");
    }
}
