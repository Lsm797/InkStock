package br.com.inkstock.model;

/**
 * POLIMORFISMO + HERANÇA: tipo de desconto de um orçamento.
 * Cada subclasse (DescontoPercentual, DescontoValorFixo) calcula o desconto de um jeito diferente,
 * sobrescrevendo o método calcular(). O Orcamento só chama desconto.calcular(total), sem if/else.
 */
public abstract class Desconto {

    protected final double valor;

    protected Desconto(double valor) {
        this.valor = Math.max(0, valor);
    }

    /** Devolve quanto deve ser descontado do valor bruto. */
    public abstract double calcular(double valorBruto);

    /**
     * Cria o objeto certo a partir do tipo que vem do front-end ("percent" ou "fixed").
     * O retorno é do tipo Desconto (superclasse), mas o objeto real é uma das subclasses.
     */
    public static Desconto criar(String tipo, double valor) {
        if ("percent".equals(tipo)) {
            return new DescontoPercentual(valor);
        }
        return new DescontoValorFixo(valor);
    }
}
