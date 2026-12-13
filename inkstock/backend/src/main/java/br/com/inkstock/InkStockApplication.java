package br.com.inkstock;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Classe principal. Rode esta classe para subir o servidor em http://localhost:8080
 */
@SpringBootApplication
public class InkStockApplication {

    public static void main(String[] args) {
        SpringApplication.run(InkStockApplication.class, args);
    }
}
