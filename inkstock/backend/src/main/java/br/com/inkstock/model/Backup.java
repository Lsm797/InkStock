package br.com.inkstock.model;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Cópia de segurança de todo o sistema. Não é tabela: é só o formato do arquivo .json
 * que o usuário baixa em "Fazer backup" e envia de volta em "Restaurar backup".
 */
public class Backup {

    private Instant exportedAt;
    private List<Categoria> categories = new ArrayList<>();
    private List<Loja> stores = new ArrayList<>();
    private List<Produto> products = new ArrayList<>();
    private List<Movimentacao> movements = new ArrayList<>();
    private List<Orcamento> quotes = new ArrayList<>();
    private Configuracao settings;

    public Backup() {
    }

    public Instant getExportedAt() { return exportedAt; }
    public void setExportedAt(Instant exportedAt) { this.exportedAt = exportedAt; }

    public List<Categoria> getCategories() { return categories; }
    public void setCategories(List<Categoria> categories) { this.categories = categories; }

    public List<Loja> getStores() { return stores; }
    public void setStores(List<Loja> stores) { this.stores = stores; }

    public List<Produto> getProducts() { return products; }
    public void setProducts(List<Produto> products) { this.products = products; }

    public List<Movimentacao> getMovements() { return movements; }
    public void setMovements(List<Movimentacao> movements) { this.movements = movements; }

    public List<Orcamento> getQuotes() { return quotes; }
    public void setQuotes(List<Orcamento> quotes) { this.quotes = quotes; }

    public Configuracao getSettings() { return settings; }
    public void setSettings(Configuracao settings) { this.settings = settings; }
}
