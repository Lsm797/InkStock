package br.com.inkstock.model;

/** Desconto em porcentagem (ex.: 5 = 5% do total). Limitado a 100%. */
public class DescontoPercentual extends Desconto {

    public DescontoPercentual(double percentual) {
        super(percentual);
    }

    @Override
    public double calcular(double valorBruto) {
        return valorBruto * Math.min(100, valor) / 100;
    }
}
