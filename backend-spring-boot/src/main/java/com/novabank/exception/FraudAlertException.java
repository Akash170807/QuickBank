package com.novabank.exception;

import org.springframework.http.HttpStatus;

public class FraudAlertException extends BankingException {
    public FraudAlertException(String message) {
        super(message, "FRAUD_ALERT", HttpStatus.FORBIDDEN);
    }
}
