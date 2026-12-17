package com.novabank.controller;

import com.novabank.concurrency.ConcurrentTransactionProcessor;
import com.novabank.entity.Account;
import com.novabank.entity.Transaction;
import com.novabank.exception.InvalidAccountException;
import com.novabank.repository.AccountRepository;
import com.novabank.repository.TransactionRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/transactions")
public class TransactionController {
    private final ConcurrentTransactionProcessor processor;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    public TransactionController(
        ConcurrentTransactionProcessor processor,
        AccountRepository accountRepository,
        TransactionRepository transactionRepository
    ) {
        this.processor = processor;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
    }

    public record TransferRequest(
        @NotBlank String senderAccountNumber,
        @NotBlank String recipientAccountNumber,
        @NotNull @DecimalMin("0.01") BigDecimal amount,
        String description
    ) {}

    @PostMapping("/transfer")
    public ResponseEntity<Transaction> transfer(@Valid @RequestBody TransferRequest req) {
        Transaction tx = processor.submitTransfer(
            req.senderAccountNumber(),
            req.recipientAccountNumber(),
            req.amount(),
            req.description()
        );

        Account receiver = accountRepository.findByAccountNumber(req.recipientAccountNumber())
            .orElseThrow(() -> new InvalidAccountException("Recipient not found."));
        processor.dispatchNotificationAsync(receiver.getUserId(), Map.of(
            "title", "Money Received",
            "referenceId", tx.getTransactionRef(),
            "amount", tx.getAmount()
        ));

        return ResponseEntity.status(HttpStatus.CREATED).body(tx);
    }

    @GetMapping("/{accountId}")
    public List<Transaction> history(@PathVariable Long accountId) {
        return transactionRepository.findBySenderAccountIdOrReceiverAccountIdOrderByCreatedAtDesc(accountId, accountId);
    }
}
