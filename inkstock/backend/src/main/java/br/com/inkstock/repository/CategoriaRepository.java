package br.com.inkstock.repository;

import br.com.inkstock.model.Categoria;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoriaRepository extends JpaRepository<Categoria, Long> {

    boolean existsByNameIgnoreCase(String name);

    List<Categoria> findAllByOrderByNameAsc();
}
