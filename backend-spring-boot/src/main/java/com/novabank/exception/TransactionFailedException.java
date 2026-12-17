package com.novabank.exception;

import org.springframework.http.HttpStatus;

public class TransactionFailedException extends BankingException {
    public TransactionFailedException(String message) {
        super(message, "TRANSACTION_FAILED", HttpStatus.INTERNAL_SERVER_ERROR);
    }

    public TransactionFailedException(String message, Throwable cause) {
        super(message, cause);
    }
}
