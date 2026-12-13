package br.com.inkstock.repository;

import br.com.inkstock.model.Movimentacao;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;

/** O Spring Data cria sozinho os métodos save, findAll, findById, deleteById... */
public interface MovimentacaoRepository extends JpaRepository<Movimentacao, String> {

    /** Registros de uma loja, na ordem pedida. */
    List<Movimentacao> findByLojaId(Long lojaId, Sort sort);
}
