package com.novabank.controller;

import com.novabank.entity.Account;
import com.novabank.entity.Transaction;
import com.novabank.exception.InvalidAccountException;
import com.novabank.repository.AccountRepository;
import com.novabank.repository.TransactionRepository;
import com.novabank.repository.UserRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    public AdminController(
        UserRepository userRepository,
        AccountRepository accountRepository,
        TransactionRepository transactionRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
    }

    @GetMapping("/overview")
    public Map<String, Object> overview() {
        return Map.of(
            "totalCustomers", userRepository.countByRole("CUSTOMER"),
            "totalTransactions", transactionRepository.count(),
            "totalAccounts", accountRepository.count()
        );
    }

    @GetMapping("/transactions")
    public List<Transaction> allTransactions() {
        return transactionRepository.findAll();
    }

    // Admin governance: only account status (ACTIVE <-> FROZEN) can be updated, never balances.
    @PatchMapping("/accounts/{accountId}/status")
    public Account updateAccountStatus(@PathVariable Long accountId, @RequestBody Map<String, String> body) {
        String status = body.get("status");
        if (!"ACTIVE".equals(status) && !"FROZEN".equals(status)) {
            throw new IllegalArgumentException("Status must be ACTIVE or FROZEN.");
        }
        Account acc = accountRepository.findById(accountId)
            .orElseThrow(() -> new InvalidAccountException("Account not found."));
        acc.setStatus(status);
        return accountRepository.save(acc);
    }
}
