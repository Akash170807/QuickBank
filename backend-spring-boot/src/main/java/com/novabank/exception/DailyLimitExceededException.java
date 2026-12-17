package com.novabank.exception;

import org.springframework.http.HttpStatus;

public class DailyLimitExceededException extends BankingException {
    public DailyLimitExceededException(String message) {
        super(message, "DAILY_LIMIT_EXCEEDED", HttpStatus.BAD_REQUEST);
    }
}
