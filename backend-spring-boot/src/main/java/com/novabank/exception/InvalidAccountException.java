package com.novabank.exception;

import org.springframework.http.HttpStatus;

public class InvalidAccountException extends BankingException {
    public InvalidAccountException(String message) {
        super(message, "INVALID_ACCOUNT", HttpStatus.NOT_FOUND);
    }
}
