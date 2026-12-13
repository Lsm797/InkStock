package br.com.inkstock.model;

/** Desconto em reais (ex.: 10 = R$ 10,00). Nunca maior que o próprio total. */
public class DescontoValorFixo extends Desconto {

    public DescontoValorFixo(double reais) {
        super(reais);
    }

    @Override
    public double calcular(double valorBruto) {
        return Math.min(valorBruto, valor);
    }
}
