package com.novabank.concurrency;

import com.novabank.entity.Transaction;
import com.novabank.exception.BankingException;
import com.novabank.exception.TransactionFailedException;
import com.novabank.service.BankingService;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Coordinates multithreaded transaction execution (ExecutorService + Callable)
 * and background notification delivery (Runnable) with thread-safe telemetry.
 */
@Component
public class ConcurrentTransactionProcessor {
    private final ExecutorService transactionExecutor;
    private final ExecutorService notificationExecutor;
    private final AccountLockManager lockManager;
    private final BankingService bankingService;
    private final SimpMessagingTemplate messagingTemplate;
    private final AtomicLong processedCount = new AtomicLong(0);

    public ConcurrentTransactionProcessor(
        @Value("${quickbank.concurrency.worker-pool-size:8}") int workerThreads,
        @Value("${quickbank.concurrency.notification-pool-size:4}") int notificationThreads,
        AccountLockManager lockManager,
        BankingService bankingService,
        SimpMessagingTemplate messagingTemplate
    ) {
        this.transactionExecutor = Executors.newFixedThreadPool(workerThreads);
        this.notificationExecutor = Executors.newFixedThreadPool(notificationThreads);
        this.lockManager = lockManager;
        this.bankingService = bankingService;
        this.messagingTemplate = messagingTemplate;
    }

    public Transaction submitTransfer(
        String senderAccount,
        String receiverAccount,
        BigDecimal amount,
        String description
    ) throws BankingException {
        TransactionTask task = new TransactionTask(
            bankingService, lockManager, senderAccount, receiverAccount, amount, description
        );
        Future<Transaction> future = transactionExecutor.submit(task);
        try {
            Transaction tx = future.get();
            recordProcessedMetric();
            return tx;
        } catch (ExecutionException ex) {
            if (ex.getCause() instanceof BankingException bankingEx) {
                throw bankingEx;
            }
            throw new TransactionFailedException("Transfer execution failed.", ex.getCause());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new TransactionFailedException("Transfer processing was interrupted.", ex);
        }
    }

    public void dispatchNotificationAsync(Long userId, Map<String, Object> payload) {
        notificationExecutor.submit(new NotificationDispatcherTask(messagingTemplate, userId, payload));
    }

    private synchronized void recordProcessedMetric() {
        processedCount.incrementAndGet();
    }

    public long getProcessedCount() {
        return processedCount.get();
    }

    @PreDestroy
    public void shutdown() {
        transactionExecutor.shutdown();
        notificationExecutor.shutdown();
    }
}
