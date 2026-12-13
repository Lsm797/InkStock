package br.com.inkstock.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.OrderColumn;
import java.util.ArrayList;
import java.util.List;

/**
 * Orçamento feito para um cliente, com vários itens (composição: Orcamento "tem" ItemOrcamento).
 * Herda id, lojaId e createdAt de RegistroDaLoja.
 */
@Entity
public class Orcamento extends RegistroDaLoja {

    private String number;
    private String clientName;
    private String clientPhone;
    private String notes;

    /** "percent" ou "fixed" */
    private String discountType;
    private double discountValue;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "item_orcamento")
    @OrderColumn(name = "posicao")
    private List<ItemOrcamento> items = new ArrayList<>();

    private double grossTotal;
    private double discountAmount;
    private double netTotal;

    public Orcamento() {
    }

    /** POLIMORFISMO: versão do Orcamento para o método abstrato da classe-mãe. */
    @Override
    public String descrever() {
        return "Orçamento " + number + " para " + clientName + " - total R$ " + String.format("%.2f", netTotal);
    }

    /** Recalcula subtotal, desconto e total a partir dos itens. */
    public void calcularTotais() {
        double bruto = 0;
        for (ItemOrcamento item : items) {
            item.setSubtotal(arredondar(item.getQuantity() * item.getUnitPrice()));
            bruto += item.getSubtotal();
        }
        grossTotal = arredondar(bruto);

        // POLIMORFISMO: "desconto" pode ser DescontoPercentual ou DescontoValorFixo;
        // cada um executa a sua própria versão de calcular().
        Desconto desconto = Desconto.criar(discountType, discountValue);
        discountAmount = arredondar(desconto.calcular(grossTotal));
        netTotal = arredondar(Math.max(0, grossTotal - discountAmount));
    }

    private static double arredondar(double valor) {
        return Math.round(valor * 100.0) / 100.0;
    }

    public String getNumber() { return number; }
    public void setNumber(String number) { this.number = number; }

    public String getClientName() { return clientName; }
    public void setClientName(String clientName) { this.clientName = clientName; }

    public String getClientPhone() { return clientPhone; }
    public void setClientPhone(String clientPhone) { this.clientPhone = clientPhone; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }

    public double getDiscountValue() { return discountValue; }
    public void setDiscountValue(double discountValue) { this.discountValue = discountValue; }

    public List<ItemOrcamento> getItems() { return items; }
    public void setItems(List<ItemOrcamento> items) { this.items = items; }

    public double getGrossTotal() { return grossTotal; }
    public void setGrossTotal(double grossTotal) { this.grossTotal = grossTotal; }

    public double getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(double discountAmount) { this.discountAmount = discountAmount; }

    public double getNetTotal() { return netTotal; }
    public void setNetTotal(double netTotal) { this.netTotal = netTotal; }

}
