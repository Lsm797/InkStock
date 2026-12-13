package br.com.inkstock.model;

import jakarta.persistence.Entity;

/**
 * Registro de entrada ou saída de estoque de um produto.
 * Guarda nome e SKU do produto para o histórico continuar legível mesmo se o produto for excluído.
 * Herda id, lojaId e createdAt de RegistroDaLoja.
 */
@Entity
public class Movimentacao extends RegistroDaLoja {

    private String productId;
    private String productName;
    private String productSku;

    /** "entrada" ou "saida" */
    private String type;

    private int quantity;
    private int previousStock;
    private int resultingStock;
    private String reason;
    private String operator;

    public Movimentacao() {
    }

    /** POLIMORFISMO: versão da Movimentacao para o método abstrato da classe-mãe. */
    @Override
    public String descrever() {
        String tipo = "entrada".equals(type) ? "Entrada" : "Saída";
        return tipo + " de " + quantity + " un. de " + productName + " (" + previousStock + " -> " + resultingStock + ")";
    }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getProductSku() { return productSku; }
    public void setProductSku(String productSku) { this.productSku = productSku; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }

    public int getPreviousStock() { return previousStock; }
    public void setPreviousStock(int previousStock) { this.previousStock = previousStock; }

    public int getResultingStock() { return resultingStock; }
    public void setResultingStock(int resultingStock) { this.resultingStock = resultingStock; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public String getOperator() { return operator; }
    public void setOperator(String operator) { this.operator = operator; }

}
