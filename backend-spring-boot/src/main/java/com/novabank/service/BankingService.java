package com.novabank.service;

import com.novabank.entity.Account;
import com.novabank.entity.Transaction;
import com.novabank.exception.BankingException;
import com.novabank.exception.DailyLimitExceededException;
import com.novabank.exception.FraudAlertException;
import com.novabank.exception.InsufficientFundsException;
import com.novabank.exception.InvalidAccountException;
import com.novabank.exception.TransactionFailedException;
import com.novabank.repository.AccountRepository;
import com.novabank.repository.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Service
public class BankingService {
    private static final Logger log = LoggerFactory.getLogger(BankingService.class);
    private static final BigDecimal FRAUD_THRESHOLD = new BigDecimal("25000.00");

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    public BankingService(AccountRepository accountRepository, TransactionRepository transactionRepository) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
    }

    /**
     * Demonstrates try/catch, multiple catch blocks, nested try blocks,
     * throw/throws, finally block, exception propagation, and atomic @Transactional updates.
     */
    @Transactional(rollbackFor = BankingException.class)
    public Transaction executeTransfer(
        String senderAccountNumber,
        String receiverAccountNumber,
        BigDecimal amount,
        String description
    ) throws BankingException {
        boolean validationPassed = false;
        String txnRef = "TXN-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase();

        try {
            if (senderAccountNumber.equalsIgnoreCase(receiverAccountNumber)) {
                throw new InvalidAccountException("Cannot transfer funds to the same account.");
            }
            if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
                throw new BankingException("Transfer amount must be greater than zero.");
            }

            Account sender = accountRepository.findByAccountNumber(senderAccountNumber)
                .orElseThrow(() -> new InvalidAccountException("Sender account was not found."));
            Account receiver = accountRepository.findByAccountNumber(receiverAccountNumber)
                .orElseThrow(() -> new InvalidAccountException("Recipient account was not found."));

            // Nested try block enforcing business rules & fraud controls
            try {
                if (!"ACTIVE".equals(sender.getStatus()) || !"ACTIVE".equals(receiver.getStatus())) {
                    throw new InvalidAccountException("Both sender and recipient accounts must be active.");
                }
                if (amount.compareTo(FRAUD_THRESHOLD) > 0) {
                    throw new FraudAlertException("Transfer exceeds single-transaction security screening limit.");
                }

                LocalDate today = LocalDate.now();
                BigDecimal usedToday = today.equals(sender.getLastTransferDate())
                    ? sender.getDailyTransferred()
                    : BigDecimal.ZERO;

                if (usedToday.add(amount).compareTo(sender.getDailyLimit()) > 0) {
                    throw new DailyLimitExceededException("Transfer exceeds your remaining daily transfer limit.");
                }
                if (sender.getAvailableBalance().compareTo(amount) < 0) {
                    throw new InsufficientFundsException("Insufficient available balance for this transfer.");
                }
                validationPassed = true;
            } catch (FraudAlertException | DailyLimitExceededException | InsufficientFundsException ruleEx) {
                log.warn("Transfer {} rejected by policy: {}", txnRef, ruleEx.getMessage());
                throw ruleEx;
            }

            sender.setBalance(sender.getBalance().subtract(amount));
            sender.setAvailableBalance(sender.getAvailableBalance().subtract(amount));
            sender.setDailyTransferred(
                (LocalDate.now().equals(sender.getLastTransferDate()) ? sender.getDailyTransferred() : BigDecimal.ZERO)
                    .add(amount)
            );
            sender.setLastTransferDate(LocalDate.now());

            receiver.setBalance(receiver.getBalance().add(amount));
            receiver.setAvailableBalance(receiver.getAvailableBalance().add(amount));

            accountRepository.save(sender);
            accountRepository.save(receiver);

            Transaction txn = new Transaction();
            txn.setTransactionRef(txnRef);
            txn.setSenderAccountId(sender.getId());
            txn.setReceiverAccountId(receiver.getId());
            txn.setSenderAccountNumber(sender.getAccountNumber());
            txn.setReceiverAccountNumber(receiver.getAccountNumber());
            txn.setAmount(amount);
            txn.setType("TRANSFER");
            txn.setStatus("SUCCESS");
            txn.setDescription(description != null ? description : "Funds Transfer");
            return transactionRepository.save(txn);

        } catch (BankingException ex) {
            throw ex;
        } catch (DataAccessException ex) {
            log.error("Database failure during transfer {}", txnRef, ex);
            throw new TransactionFailedException("Database persistence failure; transfer rolled back.", ex);
        } catch (RuntimeException ex) {
            log.error("Unexpected runtime failure during transfer {}", txnRef, ex);
            throw new TransactionFailedException("Unexpected transfer failure; no funds deducted.", ex);
        } finally {
            log.info("Transfer pipeline finalized for ref={} validationPassed={}", txnRef, validationPassed);
        }
    }
}
