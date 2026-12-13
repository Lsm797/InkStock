package br.com.inkstock.repository;

import br.com.inkstock.model.Loja;
import org.springframework.data.jpa.repository.JpaRepository;

/** O Spring Data cria sozinho os métodos save, findAll, findById, deleteById... */
public interface LojaRepository extends JpaRepository<Loja, Long> {
}
