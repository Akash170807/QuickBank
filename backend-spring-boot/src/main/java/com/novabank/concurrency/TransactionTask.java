package com.novabank.concurrency;

import com.novabank.entity.Transaction;
import com.novabank.exception.BankingException;
import com.novabank.exception.TransactionFailedException;
import com.novabank.service.BankingService;

import java.math.BigDecimal;
import java.util.concurrent.Callable;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Callable task executing an atomic money transfer under ordered ReentrantLocks.
 */
public class TransactionTask implements Callable<Transaction> {
    private final BankingService bankingService;
    private final AccountLockManager lockManager;
    private final String senderAccountNumber;
    private final String receiverAccountNumber;
    private final BigDecimal amount;
    private final String description;

    public TransactionTask(
        BankingService bankingService,
        AccountLockManager lockManager,
        String senderAccountNumber,
        String receiverAccountNumber,
        BigDecimal amount,
        String description
    ) {
        this.bankingService = bankingService;
        this.lockManager = lockManager;
        this.senderAccountNumber = senderAccountNumber;
        this.receiverAccountNumber = receiverAccountNumber;
        this.amount = amount;
        this.description = description;
    }

    @Override
    public Transaction call() throws BankingException {
        ReentrantLock[] locks = lockManager.acquireOrderedLocks(senderAccountNumber, receiverAccountNumber);
        try {
            return bankingService.executeTransfer(senderAccountNumber, receiverAccountNumber, amount, description);
        } catch (BankingException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new TransactionFailedException("Concurrent transfer task failed safely.", ex);
        } finally {
            lockManager.releaseLocks(locks);
        }
    }
}
