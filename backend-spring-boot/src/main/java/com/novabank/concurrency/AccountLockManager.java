package com.novabank.concurrency;

import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Provides per-account ReentrantLock instances with deadlock-free lexicographical ordering.
 */
@Component
public class AccountLockManager {
    private final ConcurrentHashMap<String, ReentrantLock> accountLocks = new ConcurrentHashMap<>();

    public ReentrantLock getLock(String accountNumber) {
        return accountLocks.computeIfAbsent(accountNumber, key -> new ReentrantLock(true));
    }

    public ReentrantLock[] acquireOrderedLocks(String accountA, String accountB) {
        String firstKey = accountA.compareTo(accountB) <= 0 ? accountA : accountB;
        String secondKey = accountA.compareTo(accountB) <= 0 ? accountB : accountA;

        ReentrantLock firstLock = getLock(firstKey);
        ReentrantLock secondLock = getLock(secondKey);

        firstLock.lock();
        if (!firstKey.equals(secondKey)) {
            secondLock.lock();
            return new ReentrantLock[]{firstLock, secondLock};
        }
        return new ReentrantLock[]{firstLock};
    }

    public void releaseLocks(ReentrantLock[] locks) {
        for (int i = locks.length - 1; i >= 0; i--) {
            if (locks[i].isHeldByCurrentThread()) {
                locks[i].unlock();
            }
        }
    }
}
