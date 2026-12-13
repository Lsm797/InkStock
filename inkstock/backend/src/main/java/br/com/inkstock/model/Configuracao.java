package br.com.inkstock.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

/**
 * Configurações do sistema. Existe só uma linha nesta tabela (id = 1).
 * Os dados da loja (nome, CNPJ...) ficam na entidade Loja; aqui guardamos qual loja está em uso.
 */
@Entity
public class Configuracao {

    public static final Long ID_UNICO = 1L;

    @Id
    @JsonIgnore
    private Long id = ID_UNICO;

    /** Id da loja em uso (tabela loja). */
    private Long lojaAtualId;

    private String userName = "Gerente de Loja";
    private String userRole = "Operação Comercial";
    private int quoteValidityDays = 7;

    public Configuracao() {
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getLojaAtualId() { return lojaAtualId; }
    public void setLojaAtualId(Long lojaAtualId) { this.lojaAtualId = lojaAtualId; }

    public String getUserName() { return userName; }
    public void setUserName(String userName) { this.userName = userName; }

    public String getUserRole() { return userRole; }
    public void setUserRole(String userRole) { this.userRole = userRole; }

    public int getQuoteValidityDays() { return quoteValidityDays; }
    public void setQuoteValidityDays(int quoteValidityDays) { this.quoteValidityDays = quoteValidityDays; }
}
