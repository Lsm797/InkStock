package br.com.inkstock.repository;

import br.com.inkstock.model.Configuracao;
import org.springframework.data.jpa.repository.JpaRepository;

/** O Spring Data cria sozinho os métodos save, findAll, findById, deleteById... */
public interface ConfiguracaoRepository extends JpaRepository<Configuracao, Long> {
}
