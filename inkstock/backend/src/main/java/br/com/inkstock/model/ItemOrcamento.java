package br.com.inkstock.model;

import jakarta.persistence.Embeddable;

/**
 * Um item (linha) de um orçamento. Não tem tabela própria com id:
 * é salvo junto do Orcamento (@Embeddable / @ElementCollection).
 */
@Embeddable
public class ItemOrcamento {

    private String productId;
    private String name;
    private String sku;
    private String volume;
    private String colorName;
    private int quantity;
    private double unitPrice;
    private double subtotal;

    public ItemOrcamento() {
    }

    public ItemOrcamento(String productId, String name, String sku, String volume,
                         String colorName, int quantity, double unitPrice) {
        this.productId = productId;
        this.name = name;
        this.sku = sku;
        this.volume = volume;
        this.colorName = colorName;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
        this.subtotal = quantity * unitPrice;
    }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public String getVolume() { return volume; }
    public void setVolume(String volume) { this.volume = volume; }

    public String getColorName() { return colorName; }
    public void setColorName(String colorName) { this.colorName = colorName; }

    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }

    public double getUnitPrice() { return unitPrice; }
    public void setUnitPrice(double unitPrice) { this.unitPrice = unitPrice; }

    public double getSubtotal() { return subtotal; }
    public void setSubtotal(double subtotal) { this.subtotal = subtotal; }
}
