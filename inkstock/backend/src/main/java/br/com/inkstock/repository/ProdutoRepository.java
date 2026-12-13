package br.com.inkstock.repository;

import br.com.inkstock.model.Produto;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** O Spring Data cria sozinho os métodos save, findAll, findById, deleteById... */
public interface ProdutoRepository extends JpaRepository<Produto, String> {

    /** Consulta gerada pelo nome do método: produtos de uma loja. */
    List<Produto> findByLojaId(Long lojaId);

    /** Produtos de uma categoria (o produto guarda o nome da categoria). */
    List<Produto> findByCategory(String category);

    /** Existe outro produto (id diferente) com este SKU na mesma loja? */
    boolean existsBySkuIgnoreCaseAndLojaIdAndIdNot(String sku, Long lojaId, String id);
}
