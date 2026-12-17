export class BankingException extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;

  constructor(message: string, errorCode = 'BANKING_ERROR', statusCode = 400) {
    super(message);
    this.name = 'BankingException';
    this.errorCode = errorCode;
    this.statusCode = statusCode;
  }
}

export class InsufficientFundsException extends BankingException {
  constructor(message = 'Insufficient available balance to complete this transaction.') {
    super(message, 'INSUFFICIENT_FUNDS', 400);
    this.name = 'InsufficientFundsException';
  }
}

export class InvalidAccountException extends BankingException {
  constructor(message = 'The specified account could not be found or is inactive.') {
    super(message, 'INVALID_ACCOUNT', 404);
    this.name = 'InvalidAccountException';
  }
}

export class DailyLimitExceededException extends BankingException {
  constructor(message = 'This transfer exceeds your remaining daily transfer limit.') {
    super(message, 'DAILY_LIMIT_EXCEEDED', 400);
    this.name = 'DailyLimitExceededException';
  }
}

export class FraudAlertException extends BankingException {
  constructor(message = 'Transaction blocked by automated security screening.') {
    super(message, 'FRAUD_ALERT', 403);
    this.name = 'FraudAlertException';
  }
}

export class TransactionFailedException extends BankingException {
  constructor(message = 'The transaction could not be completed safely and was rolled back.') {
    super(message, 'TRANSACTION_FAILED', 500);
    this.name = 'TransactionFailedException';
  }
}
