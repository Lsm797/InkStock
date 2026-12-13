package br.com.inkstock.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;

/**
 * Produto do estoque (tinta, esmalte, acessório...).
 * Os nomes dos atributos são os mesmos usados no front-end, assim o JSON bate direto.
 * Herda id, lojaId e createdAt de RegistroDaLoja.
 */
@Entity
// O mesmo SKU pode existir em lojas diferentes, mas não repetido dentro da mesma loja
@Table(uniqueConstraints = @UniqueConstraint(name = "uk_produto_sku_loja", columnNames = {"sku", "loja_id"}))
public class Produto extends RegistroDaLoja {

    private String name;

    private String sku;

    private String category;
    private String brand;

    @Column(length = 2000)
    private String description;

    private String colorName;
    private String colorHex;
    private String volume;
    private double costPrice;
    private double salePrice;
    private int quantity;
    private int minStock;

    /** URL da imagem ou imagem em base64 (pode ser grande, por isso @Lob). */
    @Lob
    private String image;

    private int demoSoldCount;
    private Instant updatedAt;

    public Produto() {
    }

    /** POLIMORFISMO: versão do Produto para o método abstrato da classe-mãe. */
    @Override
    public String descrever() {
        return "Produto " + sku + " - " + name + " (" + quantity + " un. em estoque)";
    }

    /** Regra de negócio simples: o produto está abaixo do estoque mínimo? */
    public boolean isEstoqueBaixo() {
        return quantity <= minStock;
    }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getColorName() { return colorName; }
    public void setColorName(String colorName) { this.colorName = colorName; }

    public String getColorHex() { return colorHex; }
    public void setColorHex(String colorHex) { this.colorHex = colorHex; }

    public String getVolume() { return volume; }
    public void setVolume(String volume) { this.volume = volume; }

    public double getCostPrice() { return costPrice; }
    public void setCostPrice(double costPrice) { this.costPrice = costPrice; }

    public double getSalePrice() { return salePrice; }
    public void setSalePrice(double salePrice) { this.salePrice = salePrice; }

    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }

    public int getMinStock() { return minStock; }
    public void setMinStock(int minStock) { this.minStock = minStock; }

    public String getImage() { return image; }
    public void setImage(String image) { this.image = image; }

    public int getDemoSoldCount() { return demoSoldCount; }
    public void setDemoSoldCount(int demoSoldCount) { this.demoSoldCount = demoSoldCount; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
