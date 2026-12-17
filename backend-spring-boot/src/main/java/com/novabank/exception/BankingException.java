package com.novabank.exception;

import org.springframework.http.HttpStatus;

public class BankingException extends RuntimeException {
    private final String errorCode;
    private final HttpStatus httpStatus;

    public BankingException(String message) {
        this(message, "BANKING_ERROR", HttpStatus.BAD_REQUEST);
    }

    public BankingException(String message, String errorCode, HttpStatus httpStatus) {
        super(message);
        this.errorCode = errorCode;
        this.httpStatus = httpStatus;
    }

    public BankingException(String message, Throwable cause) {
        super(message, cause);
        this.errorCode = "BANKING_ERROR";
        this.httpStatus = HttpStatus.BAD_REQUEST;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public HttpStatus getHttpStatus() {
        return httpStatus;
    }
}
