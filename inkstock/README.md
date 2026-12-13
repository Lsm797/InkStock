# InkStock — Sistema de Estoque para Loja de Tintas

Projeto da disciplina de **Programação Orientada a Objetos**.

O InkStock controla o estoque, as movimentações e os orçamentos de uma loja de tintas, com suporte a
várias lojas (cada uma com o seu próprio estoque).

- **Back-end:** Java 17, Spring Boot 3, Spring Data JPA (Hibernate)
- **Banco de dados:** MySQL / MariaDB (XAMPP)
- **Front-end:** HTML, CSS e JavaScript (servido pelo Vite)

```
backend/   -> API REST em Java (Spring Boot) + script do banco (banco.sql)
frontend/  -> telas do sistema (HTML/CSS/JS), que consomem a API
```

## Funcionalidades

- **Dashboard:** total de produtos, itens em estoque, valor do estoque, alertas de estoque baixo e produtos mais vendidos.
- **Produtos:** cadastrar, editar, excluir, buscar e filtrar por categoria, marca e situação do estoque.
- **Categorias:** cadastrar, renomear (os produtos são atualizados junto) e excluir (só se nenhum produto usar).
- **Estoque:** registrar entradas e saídas, com bloqueio de saída maior que o saldo.
- **Orçamentos:** montar orçamento com vários itens, desconto em % ou em R$, imprimir e enviar pelo WhatsApp.
- **Histórico:** todas as movimentações e orçamentos salvos.
- **Lojas:** cadastrar, editar, excluir e trocar a loja em uso. Cada loja tem estoque, histórico e orçamentos próprios.
- **Backup:** baixar todos os dados em um arquivo `.json` e restaurar a partir dele.

## Conceitos de POO utilizados

As classes ficam em `backend/src/main/java/br/com/inkstock`.

| Conceito | Onde está no código |
|---|---|
| **Classes e objetos** | `Produto`, `Categoria`, `Loja`, `Movimentacao`, `Orcamento`, `ItemOrcamento`, `Configuracao`. Cada registro do banco vira um objeto dessas classes. |
| **Encapsulamento** | Todos os atributos são `private` e acessados por getters/setters. As regras ficam dentro das classes: `Produto.isEstoqueBaixo()`, `Orcamento.calcularTotais()`. |
| **Herança** | `RegistroDaLoja` (classe abstrata) é a superclasse de `Produto`, `Movimentacao` e `Orcamento`, que herdam dela `id`, `lojaId` e `createdAt`. `DescontoPercentual` e `DescontoValorFixo` herdam de `Desconto`. |
| **Classe e método abstratos** | `RegistroDaLoja.descrever()` e `Desconto.calcular()` são `abstract`: cada subclasse é obrigada a implementar. |
| **Polimorfismo (sobrescrita)** | `Orcamento.calcularTotais()` chama `desconto.calcular(total)` sem saber se o objeto é `DescontoPercentual` ou `DescontoValorFixo`. Em `LojaController.resumo()`, uma `List<RegistroDaLoja>` guarda produtos, movimentações e orçamentos, e `descrever()` executa a versão de cada classe (`@Override`). |
| **Composição** | Um `Orcamento` **tem** uma lista de `ItemOrcamento`. |
| **Interfaces** | Os repositórios (`ProdutoRepository`...) estendem `JpaRepository`; `DadosService` implementa `CommandLineRunner`; `CorsConfig` implementa `WebMvcConfigurer`. |
| **Construtores e sobrecarga** | `ItemOrcamento` e `Loja` têm um construtor vazio (usado pelo JPA) e outro com parâmetros. |

### Organização em camadas

- `model/` — entidades (viram tabelas no MySQL com `@Entity`) e a hierarquia de `Desconto`. `Backup` não é tabela: representa o arquivo `.json` de backup.
- `repository/` — interfaces de acesso ao banco (o Spring gera o SQL: `save`, `findAll`, `deleteById`...).
- `controller/` — classes `@RestController` que recebem as requisições HTTP e devolvem JSON.
- `service/DadosService` — dados de exemplo, backup, restauração e limpeza.
- `config/CorsConfig` — permite que o front (porta 3000) chame a API (porta 8080).

## Como rodar

### 1) Banco de dados (XAMPP + MySQL Workbench)
1. Abra o **XAMPP Control Panel** e clique em **Start** no **MySQL** (porta 3306).
2. Pronto: o backend cria sozinho o banco `inkstock` e todas as tabelas quando iniciar.
   - Usa o usuário padrão do XAMPP: `root` **sem senha**. Se o seu root tem senha, coloque em
     `backend/src/main/resources/application.properties` na linha `spring.datasource.password=`.
3. Para ver os dados no **MySQL Workbench**: crie uma conexão com Hostname `127.0.0.1`, Port `3306`,
   Username `root` (senha em branco), conecte e abra o schema `inkstock`.
   Depois de usar o sistema, rode por exemplo `SELECT * FROM inkstock.produto;`.
4. (Opcional) O arquivo `backend/banco.sql` tem o `CREATE DATABASE` e os `CREATE TABLE`, caso o professor
   peça o script ou você queira criar as tabelas pelo Workbench (File > Open SQL Script > executar).
   Não é obrigatório, porque o Spring cria tudo sozinho.

> Observação: o "MySQL" do XAMPP é na verdade o **MariaDB** (compatível com MySQL). Por isso o projeto usa o
> driver `mariadb-java-client`. O Workbench conecta nele normalmente (pode aparecer um aviso de versão, é só clicar em Continue).

### 2) Backend (porta 8080)
**Não precisa instalar o Maven**: o projeto vem com o *Maven Wrapper* (`mvnw` / `mvnw.cmd`), que baixa o Maven sozinho na primeira vez.

Precisa só do **JDK 17 ou mais novo** (ex.: https://adoptium.net, escolha "JDK 17" ou "JDK 21" para Windows .msi).
Na instalação, marque a opção **"Set JAVA_HOME variable"**. Para conferir, abra um PowerShell novo e rode:

```powershell
java -version
echo $env:JAVA_HOME
```

Se o `JAVA_HOME` sair vazio, configure em: Painel de Controle > Sistema > Configurações avançadas do sistema >
Variáveis de Ambiente > Novo, nome `JAVA_HOME`, valor a pasta do JDK (ex.: `C:\Program Files\Eclipse Adoptium\jdk-21...`).
Feche e abra o PowerShell de novo.

Com o MySQL do XAMPP ligado, rode no **PowerShell (Windows)**:

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

No Linux/Mac: `./mvnw spring-boot:run`. Outra opção é abrir a pasta `backend` no IntelliJ/Eclipse/VS Code e rodar a classe `InkStockApplication`.
A primeira execução demora alguns minutos porque baixa as dependências. O servidor está pronto quando aparecer
`Started InkStockApplication`.

Na primeira vez ele cadastra os dados de exemplo (8 produtos, 4 movimentações, 1 orçamento).
Para começar do zero, apague o banco `inkstock` no Workbench (`DROP DATABASE inkstock;`) e rode o backend de novo.

### 3) Front-end (porta 3000)
Precisa de Node.js. Com o backend já rodando:

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```

Abra http://localhost:3000. (O `--legacy-peer-deps` é por causa de um conflito de versões que já existia no package.json do front.)

## Endpoints da API

| Método | URL | O que faz |
|---|---|---|
| GET | /api/produtos?lojaId=1 | lista os produtos da loja (sem `lojaId` lista de todas) |
| GET | /api/produtos/{id} | busca um produto |
| GET | /api/produtos/alertas?lojaId=1 | produtos com estoque <= mínimo |
| POST | /api/produtos | cadastra |
| PUT | /api/produtos/{id} | atualiza |
| DELETE | /api/produtos/{id} | exclui |
| GET / POST | /api/movimentacoes?lojaId=1 | lista / registra entrada ou saída |
| PUT / DELETE | /api/movimentacoes/{id} | atualiza / exclui |
| GET / POST | /api/orcamentos?lojaId=1 | lista / salva orçamento (totais recalculados no servidor) |
| PUT / DELETE | /api/orcamentos/{id} | atualiza / exclui |
| GET / POST | /api/categorias | lista / cadastra categoria |
| PUT / DELETE | /api/categorias/{id} | renomeia (atualiza os produtos junto) / exclui (só se nenhum produto usar) |
| GET / POST | /api/lojas | lista / cadastra loja |
| GET | /api/lojas/{id}/resumo | lista os registros da loja usando polimorfismo (`descrever()`) |
| PUT / DELETE | /api/lojas/{id} | altera / exclui loja junto com os dados dela (precisa sobrar pelo menos uma) |
| GET / PUT | /api/configuracoes | lê / salva configurações (operador, validade, loja em uso) |
| GET | /api/dados/backup | baixa todos os dados em JSON |
| POST | /api/dados/restaurar | substitui todos os dados pelo JSON de um backup |
| POST | /api/dados/limpar?lojaId=1 | apaga produtos, movimentações e orçamentos da loja |

