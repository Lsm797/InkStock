package br.com.inkstock.model;

import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import java.time.Instant;

/**
 * HERANÇA: classe-mãe (superclasse) dos registros que pertencem a uma loja.
 * Produto, Movimentacao e Orcamento herdam daqui os atributos id, lojaId e createdAt,
 * em vez de cada um repetir esse código.
 *
 * É "abstract": não existe um RegistroDaLoja sozinho, só as subclasses.
 * @MappedSuperclass faz o JPA colocar esses atributos na tabela de cada subclasse.
 */
@MappedSuperclass
public abstract class RegistroDaLoja {

    @Id
    private String id;

    /** Loja dona deste registro (cada loja tem o seu próprio estoque). */
    private Long lojaId;

    private Instant createdAt;

    /**
     * POLIMORFISMO: método abstrato. Cada subclasse é obrigada a implementar do seu jeito
     * (@Override). Quem chama não precisa saber se o objeto é Produto, Movimentacao ou Orcamento.
     */
    public abstract String descrever();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getLojaId() { return lojaId; }
    public void setLojaId(Long lojaId) { this.lojaId = lojaId; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
